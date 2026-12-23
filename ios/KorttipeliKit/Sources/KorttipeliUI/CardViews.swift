import SwiftUI
import KorttipeliCore

/// Piirretty pelikortti (kuvasuhde 5:7).
struct CardFaceView: View {
    let card: Card
    var width: CGFloat = 56
    var finnishIndex = false
    var dimmed = false

    private var height: CGFloat { width * 1.4 }
    @AppStorage(CardIndex.fourColorKey) private var fourColor = false
    private var ink: Color { CardIndex.color(card, fourColor: fourColor) }

    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: width * 0.1, style: .continuous)
                .fill(Color.white)
            RoundedRectangle(cornerRadius: width * 0.1, style: .continuous)
                .strokeBorder(Color.black.opacity(0.35), lineWidth: 0.6)
            corner.padding(width * 0.05).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            corner.rotationEffect(.degrees(180)).padding(width * 0.05)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
            if card.isJoker { jokerCenter } else { center }
        }
        .foregroundStyle(ink)
        .frame(width: width, height: height)
        .overlay {
            if dimmed {
                RoundedRectangle(cornerRadius: width * 0.1, style: .continuous).fill(Color.black.opacity(0.42))
            }
        }
        .shadow(color: .black.opacity(0.28), radius: 1.5, x: 0, y: 1)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(EventLoc.current.cardName(card))
    }

    @ViewBuilder
    private var corner: some View {
        if card.isJoker { jokerCorner } else { suitCorner }
    }

    /// Jokeri: tähti ja pystyteksti, jotka näkyvät myös limitetyssä kädessä. Punainen on täytetty, musta ontto: ero ei ole pelkkä väri.
    private var jokerCorner: some View {
        VStack(spacing: 0) {
            Image(systemName: card.isRed ? "star.fill" : "star").font(.system(size: width * 0.18, weight: .bold))
            ForEach(Array("JOKER".enumerated()), id: \.offset) { _, ch in
                Text(String(ch)).font(.system(size: width * 0.13, weight: .heavy, design: .rounded)).frame(height: width * 0.125)
            }
        }
        .frame(width: width * 0.22)
    }

    private var jokerCenter: some View {
        ZStack {
            Image(systemName: card.isRed ? "star.fill" : "star").font(.system(size: width * 0.46, weight: .semibold))
            Text(verbatim: "J").font(.system(size: width * 0.22, weight: .heavy, design: .serif))
                .foregroundStyle(card.isRed ? Color.white : ink)
        }
    }

    private var suitCorner: some View {
        VStack(spacing: -width * 0.02) {
            Text(CardIndex.rankText(card, finnish: finnishIndex))
                .font(.system(size: width * 0.27, weight: .bold, design: .rounded))
                .minimumScaleFactor(0.6)
            Text(card.suit.symbol).font(.system(size: width * 0.24))
        }
        .lineLimit(1)
        .frame(width: width * 0.3)
    }

    @ViewBuilder
    private var center: some View {
        if let letter = CardIndex.faceLetter(card) {
            VStack(spacing: -width * 0.05) {
                Text(letter).font(.system(size: width * 0.55, weight: .heavy, design: .serif))
                Text(card.suit.symbol).font(.system(size: width * 0.3))
            }
        } else {
            Text(card.suit.symbol).font(.system(size: card.rank == 1 ? width * 0.62 : width * 0.44))
        }
    }
}

/// Kortin selkäpuoli: vihreä pohja, kultainen kehys ja ruutukuvio (docs/characters.md tyyliopas).
struct CardBackView: View {
    var width: CGFloat = 40

    var body: some View {
        let r = width * 0.1
        let felt = Color(hex: 0x1F6B3A), gold = Color(hex: 0xE0B23A)
        RoundedRectangle(cornerRadius: r, style: .continuous)
            .fill(felt)
            .overlay(
                Canvas { ctx, size in
                    let step = max(4, size.width * 0.14)
                    var p = Path()
                    var x = -size.height
                    while x < size.width + size.height {
                        p.move(to: CGPoint(x: x, y: 0)); p.addLine(to: CGPoint(x: x + size.height, y: size.height))
                        p.move(to: CGPoint(x: x + size.height, y: 0)); p.addLine(to: CGPoint(x: x, y: size.height))
                        x += step
                    }
                    ctx.stroke(p, with: .color(gold.opacity(0.75)), lineWidth: max(0.4, size.width * 0.012))
                }
                .clipShape(RoundedRectangle(cornerRadius: r * 0.6, style: .continuous))
                .padding(width * 0.07)
            )
            .overlay(RoundedRectangle(cornerRadius: r * 0.7, style: .continuous).inset(by: width * 0.07)
                .strokeBorder(gold, lineWidth: max(0.8, width * 0.03)))
            .overlay(RoundedRectangle(cornerRadius: r, style: .continuous)
                .strokeBorder(Color(hex: 0x1E1B18), lineWidth: max(0.6, width * 0.02)))
            .frame(width: width, height: width * 1.4)
            .shadow(color: .black.opacity(0.3), radius: 1.2, x: 0, y: 1)
            .accessibilityHidden(true)
    }
}

/// Selkäpuolten viuhka (vastustajan käsi).
struct CardBackFan: View {
    let count: Int
    var width: CGFloat = 16
    var maxShown = 5

    var body: some View {
        let n = min(count, maxShown)
        let angles = TableLayout.fanAngles(count: n, step: 9, maxTotal: 36)
        ZStack {
            ForEach(0..<n, id: \.self) { i in
                CardBackView(width: width)
                    .rotationEffect(.degrees(angles[i]), anchor: .bottom)
            }
        }
        .frame(width: width * 1.9, height: width * 1.5)
        .accessibilityHidden(true)
    }
}

/// Yksi pino pöydän keskellä: otsikko + näkyvät kortit limittäin; piilotetut → selkäpuolipino + määrä.
struct PileStackView: View {
    let pile: PileView
    let cardWidth: CGFloat
    let maxWidth: CGFloat
    let finnishIndex: Bool
    let namespace: Namespace.ID
    var showsLabel = true
    var showsCount = true
    /// Kasino/laisto: kortit rivittyvät ruudukkona (ei päällekkäin).
    var spread = false
    @Environment(\.tablePick) private var tablePick
    @Environment(\.redKingReveal) private var redKingReveal
    @Environment(\.captureHighlight) private var captureHighlight
    @Environment(\.burnHighlight) private var burnHighlight
    @Environment(\.hiddenArrivals) private var hiddenArrivals
    @Environment(\.throwContext) private var throwContext
    @Environment(\.pileTaps) private var pileTaps
    @Environment(\.kpReduceMotion) private var reduceMotion
    @State private var hovering = false

    var body: some View {
        let visible = pile.visibleCards
        // Pinoon vielä lentämässä olevat selkäpuoliset kortit eivät kasvata pinon paksuutta ennen laskeutumista.
        let heap = CardThrow.isThrownPile(pile.id) && !visible.isEmpty
        let hiddenCount = heap ? 0 : max(0, pile.count - visible.count - hiddenArrivals.pendingBack(in: pile.id, among: visible))
        let isDeck = DeckStack.isDeck(pile)
        let labelCount = hiddenArrivals.landedCount(pile.count, in: pile.id)
        VStack(spacing: 3) {
            if showsLabel {
                // Ottopakan korttimäärää ei näytetä numerona (vain paksuus kerroksina).
                Text(EngineText.label(pile) + (labelCount > 0 && !isDeck && showsCount ? " (\(labelCount))" : ""))
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(.white.opacity(0.85))
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
            }
            HStack(spacing: 0) {
                if isDeck {
                    deckStack(hiddenCount)
                        .padding(.trailing, visible.isEmpty || hiddenCount == 0 ? 0 : cardWidth * 0.25)
                        .overlay {
                            if let r = redKingReveal, r.pileID == pile.id {
                                RedKingFlipCard(reveal: r, width: cardWidth * 1.15, finnishIndex: finnishIndex)
                            }
                        }
                } else if hiddenCount > 0 {
                    backStack(hiddenCount).padding(.trailing, visible.isEmpty ? 0 : cardWidth * 0.25)
                        .overlay {
                            if let r = redKingReveal, r.pileID == pile.id {
                                RedKingFlipCard(reveal: r, width: cardWidth * 1.15, finnishIndex: finnishIndex)
                            }
                        }
                        .zIndex(redKingReveal?.pileID == pile.id ? 1 : 0)
                }
                if visible.isEmpty && hiddenCount == 0 && !isDeck {
                    // Heitetyn pinon tyhjä paikka on yhtä leveä kuin kasa: asettelu ei hypi kaadon (tai pinon tyhjenemisen) hetkellä.
                    let slot = CardThrow.isThrownPile(pile.id) ? PileHeap.size(cardWidth: cardWidth) : CGSize(width: cardWidth, height: cardWidth * 1.4)
                    RoundedRectangle(cornerRadius: cardWidth * 0.1)
                        .strokeBorder(Color.white.opacity(0.3), style: StrokeStyle(lineWidth: 1, dash: [3]))
                        .frame(width: cardWidth, height: cardWidth * 1.4)
                        .frame(width: slot.width, height: slot.height)
                }
                visibleCards(visible)
            }
        }
        .flightAnchor("pile:\(pile.id)")
        .modifier(PileTapModifier(tap: pileTaps.first { $0.pileID == pile.id }, hovering: $hovering))
        .modifier(PileInspectModifier(pileID: pile.id, cardCount: pile.visibleCards.count))
        .accessibilityElement(children: .contain)
        .accessibilityLabel(isDeck || !showsCount ? Text(EngineText.label(pile)) : Text("\(EngineText.label(pile)), \(pile.count) korttia", bundle: .module))
    }

    /// Ottopakka: selkäpuolet kerroksina (paksuus kertoo määrän suuruusluokan), ei numeroa. Tyhjä pakka: pino katoaa
    /// animoidusti (Reduce Motion: heti); tila ja lentoankkuri säilyvät.
    private func deckStack(_ n: Int) -> some View {
        let layers = DeckStack.layers(count: n)
        return ZStack {
            Color.clear.frame(width: cardWidth, height: cardWidth * 1.4)
            if layers > 0 {
                ZStack {
                    ForEach(0..<layers, id: \.self) { i in
                        CardBackView(width: cardWidth).offset(x: CGFloat(i) * 1.6, y: -CGFloat(i) * 1.9)
                    }
                }
                .transition(reduceMotion ? .identity : .opacity.combined(with: .scale(scale: 0.6)))
            }
        }
        .frame(width: cardWidth + 10, height: cardWidth * 1.4 + 12)
        .animation(reduceMotion ? nil : .easeInOut(duration: 0.45), value: layers)
    }

    private func backStack(_ n: Int) -> some View {
        ZStack {
            ForEach(0..<min(3, max(1, n / 8 + 1)), id: \.self) { i in
                CardBackView(width: cardWidth).offset(x: CGFloat(i) * 1.5, y: -CGFloat(i) * 1.5)
            }
            if showsCount {
                Text("\(n)")
                    .font(.system(size: cardWidth * 0.4, weight: .bold, design: .rounded))
                    .foregroundStyle(.white)
                    .shadow(radius: 2)
            }
        }
        .frame(width: cardWidth + 4, height: cardWidth * 1.4 + 4)
    }

    /// Lyöntipakka/pelipakka/tikki: päällimmäiset kortit hajalleen heitettyinä (SPEC §10, `PileHeap`); jokaisen erottaa.
    private func thrownCards(_ all: [Card]) -> some View {
        let cards = PileHeap.shown(all)
        let ids = TableLayout.uniqueIDs(cards)
        // Kortin järjestysnumero pinossa: paikka ei muutu, kun uusia kortteja lyödään päälle.
        let first = max(0, pile.count - cards.count)
        let size = PileHeap.size(cardWidth: cardWidth)
        return ZStack {
            ForEach(Array(zip(ids, cards).enumerated()), id: \.element.0) { i, pair in
                let pose = throwContext?.heapPose(pileID: pile.id, card: pair.1, index: first + i, cardWidth: cardWidth)
                    ?? PileHeap.pose(card: pair.1, move: first + i, toward: nil, cardWidth: cardWidth)
                let lit: Bool? = burnHighlight.flatMap { $0.pileID == pile.id ? $0.cards.contains(pair.1) : nil }
                CardFaceView(card: pair.1, width: cardWidth, finnishIndex: finnishIndex, dimmed: lit == false)
                    .overlay {
                        // B: kaatava yhdistelmä korostuu kultaisella kehyksellä, muut himmenevät.
                        if lit == true {
                            RoundedRectangle(cornerRadius: cardWidth * 0.1, style: .continuous).strokeBorder(Color(hex: 0xFFD54F), lineWidth: 3)
                        }
                    }
                    .scaleEffect(lit == true ? CGFloat(burnHighlight?.scale ?? 1) : 1)
                    .rotationEffect(.degrees(pose.degrees))
                    .offset(x: CGFloat(pose.dx) + (lit == true ? (burnHighlight?.spreadOffset(of: pair.1, cardWidth: cardWidth) ?? 0) : 0), y: CGFloat(pose.dy))
                    .flightAnchor("card:\(pair.1.code)")
                    .opacity(hiddenArrivals.isHidden(pair.1, in: pile.id) ? 0 : 1)
                    .cardMatch(id: pair.0, in: namespace)
                    // Ei insertion-transitionia: kortti tulee näkyviin vain lentokopion luovutuksessa (animaatiojono.md 3.4).
                    .transition(.identity)
                    .zIndex(Double(i))
            }
        }
        .frame(width: size.width, height: size.height)
    }

    private func visibleCards(_ cards: [Card]) -> some View {
        let ids = TableLayout.uniqueIDs(cards)
        if CardThrow.isThrownPile(pile.id), !cards.isEmpty { return AnyView(thrownCards(cards)) }
        if spread { return AnyView(spreadCards(cards, ids: ids)) }
        let step = TableLayout.pileStep(count: cards.count, cardWidth: cardWidth, available: maxWidth)
        let total = cards.isEmpty ? 0 : cardWidth + step * CGFloat(cards.count - 1)
        return AnyView(ZStack(alignment: .leading) {
            ForEach(Array(zip(ids, cards).enumerated()), id: \.element.0) { i, pair in
                let pick = (tablePick?.pileID == pile.id && tablePick?.playable.contains(pair.1) == true) ? tablePick : nil
                let isSel = pick?.selected.contains(i) == true
                let mark = CaptureChoice.affects(pileID: pile.id) ? CaptureChoice.mark(pair.1, preview: captureHighlight?.preview) : nil
                // Heitetty kortti: deterministinen kiertymä ja siirtymä (lyöjän suuntaan); ankkuri on ennen siirtymää,
                // joten lennon loppupiste osuu kortin lopulliseen paikkaan.
                let pose = throwContext?.pose(pileID: pile.id, card: pair.1, index: i, cardWidth: cardWidth)
                CardFaceView(card: pair.1, width: cardWidth, finnishIndex: finnishIndex, dimmed: mark == .left)
                    .overlay {
                        if mark == .taken {
                            RoundedRectangle(cornerRadius: cardWidth * 0.1, style: .continuous).strokeBorder(Color.yellow, lineWidth: 3)
                        }
                    }
                    .rotationEffect(.degrees(pose?.degrees ?? 0))
                    .offset(x: CGFloat(pose?.dx ?? 0), y: CGFloat(pose?.dy ?? 0))
                    .flightAnchor("card:\(pair.1.code)")
                    .opacity(hiddenArrivals.isHidden(pair.1, in: pile.id) ? 0 : 1)
                    .cardMatch(id: pair.0, in: namespace)
                    .offset(x: CGFloat(i) * step, y: isSel || mark == .taken ? -cardWidth * 0.25 : 0)
                    .transition(.identity)
                    .modifier(TablePickGesture(pick: pick, index: i, card: pair.1))
            }
        }
        .frame(width: total, height: cards.isEmpty ? 0 : cardWidth * 1.4, alignment: .leading))
    }

    /// Kasino/laisto: kaikki pöytäkortit näkyvät erillään rivitettynä ruudukkona.
    private func spreadCards(_ cards: [Card], ids: [String]) -> some View {
        let cw = cardWidth * TableLayout.spreadScale(count: cards.count)
        let gap: CGFloat = 5
        let grid = TableLayout.spreadGrid(count: cards.count, cardWidth: cw, available: maxWidth, gap: gap)
        let cols = max(1, grid.columns)
        return ZStack(alignment: .topLeading) {
            ForEach(Array(zip(ids, cards).enumerated()), id: \.element.0) { i, pair in
                let mark = CaptureChoice.affects(pileID: pile.id) ? CaptureChoice.mark(pair.1, preview: captureHighlight?.preview) : nil
                CardFaceView(card: pair.1, width: cw, finnishIndex: finnishIndex, dimmed: mark == .left)
                    .overlay {
                        if mark == .taken {
                            RoundedRectangle(cornerRadius: cw * 0.1, style: .continuous).strokeBorder(Color.yellow, lineWidth: 3)
                        }
                    }
                    .flightAnchor("card:\(pair.1.code)")
                    .opacity(hiddenArrivals.isHidden(pair.1, in: pile.id) ? 0 : 1)
                    .cardMatch(id: pair.0, in: namespace)
                    .offset(x: CGFloat(i % cols) * (cw + gap), y: (CGFloat(i / cols) * (cw * 1.4 + gap)) + (mark == .taken ? -cw * 0.2 : 0))
                    .transition(.identity)
            }
        }
        .frame(width: cards.isEmpty ? 0 : CGFloat(min(cols, cards.count)) * (cw + gap) - gap,
               height: cards.isEmpty ? 0 : CGFloat(grid.rows) * (cw * 1.4 + gap) - gap, alignment: .topLeading)
    }
}

/// Oman avoimen pöytäpinon korttien valinta (ruotsalainen paskahousu): napautus valitsee, kaksoisnapautus pelaa pikasiirron.
struct TablePick: Sendable {
    var pileID: String
    var playable: Set<Card>
    var selected: Set<Int>
    var toggle: @MainActor @Sendable (Int) -> Void
    var quickPlay: @MainActor @Sendable (Card) -> Void
}

private struct TablePickKey: EnvironmentKey { static let defaultValue: TablePick? = nil }
extension EnvironmentValues {
    var tablePick: TablePick? {
        get { self[TablePickKey.self] }
        set { self[TablePickKey.self] = newValue }
    }
}

private struct TablePickGesture: ViewModifier {
    let pick: TablePick?
    let index: Int
    let card: Card

    func body(content: Content) -> some View {
        if let pick {
            content
                .onTapGesture { pick.toggle(index) }
                .simultaneousGesture(TapGesture(count: 2).onEnded { pick.quickPlay(card) })
                .accessibilityAddTraits(pick.selected.contains(index) ? .isSelected : [])
                .accessibilityHint(Text("Napauta valitaksesi", bundle: .module))
                .accessibilityAction(named: Text("Pelaa kortti", bundle: .module)) { pick.quickPlay(card) }
        } else {
            content
        }
    }
}

/// Rivit (ristiseiska: id alkaa "row"): jokaisella rivillä otsikko ja limittäiset kortit.
struct PileRowView: View {
    @Environment(\.hiddenArrivals) private var hiddenArrivals
    let pile: PileView
    let cardWidth: CGFloat
    let maxWidth: CGFloat
    let finnishIndex: Bool
    let namespace: Namespace.ID

    var body: some View {
        let cards = pile.visibleCards
        let ids = TableLayout.uniqueIDs(cards)
        let labelW: CGFloat = 44
        let step = TableLayout.pileStep(count: cards.count, cardWidth: cardWidth, available: maxWidth - labelW - 6)
        HStack(spacing: 6) {
            Text(EngineText.label(pile)).font(.caption2.weight(.semibold)).foregroundStyle(.white.opacity(0.85))
                .frame(width: labelW, alignment: .trailing).lineLimit(1).minimumScaleFactor(0.6)
            ZStack(alignment: .leading) {
                if cards.isEmpty {
                    RoundedRectangle(cornerRadius: cardWidth * 0.1)
                        .strokeBorder(Color.white.opacity(0.25), style: StrokeStyle(lineWidth: 1, dash: [3]))
                        .frame(width: cardWidth, height: cardWidth * 1.4)
                }
                ForEach(Array(zip(ids, cards).enumerated()), id: \.element.0) { i, pair in
                    CardFaceView(card: pair.1, width: cardWidth, finnishIndex: finnishIndex)
                        .flightAnchor("card:\(pair.1.code)")
                        .opacity(hiddenArrivals.isHidden(pair.1, in: pile.id) ? 0 : 1)
                        .cardMatch(id: pair.0, in: namespace)
                        .offset(x: CGFloat(i) * step)
                        .transition(.identity)
                }
            }
            .frame(width: max(cardWidth, cardWidth + step * CGFloat(max(0, cards.count - 1))), height: cardWidth * 1.4, alignment: .leading)
        }
        .frame(maxWidth: .infinity)
        .flightAnchor("pile:\(pile.id)")
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Text("\(EngineText.label(pile)), \(cards.count) korttia", bundle: .module))
    }
}

/// Rivittyvä asettelu (painikkeet, pinot).
struct FlowLayout: Layout {
    var spacing: CGFloat = 8
    var alignment: HorizontalAlignment = .center

    private func rows(_ proposal: ProposedViewSize, _ subviews: Subviews) -> (rows: [[Int]], sizes: [CGSize], width: CGFloat, height: CGFloat) {
        let maxW = proposal.width ?? .infinity
        // Yksittäinen alkio ei saa leventää asettelua tarjottua leveyttä suuremmaksi (pitkä painiketeksti rivittyy/skaalautuu).
        let sizes = subviews.map { sv -> CGSize in
            let ideal = sv.sizeThatFits(.unspecified)
            guard maxW.isFinite, ideal.width > maxW else { return ideal }
            let fitted = sv.sizeThatFits(ProposedViewSize(width: maxW, height: nil))
            return CGSize(width: min(fitted.width, maxW), height: fitted.height)
        }
        var rows: [[Int]] = [[]]
        var x: CGFloat = 0
        var width: CGFloat = 0
        for (i, s) in sizes.enumerated() {
            if x > 0, x + s.width > maxW { rows.append([]); x = 0 }
            rows[rows.count - 1].append(i)
            x += s.width + spacing
            width = max(width, x - spacing)
        }
        let height = rows.reduce(CGFloat(0)) { acc, r in
            acc + (r.map { sizes[$0].height }.max() ?? 0)
        } + spacing * CGFloat(max(0, rows.count - 1))
        return (rows, sizes, width, height)
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let r = rows(proposal, subviews)
        return CGSize(width: r.width, height: r.height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let r = rows(proposal, subviews)
        var y = bounds.minY
        for row in r.rows {
            let rowW = row.reduce(CGFloat(0)) { $0 + r.sizes[$1].width } + spacing * CGFloat(max(0, row.count - 1))
            var x: CGFloat
            switch alignment {
            case .leading: x = bounds.minX
            case .trailing: x = bounds.maxX - rowW
            default: x = bounds.midX - rowW / 2
            }
            let rowH = row.map { r.sizes[$0].height }.max() ?? 0
            for i in row {
                subviews[i].place(at: CGPoint(x: x, y: y), anchor: .topLeading, proposal: ProposedViewSize(r.sizes[i]))
                x += r.sizes[i].width + spacing
            }
            y += rowH + spacing
        }
    }
}

/// Tiivis paikkakohtaisten pinojen ruudukko (ruotsalainen paskahousu, monta paikkaa): rivi = paikan numero,
/// avoimet pöytäkortit ja piilokorttien pino vierekkäin. Tarkat otsikot ovat saavutettavuustekstissä.
struct SeatPilesGrid: View {
    /// (paikan indeksi, pöytäpino, piilopino)
    let entries: [(seat: Int, table: PileView, hidden: PileView?)]
    let cardWidth: CGFloat
    let maxWidth: CGFloat
    let finnishIndex: Bool
    let namespace: Namespace.ID

    var body: some View {
        FlowLayout(spacing: 8) {
            ForEach(entries, id: \.seat) { e in
                HStack(spacing: 4) {
                    Text("\(e.seat + 1)")
                        .font(.caption2.weight(.bold)).foregroundStyle(.white.opacity(0.85))
                        .frame(minWidth: 10)
                    PileStackView(pile: e.table, cardWidth: cardWidth, maxWidth: maxWidth,
                                  finnishIndex: finnishIndex, namespace: namespace, showsLabel: false)
                    if let h = e.hidden {
                        PileStackView(pile: h, cardWidth: cardWidth, maxWidth: maxWidth,
                                      finnishIndex: finnishIndex, namespace: namespace, showsLabel: false)
                    }
                }
            }
        }
    }
}

extension TableLayout {
    /// Paikkakohtaiset pinot ("table-N" + "hidden-N") erikseen, kun niitä on vähintään `threshold`; loput tavallisina.
    static func splitSeatPiles(_ piles: [PileView], threshold: Int = 5)
        -> (seatPiles: [(seat: Int, table: PileView, hidden: PileView?)], others: [PileView]) {
        let tables = piles.compactMap { p -> (Int, PileView)? in
            guard p.id.hasPrefix("table-"), let i = Int(p.id.dropFirst("table-".count)) else { return nil }
            return (i, p)
        }
        guard tables.count >= threshold else { return ([], piles) }
        let entries = tables.map { i, t in (seat: i, table: t, hidden: piles.first { $0.id == "hidden-\(i)" }) }
        let used = Set(entries.flatMap { [$0.table.id, $0.hidden?.id ?? ""] })
        return (entries, piles.filter { !used.contains($0.id) })
    }
}

private struct CardMatchEnabledKey: EnvironmentKey { static let defaultValue = true }
extension EnvironmentValues {
    /// Kortin siirtoanimaatio (matchedGeometryEffect) pois, kun samoja kortteja on useita (kaksi pakkaa):
    /// muuten samalla tunnisteella olevat näkymät ottavat toistensa koon ja paikan.
    var cardMatchEnabled: Bool {
        get { self[CardMatchEnabledKey.self] }
        set { self[CardMatchEnabledKey.self] = newValue }
    }
}

private struct CardMatch: ViewModifier {
    let id: String
    let namespace: Namespace.ID
    @Environment(\.cardMatchEnabled) private var enabled

    func body(content: Content) -> some View {
        if enabled { content.matchedGeometryEffect(id: id, in: namespace) } else { content }
    }
}

extension View {
    func cardMatch(id: String, in namespace: Namespace.ID) -> some View { modifier(CardMatch(id: id, namespace: namespace)) }
}

/// Pinon napautus (paskahousu: pinon nosto, kokeile pakasta): kun siirto on laillinen, pino korostuu osoittimen alla ja napautus lähettää sen.
struct PileTap: Sendable {
    var pileID: String
    /// Saavutettavuustoiminnon nimi.
    var label: String = ""
    /// Pakkosiirron laskuri (palvelin tekee siirron itse): rengas pinon ympärillä.
    var countdown: PileCountdown?
    var action: @MainActor @Sendable () -> Void
}

struct PileCountdown: Equatable, Sendable {
    var start: Date
    var end: Date
}

private struct PileTapKey: EnvironmentKey { static let defaultValue: [PileTap] = [] }
extension EnvironmentValues {
    var pileTaps: [PileTap] {
        get { self[PileTapKey.self] }
        set { self[PileTapKey.self] = newValue }
    }
}

private struct PileTapModifier: ViewModifier {
    let tap: PileTap?
    @Binding var hovering: Bool

    func body(content: Content) -> some View {
        if let tap {
            content
                .padding(4)
                .background(RoundedRectangle(cornerRadius: 8, style: .continuous).fill(Color.yellow.opacity(hovering ? 0.25 : 0.08)))
                .overlay(RoundedRectangle(cornerRadius: 8, style: .continuous).strokeBorder(Color.yellow.opacity(hovering ? 0.95 : 0.35), lineWidth: hovering ? 2.5 : 1))
                .overlay {
                    if let c = tap.countdown {
                        TimelineView(.animation(minimumInterval: 0.05)) { ctx in
                            let p = AutoMoveCountdown.progress(window: (c.start, c.end), now: ctx.date)
                            RoundedRectangle(cornerRadius: 8, style: .continuous)
                                .trim(from: 0, to: 1 - p)
                                .stroke(Color.orange, style: StrokeStyle(lineWidth: 4, lineCap: .round))
                                .rotationEffect(.degrees(-90))
                        }
                        .accessibilityIdentifier("autoMoveRing")
                    }
                }
                .scaleEffect(hovering ? 1.04 : 1)
                .animation(.snappy(duration: 0.15), value: hovering)
                .contentShape(Rectangle())
                .onHover { hovering = $0 }
                .onTapGesture { tap.action() }
                .accessibilityAddTraits(.isButton)
                .accessibilityAction(named: Text(tap.label)) { tap.action() }
        } else {
            content
        }
    }
}
