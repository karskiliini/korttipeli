import SwiftUI
import KorttipeliCore

/// Risti-seiskan pöytä (rules/risti-seiska.md "Pöydän asettelu"): seiskat vaakarivissä, maan 8 ja suuremmat seiskan
/// yläpuolen pinossa ja 6 ja pienemmät alapuolen pinossa (sarake per maa). Pinoista näkyy vain viimeisin lyöty kortti;
/// suljettu puoli (A/K lyöty) näkyy nurin käännettynä pinona. Puhdas logiikka (testattavissa).
struct SevensColumn: Equatable, Identifiable {
    var suit: Suit
    var seven: Card?
    /// Yläpuolen pino pelijärjestyksessä (8, 9, …; viimeinen on päällimmäinen).
    var high: [Card]
    /// Alapuolen pino pelijärjestyksessä (6, 5, …; viimeinen on päällimmäinen).
    var low: [Card]
    var highClosed = false
    var lowClosed = false

    var id: String { suit.rawValue }
    /// Pinojen tunnisteet (lentoankkurit `pile:<id>`); seiskan pino on moottorin `row-<maa>`.
    var sevenPileID: String { "row-\(suit.rawValue)" }
    var highPileID: String { "row-\(suit.rawValue)-hi" }
    var lowPileID: String { "row-\(suit.rawValue)-lo" }
}

enum SevensBoard {
    /// Maiden järjestys sarakkeissa ja käden oletusryhmityksessä (mustat ja punaiset vuorotellen).
    static let suitOrder: [Suit] = [.clubs, .diamonds, .spades, .hearts]

    /// Ylä- vai alapuoli: yli 7 ylös, alle 7 alas; ässä sen mukaan mihin päähän se on valittu (A=14 ylös, muuten alas).
    static func isHigh(_ card: Card, aceHigh: Bool) -> Bool {
        card.rank > 7 || (card.rank == 1 && aceHigh)
    }

    /// Sarakkeet pöytänäkymästä. Ensisijaisesti moottorin `rows` (lowCards/highCards/closed), muuten johdetaan `row-<maa>`-pinoista.
    static func columns(piles: [PileView], aceEnd: String?, rows: JSONValue?) -> [SevensColumn] {
        let aceHigh = aceEnd == "high"
        return suitOrder.map { suit in
            let key = suit.rawValue
            if let r = rows?[key], let obj = r.objectValue {
                func cards(_ k: String) -> [Card] { (obj[k]?.arrayValue ?? []).compactMap { $0.stringValue.flatMap(Card.init) } }
                let seven = obj["seven"]?.stringValue.flatMap(Card.init)
                return SevensColumn(suit: suit, seven: seven, high: cards("highCards"), low: cards("lowCards"),
                                    highClosed: obj["highClosed"]?.boolValue ?? false, lowClosed: obj["lowClosed"]?.boolValue ?? false)
            }
            let all = piles.first { $0.id == "row-\(key)" }?.visibleCards ?? []
            let seven = all.first { $0.rank == 7 }
            let high = all.filter { $0.rank != 7 && isHigh($0, aceHigh: aceHigh) }
                .sorted { pos($0, aceHigh: aceHigh) < pos($1, aceHigh: aceHigh) }
            let low = all.filter { $0.rank != 7 && !isHigh($0, aceHigh: aceHigh) }
                .sorted { pos($0, aceHigh: aceHigh) > pos($1, aceHigh: aceHigh) }
            return SevensColumn(suit: suit, seven: seven, high: high, low: low)
        }
    }

    private static func pos(_ c: Card, aceHigh: Bool) -> Int { c.rank == 1 ? (aceHigh ? 14 : 1) : c.rank }

    struct Metrics: Equatable {
        var cardWidth: CGFloat
        var columnGap: CGFloat
        var rowGap: CGFloat
        var width: CGFloat
        var height: CGFloat
    }

    /// Mitat: neljä saraketta mahtuu annettuun leveyteen ja kolme korttia (yläpino, seiska, alapino) annettuun korkeuteen.
    static func metrics(available: CGSize, preferredCardWidth: CGFloat, reservedTop: CGFloat = 0) -> Metrics {
        let colGap: CGFloat = 6, rowGap: CGFloat = SevensBoard.rowGap
        let byWidth = (available.width - 3 * colGap) / 4
        let byHeight = available.height > 1 ? (available.height - reservedTop - 2 * rowGap) / (3 * 1.4) : preferredCardWidth
        let cw = max(20, min(preferredCardWidth, byWidth, byHeight))
        return Metrics(cardWidth: cw, columnGap: colGap, rowGap: rowGap,
                       width: 4 * cw + 3 * colGap, height: 3 * cw * 1.4 + 2 * rowGap + reservedTop)
    }

    /// Pysyvä ässämerkintä pöydällä: valittu arvo ("A = 1" / "A = 14") tai valinta kesken; nil = ei merkintää (ei Risti-seiskaa).
    static func aceLabel(aceValue: Int?, choicePending: Bool, loc: EventLoc = .current) -> String? {
        if let v = aceValue { return loc.string("Ässä: \(v == 1 ? "A = 1" : "A = 14")") }
        return choicePending ? loc.string("Ässän arvo valitaan") : nil
    }

    static let aceChipHeight: CGFloat = 20
    /// Ylä-/alapakan ja seiskan väli (pt): pakat eivät saa koskettaa seiskaa (laskuriMerkin ylitys 2 pt mahtuu väliin).
    static let rowGap: CGFloat = 8

    /// Rajalaatikot (näkymän koordinaatit): [maa] -> (yläpakka, seiska, alapakka). Sama asettelu kuin `SevensBoardView`.
    static func frames(metrics m: Metrics, hasAceChip: Bool) -> [(high: CGRect, seven: CGRect, low: CGRect)] {
        let top: CGFloat = hasAceChip ? aceChipHeight : 0
        let ch = m.cardWidth * 1.4
        return (0..<4).map { i in
            let x = CGFloat(i) * (m.cardWidth + m.columnGap)
            func r(_ k: Int) -> CGRect { CGRect(x: x, y: top + CGFloat(k) * (ch + m.rowGap), width: m.cardWidth, height: ch) }
            return (r(0), r(1), r(2))
        }
    }

    /// Yhden pinon näyttö: näkyvät kortit (saapumattomia ei lasketa) ja näytetäänkö selkäpuoli. Pakat ovat itsenäisiä:
    /// vain pinon OMA saapuva kortti avaa suljetun pinon, toisen pinon saapuminen ei kaada sitä uudelleen.
    static func stackDisplay(cards: [Card], closed: Bool, pileID: String, hidden: HiddenArrivals) -> (shown: [Card], showsBack: Bool) {
        let shown = cards.filter { !hidden.isHidden($0, in: pileID) }
        return (shown, closed && shown.count == cards.count && !shown.isEmpty)
    }
}

/// Seiskarivi: neljä saraketta, kussakin yläpino, seiska ja alapino.
struct SevensBoardView: View {
    let columns: [SevensColumn]
    let metrics: SevensBoard.Metrics
    var finnishIndex = false
    var aceText: String?
    @Environment(\.hiddenArrivals) private var hiddenArrivals

    var body: some View {
        VStack(spacing: 0) {
            if let aceText {
                Text(aceText)
                    .font(.caption.weight(.semibold)).foregroundStyle(.white)
                    .padding(.horizontal, 8).padding(.vertical, 1)
                    .background(Color.black.opacity(0.45), in: Capsule())
                    .frame(height: SevensBoard.aceChipHeight)
                    .accessibilityIdentifier("aceChip")
            }
            columnsRow
        }
        .frame(width: metrics.width, height: metrics.height)
        .accessibilityElement(children: .contain)
    }

    private var columnsRow: some View {
        HStack(alignment: .top, spacing: metrics.columnGap) {
            ForEach(columns) { col in
                VStack(spacing: metrics.rowGap) {
                    stack(col.high, id: col.highPileID, closed: col.highClosed, suit: col.suit)
                    sevenSlot(col)
                    stack(col.low, id: col.lowPileID, closed: col.lowClosed, suit: col.suit)
                }
                .frame(width: metrics.cardWidth)
            }
        }
    }

    private var cardHeight: CGFloat { metrics.cardWidth * 1.4 }

    @ViewBuilder
    private func sevenSlot(_ col: SevensColumn) -> some View {
        let cw = metrics.cardWidth
        ZStack {
            Color.clear.frame(width: cw, height: cardHeight)
            if let seven = col.seven, !hiddenArrivals.isHidden(seven, in: col.sevenPileID) {
                CardFaceView(card: seven, width: cw, finnishIndex: finnishIndex)
                    .flightAnchor("card:\(seven.code)")
                    .transition(.asymmetric(insertion: .scale(scale: 1.35).combined(with: .opacity), removal: .opacity))
            } else {
                emptySlot(suit: col.suit, label: true)
            }
        }
        .flightAnchor("pile:\(col.sevenPileID)")
    }

    private func emptySlot(suit: Suit, label: Bool) -> some View {
        let cw = metrics.cardWidth
        return RoundedRectangle(cornerRadius: cw * 0.1)
            .strokeBorder(Color.white.opacity(0.3), style: StrokeStyle(lineWidth: 1, dash: [3]))
            .frame(width: cw, height: cardHeight)
            .overlay {
                if label {
                    Text(suit.symbol).font(.system(size: cw * 0.5)).foregroundStyle(.white.opacity(0.35))
                }
            }
    }

    /// Pino: vain viimeisin (saapumattomia lentäviä kortteja ei vielä lasketa) kortti näkyy; suljettu puoli nurin; määrä merkkinä.
    @ViewBuilder
    private func stack(_ cards: [Card], id: String, closed: Bool, suit: Suit) -> some View {
        let cw = metrics.cardWidth
        let (shown, showsBack) = SevensBoard.stackDisplay(cards: cards, closed: closed, pileID: id, hidden: hiddenArrivals)
        ZStack {
            Color.clear.frame(width: cw, height: cardHeight)
            if let top = shown.last {
                if showsBack {
                    CardBackView(width: cw)
                        .transition(.opacity)
                } else {
                    CardFaceView(card: top, width: cw, finnishIndex: finnishIndex)
                        .flightAnchor("card:\(top.code)")
                        .transition(.asymmetric(insertion: .scale(scale: 1.35).combined(with: .opacity), removal: .opacity))
                }
                if shown.count > 1 {
                    Text("\(shown.count)")
                        .font(.system(size: max(9, cw * 0.22), weight: .bold, design: .rounded))
                        .foregroundStyle(.white)
                        .padding(.horizontal, 4).padding(.vertical, 1)
                        .background(Color.black.opacity(0.65), in: Capsule())
                        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
                        .offset(x: 2, y: 2)
                }
            } else {
                emptySlot(suit: suit, label: false)
            }
        }
        .frame(width: cw, height: cardHeight)
        .flightAnchor("pile:\(id)")
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: "\(suit.symbol) \(shown.count)"))
    }
}

enum SevensLogic {
    /// Julkinen `aceEnd {player, end, value}` -tapahtuma -> ilmoitusteksti ("Pekka valitsi ässän arvoksi 14"); muuten nil.
    static func aceNoticeText(_ events: [JSONValue], name: (Int) -> String, loc: EventLoc = .current) -> String? {
        guard let e = events.last(where: { $0["type"]?.stringValue == "aceEnd" }) else { return nil }
        let v = e["value"]?.intValue ?? (e["end"]?.stringValue == "low" ? 1 : 14)
        let who = e["player"]?.intValue.map(name) ?? loc.string("Joku")
        return loc.string("\(who) valitsi ässän arvoksi \(v)")
    }
}
