import SwiftUI
import KorttipeliCore

/// Puhdas logiikka (testattava) kasinon/laistokasinon pisteyhteenvetonäkymälle.
enum DealSummaryLogic {
    static let keyOrder = ["cards", "spades", "tenOfDiamonds", "twoOfSpades", "aces", "mokit", "bonus"]

    /// Erittelyrivien avaimet kiinteässä järjestyksessä (kaikkien yksiköiden unioni, tuntemattomat lopussa).
    static func rowKeys(_ deal: DealSummary) -> [String] {
        var present: [String] = []
        for u in deal.units { for b in u.breakdown where !present.contains(b.key) { present.append(b.key) } }
        let known = keyOrder.filter(present.contains)
        return known + present.filter { !keyOrder.contains($0) }
    }

    /// Parhaan kumulatiivisen tuloksen yksiköt (laistossa pienin).
    static func leaders(_ deal: DealSummary, lowerIsBetter: Bool) -> Set<Int> {
        let vals = deal.units.map(\.cumulative)
        guard let best = lowerIsBetter ? vals.min() : vals.max() else { return [] }
        return Set(deal.units.filter { $0.cumulative == best }.map(\.unit))
    }

    /// Pistekortin siirtosuunta kohti pöydän keskustaa: ylemmät yksiköt alas (+1), alemmat ylös (-1).
    static func liftDirection(unitIndex: Int, unitCount: Int) -> CGFloat {
        guard unitCount > 1 else { return -1 }
        return unitIndex < (unitCount + 1) / 2 ? 1 : -1
    }

    /// Päivittää jakohistorian tapahtumilla. Palauttaa uuden historian ja `show`: näytetäänkö paneeli.
    /// Paneeli sulkeutuu, kun seuraavassa jaossa tehdään ensimmäinen siirto (oma, tai katsojalla/paikattomalla kenen tahansa).
    static func apply(events: [JSONValue], to history: [DealSummary], showing: Bool, mySeat: Int?) -> (history: [DealSummary], show: Bool) {
        var h = history, show = showing
        let neutral: Set<String> = ["newDeal", "newRound", "dealHand", "dealScore", "roundScore", "gameEnd", "gameOver", "draw", "dealMore"]
        for e in events {
            if let s = DealSummary.from(event: e) {
                h.removeAll { $0.dealNo == s.dealNo }
                h.append(s)
                show = true
            } else if show, let t = e["type"]?.stringValue, !neutral.contains(t) {
                if mySeat == nil || e["player"]?.intValue == mySeat { show = false }
            }
        }
        return (h, show)
    }

    enum ExtraKind { case removed, dead }

    /// Pakan ulkopuoliset kortit (syrjään pantu pino, kenenkään saamattomat): vain ei-tyhjät, jotta jaon kortit täsmäävät 52:een.
    static func extraPiles(_ deal: DealSummary) -> [(kind: ExtraKind, cards: [Card])] {
        var r: [(kind: ExtraKind, cards: [Card])] = []
        let removed = deal.removed.compactMap(Card.init), dead = deal.dead.compactMap(Card.init)
        if !removed.isEmpty { r.append((.removed, removed)) }
        if !dead.isEmpty { r.append((.dead, dead)) }
        return r
    }

    static func unitTitle(_ u: UnitSummary, name: (Int) -> String) -> String {
        u.seats.isEmpty ? String(localized: "Pelaaja \(u.unit + 1)", bundle: .module) : u.seats.map(name).joined(separator: " + ")
    }
}

/// Kääntöpakka limittäisinä riveinä: rivittyy leveyden mukaan, korttien väli `step`. Ylä- ja alareunaan jätetään
/// `lift`-tila nostetuille pistekorteille.
struct PileFlowLayout: Layout {
    var cardWidth: CGFloat
    var step: CGFloat
    var lift: CGFloat
    var rowGap: CGFloat = 4

    private var cardHeight: CGFloat { cardWidth * 1.4 }

    private func perRow(_ width: CGFloat) -> Int { max(1, Int((width - cardWidth) / step) + 1) }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let w = proposal.width ?? 320
        let n = subviews.count
        guard n > 0 else { return CGSize(width: w, height: 0) }
        let rows = (n + perRow(w) - 1) / perRow(w)
        return CGSize(width: w, height: CGFloat(rows) * cardHeight + CGFloat(rows - 1) * rowGap + 2 * lift)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let per = perRow(bounds.width)
        for (i, s) in subviews.enumerated() {
            let row = i / per, col = i % per
            s.place(at: CGPoint(x: bounds.minX + CGFloat(col) * step, y: bounds.minY + lift + CGFloat(row) * (cardHeight + rowGap)),
                    proposal: ProposedViewSize(width: cardWidth, height: cardHeight))
        }
    }
}

/// Yhden yksikön koko kääntöpakka: pistekortit nostettu pöydän keskustaa kohti, padat korostettu.
struct CapturedPileView: View {
    let unit: UnitSummary
    let title: String
    let direction: CGFloat
    let cardWidth: CGFloat
    let finnishIndex: Bool
    @Environment(\.kpReduceMotion) private var reduceMotion

    var body: some View {
        let cards = unit.pile.compactMap(Card.init)
        let points = Set(unit.pointCards)
        let lift = cardWidth * 0.3
        VStack(alignment: .leading, spacing: 4) {
            Text("\(title) · \(cards.count)").font(.subheadline.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.7)
            PileFlowLayout(cardWidth: cardWidth, step: max(cardWidth * 0.46, 12), lift: lift) {
                ForEach(Array(cards.enumerated()), id: \.offset) { _, card in
                    let isPoint = points.contains(card.code)
                    let isSpade = card.suit == .spades
                    CardFaceView(card: card, width: cardWidth, finnishIndex: finnishIndex)
                        .overlay {
                            if isPoint {
                                RoundedRectangle(cornerRadius: cardWidth * 0.1, style: .continuous).strokeBorder(Color(hex: 0xFFD54F), lineWidth: 2.5)
                            } else if isSpade {
                                RoundedRectangle(cornerRadius: cardWidth * 0.1, style: .continuous).strokeBorder(Color(hex: 0x4FC3F7), lineWidth: 2)
                            }
                        }
                        .offset(y: isPoint ? direction * lift : 0)
                        .zIndex(isPoint ? 1 : 0)
                }
            }
            .padding(.vertical, 2)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text("\(title): \(cards.count) korttia, patoja \(cards.filter { $0.suit == .spades }.count), pistekortit: \(unit.pointCards.compactMap(Card.init).map { EventLoc.current.cardName($0) }.joined(separator: ", "))", bundle: .module))
    }
}

/// Pakan ulkopuolinen pino (syrjään pantu / kenenkään saamattomat) ilman korostuksia.
struct ExtraPileView: View {
    let kind: DealSummaryLogic.ExtraKind
    let cards: [Card]
    let cardWidth: CGFloat
    let finnishIndex: Bool

    private var title: String {
        switch kind {
        case .removed: return String(localized: "Syrjään pantu (\(cards.count) korttia)", bundle: .module)
        case .dead: return String(localized: "Kukaan ei saanut (\(cards.count) korttia)", bundle: .module)
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title).font(.subheadline.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.7)
            PileFlowLayout(cardWidth: cardWidth, step: max(cardWidth * 0.46, 12), lift: 0) {
                ForEach(Array(cards.enumerated()), id: \.offset) { _, card in
                    CardFaceView(card: card, width: cardWidth, finnishIndex: finnishIndex)
                }
            }
            .padding(.vertical, 2)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text("\(title): \(cards.map { EventLoc.current.cardName($0) }.joined(separator: ", "))", bundle: .module))
    }
}

/// Jaon pisteyhteenveto: kääntöpakat + erittely. Käytetään jaon lopussa ja pelin lopputuloksessa.
struct DealSummaryPanel: View {
    let deals: [DealSummary]
    let lowerIsBetter: Bool
    /// true = laistokasinon kierros (otsikot "Kierros").
    var isRound = false
    let name: (Int) -> String
    var onClose: (() -> Void)?
    var width: CGFloat = 340

    @State private var selected: Int?
    @AppStorage(CardIndex.storageKey) private var finnishIndex = false

    private var index: Int { min(max(selected ?? deals.count - 1, 0), max(deals.count - 1, 0)) }
    private var cardWidth: CGFloat { width >= 560 ? 44 : 32 }

    var body: some View {
        if deals.isEmpty { EmptyView() } else {
            let deal = deals[index]
            VStack(alignment: .leading, spacing: 10) {
                header(deal)
                if !deal.complete {
                    Text("Peli päättyi kesken jaon: kortti- ja patapisteitä ei laskettu", bundle: .module)
                        .font(.footnote).foregroundStyle(.orange)
                }
                ForEach(Array(deal.units.enumerated()), id: \.offset) { i, u in
                    CapturedPileView(unit: u, title: DealSummaryLogic.unitTitle(u, name: name),
                                     direction: DealSummaryLogic.liftDirection(unitIndex: i, unitCount: deal.units.count),
                                     cardWidth: cardWidth, finnishIndex: finnishIndex)
                }
                ForEach(Array(DealSummaryLogic.extraPiles(deal).enumerated()), id: \.offset) { _, p in
                    ExtraPileView(kind: p.kind, cards: p.cards, cardWidth: cardWidth, finnishIndex: finnishIndex)
                }
                legend
                breakdownGrid(deal)
                if lowerIsBetter {
                    Text("Pienin pistemäärä voittaa", bundle: .module).font(.footnote.weight(.semibold)).foregroundStyle(.secondary)
                }
            }
        }
    }

    private func dealTitle(_ d: DealSummary) -> String {
        isRound ? String(localized: "Kierros \(d.dealNo)", bundle: .module) : String(localized: "Jako \(d.dealNo)", bundle: .module)
    }

    private func header(_ deal: DealSummary) -> some View {
        HStack {
            if deals.count > 1 {
                Picker(selection: Binding(get: { index }, set: { selected = $0 })) {
                    ForEach(Array(deals.enumerated()), id: \.offset) { i, d in Text(dealTitle(d)).tag(i) }
                } label: { Text("Valitse jako", bundle: .module) }
                .pickerStyle(.menu)
            } else {
                Text(dealTitle(deal)).font(.headline)
            }
            Spacer()
            if let onClose {
                Button(action: onClose) { Text("Sulje", bundle: .module) }.buttonStyle(.bordered)
            }
        }
    }

    private var legend: some View {
        HStack(spacing: 12) {
            swatch(Color(hex: 0xFFD54F), String(localized: "Pistekortti", bundle: .module))
            swatch(Color(hex: 0x4FC3F7), String(localized: "Pata", bundle: .module))
        }
        .font(.caption).foregroundStyle(.secondary)
        .accessibilityHidden(true)
    }

    private func swatch(_ c: Color, _ t: String) -> some View {
        HStack(spacing: 4) {
            RoundedRectangle(cornerRadius: 2).strokeBorder(c, lineWidth: 2).frame(width: 12, height: 16)
            Text(t)
        }
    }

    private func label(_ key: String) -> String {
        switch key {
        case "cards": return String(localized: "Eniten kortteja", bundle: .module)
        case "spades": return String(localized: "Eniten patoja", bundle: .module)
        case "tenOfDiamonds": return String(localized: "Ruutukymppi", bundle: .module)
        case "twoOfSpades": return String(localized: "Patakakkonen", bundle: .module)
        case "aces": return String(localized: "Ässät", bundle: .module)
        case "mokit": return String(localized: "Mökit", bundle: .module)
        case "bonus": return String(localized: "Bonus", bundle: .module)
        default: return key
        }
    }

    private func cell(_ item: BreakdownItem?) -> String {
        guard let item else { return "–" }
        let pts = item.points > 0 ? "+\(item.points)" : "\(item.points)"
        switch item.key {
        case "tenOfDiamonds", "twoOfSpades": return item.count == 1 ? "✓ \(pts)" : "–  \(pts)"
        default: return item.count.map { "\($0) · \(pts)" } ?? pts
        }
    }

    private func breakdownGrid(_ deal: DealSummary) -> some View {
        let leaders = DealSummaryLogic.leaders(deal, lowerIsBetter: lowerIsBetter)
        return Grid(alignment: .trailing, horizontalSpacing: 12, verticalSpacing: 4) {
            GridRow {
                Text("Pisteet", bundle: .module).gridColumnAlignment(.leading).font(.caption.weight(.semibold))
                ForEach(Array(deal.units.enumerated()), id: \.offset) { _, u in
                    Text(DealSummaryLogic.unitTitle(u, name: name)).font(.caption.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.6)
                }
            }
            Divider()
            ForEach(DealSummaryLogic.rowKeys(deal), id: \.self) { key in
                GridRow {
                    Text(label(key)).gridColumnAlignment(.leading).font(.callout)
                    ForEach(Array(deal.units.enumerated()), id: \.offset) { _, u in
                        Text(cell(u.breakdown.first { $0.key == key })).font(.callout).monospacedDigit()
                    }
                }
            }
            Divider()
            GridRow {
                Text(isRound ? "Kierroksen pisteet" : "Jaon pisteet", bundle: .module).gridColumnAlignment(.leading).font(.callout.weight(.semibold))
                ForEach(Array(deal.units.enumerated()), id: \.offset) { _, u in
                    Text("\(u.total)").font(.callout.weight(.semibold)).monospacedDigit()
                }
            }
            GridRow {
                Text("Yhteensä", bundle: .module).gridColumnAlignment(.leading).font(.callout.weight(.bold))
                ForEach(Array(deal.units.enumerated()), id: \.offset) { _, u in
                    Text("\(u.cumulative)").font(.callout.weight(.bold)).monospacedDigit()
                        .foregroundStyle(leaders.contains(u.unit) ? Color.green : Color.primary)
                }
            }
        }
        .accessibilityElement(children: .combine)
    }
}

/// Kehys: vierittävä paneeli, joka mittaa oman leveytensä korttikoon valintaan.
struct DealSummaryCard: View {
    let deals: [DealSummary]
    let lowerIsBetter: Bool
    var isRound = false
    let name: (Int) -> String
    var header: AnyView?
    var footer: AnyView?
    var onClose: (() -> Void)?
    @State private var width: CGFloat = 340

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                if let header { header }
                DealSummaryPanel(deals: deals, lowerIsBetter: lowerIsBetter, isRound: isRound, name: name, onClose: onClose, width: width)
                if let footer { footer }
            }
            .padding(16)
            .background(GeometryReader { g in
                Color.clear.onAppear { width = g.size.width }.onChange(of: g.size.width) { _, w in width = w }
            })
        }
        .frame(maxWidth: 700)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 16))
        .padding(10)
    }
}
