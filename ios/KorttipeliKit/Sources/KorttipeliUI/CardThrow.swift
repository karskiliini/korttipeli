import SwiftUI
import KorttipeliCore

/// "Heitetty" kortti (SPEC §10, 22.10.): pelipakkaan/tikkiin lyöty kortti jää pienellä deterministisellä kiertymällä ja siirtymällä
/// (kortista ja siirron numerosta johdettu hajautus, ei satunnaisuutta), painotettuna lyöjän istumapaikan suuntaan.
/// Kortit ovat silti aina hieman päällekkäin ja myöhempi on aiemman päällä, joten lyöntijärjestys näkyy.
struct ThrowPose: Equatable, Sendable {
    /// Kiertymä asteina (korkeintaan ±`CardThrow.maxDegrees`).
    var degrees: Double
    var dx: Double
    var dy: Double
}

enum CardThrow {
    /// Samat vakiot ja kaava kuin webissä (`web/src/game/throw.ts`), jotta ulkoasu on yhtenäinen: siirtymä kortin leveyksinä.
    static let sideX = 0.18
    static let sideY = 0.14
    static let jitterWidths = 0.04
    /// Kiertymän yläraja asteina.
    static let maxDegrees = 9.0

    /// Pinot, joihin kortti "heitetään" (pelipakka/tikki/hylkypakka). Ei kasinon pöytää eikä ristiseiskan rivejä.
    static func isThrownPile(_ id: String) -> Bool { ["pile", "trick", "discard"].contains(id) }

    /// Vakaa FNV-1a-hajautus kortista ja siirron numerosta (pinon n:s kortti); sama kuin webin `hash32("kortti:n")`.
    static func hash(_ card: Card, move: Int) -> UInt32 {
        var h: UInt32 = 2_166_136_261
        for byte in "\(card.code):\(move)".utf8 {
            h ^= UInt32(byte)
            h = h &* 16_777_619
        }
        h ^= h >> 15; h = h &* 2_246_822_519; h ^= h >> 13
        return h
    }

    /// Luku väliltä -1…1 hashin kahdeksan bitin lohkosta.
    static func unit(_ h: UInt32, _ shift: UInt32) -> Double { Double((h >> shift) & 0xff) / 127.5 - 1 }

    /// Suurin siirtymä akseleittain pisteinä (kortin leveydellä `cardWidth`).
    static func maxOffset(cardWidth: CGFloat) -> (x: Double, y: Double) {
        let w = Double(cardWidth)
        return ((sideX + jitterWidths) * w, (sideY + jitterWidths) * w)
    }

    /// `toward` = yksikkövektori pinon keskipisteestä lyöjän paikkaa kohti (näyttökoordinaatit, y alas); nil = ei tiedossa.
    static func pose(card: Card, move: Int, toward: (x: Double, y: Double)?, cardWidth: CGFloat) -> ThrowPose {
        let h = hash(card, move: move)
        let w = Double(cardWidth)
        return ThrowPose(
            degrees: unit(h, 16) * maxDegrees,
            dx: ((toward?.x ?? 0) * sideX + unit(h, 0) * jitterWidths) * w,
            dy: ((toward?.y ?? 0) * sideY + unit(h, 8) * jitterWidths) * w)
    }

    /// Paikan suunta pinon keskipisteestä: slotti 0 = alhaalla (0, 1), kasvaa myötäpäivään.
    static func direction(slot: Int, count: Int) -> (x: Double, y: Double) {
        let a = TableLayout.angle(slot: slot, count: count)
        return (-sin(a), cos(a))
    }
}

/// Lyöntipakan "kasa" (SPEC §10, 22.10.): pinosta näkyy useita päällimmäisiä lyötyjä kortteja selvästi hajalleen heitettyinä,
/// jotta jokaisen näkyvän kortin erottaa. Kortin paikka riippuu vain kortista ja sen järjestysnumerosta pinossa (ei pinon
/// muista korteista), joten kortti pysyy paikallaan, kun uusia lyödään sen päälle. Viisi peräkkäistä korttia osuu aina eri
/// paikkaan (siksak-rivi), kallistus on aina erottuva ja kortit painottuvat hieman lyöjän puolelle.
enum PileHeap {
    /// Näkyvien päällimmäisten korttien määrä (webissä ei vakiota: sovittu 5).
    static let shownCount = 5
    /// Paikat kortin leveyksinä kasan keskipisteestä (siksak, jotta peräkkäiset kortit eivät asetu samalle riville).
    static let slots: [(x: Double, y: Double)] = [(-0.48, 0.10), (-0.24, -0.12), (0.0, 0.12), (0.24, -0.10), (0.48, 0.08)]
    /// Lyöjän suuntaan painotus ja pieni satunnaisuus kortin leveyksinä.
    static let leanX = 0.05
    static let leanY = 0.04
    static let jitter = 0.02
    /// Kallistus asteina: aina vähintään `minDegrees`, korkeintaan `maxDegrees` (kumpaankin suuntaan).
    static let minDegrees = 4.0
    static let maxDegrees = 14.0

    /// Kortin järjestysnumero pinossa (0 = alin), kun pinossa on `pileCount` korttia ja kortti on näkyvien korttien listan
    /// paikassa `index` (`visibleCount` näkyvää, pinon päällimmäiset). Sama numero kuin kasan korteilla (`first + j`).
    static func moveIndex(pileCount: Int, visibleCount: Int, index: Int) -> Int {
        max(0, pileCount - (visibleCount - index))
    }

    /// Näytettävät kortit: pinon `shownCount` päällimmäistä.
    static func shown(_ cards: [Card]) -> [Card] { Array(cards.suffix(shownCount)) }

    /// Kasan vakiokehys (kortin leveydellä): kaikki asennot mahtuvat siihen.
    static func size(cardWidth: CGFloat) -> CGSize {
        let w = Double(cardWidth)
        let ex = (slots.map { abs($0.x) }.max() ?? 0) + leanX + jitter
        let ey = (slots.map { abs($0.y) }.max() ?? 0) + leanY + jitter
        return CGSize(width: w * (1 + 2 * ex), height: w * (1.4 + 2 * ey))
    }

    /// Kortin asento kasan keskipisteestä. `move` = kortin järjestysnumero pinossa (0 = alin).
    static func pose(card: Card, move: Int, toward: (x: Double, y: Double)?, cardWidth: CGFloat) -> ThrowPose {
        let h = CardThrow.hash(card, move: move)
        let w = Double(cardWidth)
        let slot = slots[((move % slots.count) + slots.count) % slots.count]
        let sign = (h >> 31) & 1 == 0 ? 1.0 : -1.0
        let magnitude = minDegrees + Double((h >> 16) & 0xff) / 255 * (maxDegrees - minDegrees)
        return ThrowPose(
            degrees: sign * magnitude,
            dx: (slot.x + (toward?.x ?? 0) * leanX + CardThrow.unit(h, 0) * jitter) * w,
            dy: (slot.y + (toward?.y ?? 0) * leanY + CardThrow.unit(h, 8) * jitter) * w)
    }
}

/// Kuka löi minkäkin kortin missäkin pinossa (johdetaan `play`-tapahtumista; näkymässä ei ole lyöjää). Tieto säilyy, kunnes sama
/// kortti lyödään uudelleen, jotta pinon keräyksen ajan näytetyt kortit pysyvät paikoillaan.
struct PlayLedger: Equatable, Sendable {
    private(set) var seats: [String: [String: Int]] = [:]
    /// Pinoon lyötyjen korttien järjestys (vanhin ensin). Palvelin voi kertoa pinosta vain päällimmäisen kortin (Seiskanvaihto);
    /// aiemmat kortit tunnetaan tapahtumista ja aiemmista näkymistä.
    private(set) var order: [String: [Card]] = [:]
    static let maxTrail = 60

    func seat(of card: Card, in pileID: String) -> Int? { seats[pileID]?[card.code] }

    mutating func record(events: [JSONValue], context: FlightContext) {
        for e in events {
            guard let type = e["type"]?.stringValue, let p = e["player"]?.intValue else { continue }
            var cards: [Card] = []
            switch type {
            case "play", "seven", "playFromDeck":
                cards = cardList(e["cards"]) + cardList(e["card"])
            case "reveal":
                guard e["fromDeck"]?.boolValue == true || e["hidden"]?.boolValue == true else { continue }
                cards = cardList(e["card"]) + cardList(e["cards"])
            default:
                continue
            }
            for card in cards {
                let dest = type == "reveal"
                    ? FlightPlanner.firstExisting(["pile"], in: context)
                    : FlightPlanner.playDestination(card: card, context: context)
                guard let id = dest?.pileID, CardThrow.isThrownPile(id) else { continue }
                seats[id, default: [:]][card.code] = p
                append(card, to: id)
            }
        }
    }

    private mutating func append(_ card: Card, to pileID: String) {
        var list = order[pileID, default: []]
        list.append(card)
        if list.count > Self.maxTrail { list.removeFirst(list.count - Self.maxTrail) }
        order[pileID] = list
    }

    /// Uusi näkymä: pinon päällimmäinen kortti liitetään järjestykseen, kun se ei jo ole viimeisenä (esim. pelin aloituskortti,
    /// jota kukaan ei ole lyönyt; palvelin voi kertoa pinosta vain päällimmäisen).
    mutating func observe(piles: [PileView]) {
        for pile in piles where CardThrow.isThrownPile(pile.id) {
            let cards = pile.visibleCards
            guard let top = cards.last, order[pile.id]?.last != top else { continue }
            append(top, to: pile.id)
        }
    }

    /// Pinon näytettävät kortit lyöntijärjestyksessä: palvelimen kortit, tai tapahtumista kertynyt järjestys, kun palvelin
    /// kertoo vain päällimmäisen (viimeinen kortti vastaa palvelimen päällimmäistä, muuten ei luotettavaa historiaa).
    func cards(of pile: PileView) -> [Card] {
        let server = pile.visibleCards
        guard CardThrow.isThrownPile(pile.id), pile.count > server.count, let top = server.last,
              let trail = order[pile.id], trail.last == top else { return server }
        return Array(trail.suffix(pile.count))
    }

    /// Pinon näkymä, jonka kortit ovat `cards(of:)`.
    func resolved(_ pile: PileView) -> PileView {
        let cs = cards(of: pile)
        guard cs.count != pile.visibleCards.count else { return pile }
        var p = pile
        p.cards = cs.map(\.code)
        return p
    }

    private func cardList(_ v: JSONValue?) -> [Card] {
        guard let v else { return [] }
        if let s = v.stringValue { return Card(s).map { [$0] } ?? [] }
        return (v.arrayValue ?? []).compactMap { $0.stringValue.flatMap(Card.init) }
    }
}

/// Heitettyjen korttien asettelutiedot pöydän yli (ympäristöarvo): paikkojen suunnat ja lyöjätieto.
struct ThrowContext: Equatable, Sendable {
    var ledger = PlayLedger()
    /// Paikka -> yksikkövektori pöydän keskipisteestä paikkaa kohti.
    var directions: [Int: Direction] = [:]

    struct Direction: Equatable, Sendable { var x: Double; var y: Double }

    static func directions(order: [Int]) -> [Int: Direction] {
        var out: [Int: Direction] = [:]
        for (slot, seat) in order.enumerated() {
            let d = CardThrow.direction(slot: slot, count: order.count)
            out[seat] = Direction(x: d.x, y: d.y)
        }
        return out
    }

    /// Lyöntipakan kasan asento: pinon `index`:s kortti (SPEC §10, `PileHeap`).
    func heapPose(pileID: String, card: Card, index: Int, cardWidth: CGFloat) -> ThrowPose? {
        guard CardThrow.isThrownPile(pileID) else { return nil }
        let d = ledger.seat(of: card, in: pileID).flatMap { directions[$0] }
        return PileHeap.pose(card: card, move: index, toward: d.map { ($0.x, $0.y) }, cardWidth: cardWidth)
    }

    /// Pinon `index`:s kortti: asento (kiertymä + siirtymä).
    func pose(pileID: String, card: Card, index: Int, cardWidth: CGFloat) -> ThrowPose? {
        guard CardThrow.isThrownPile(pileID) else { return nil }
        let d = ledger.seat(of: card, in: pileID).flatMap { directions[$0] }
        return CardThrow.pose(card: card, move: index, toward: d.map { ($0.x, $0.y) }, cardWidth: cardWidth)
    }
}

private struct ThrowContextKey: EnvironmentKey { static let defaultValue: ThrowContext? = nil }
extension EnvironmentValues {
    var throwContext: ThrowContext? {
        get { self[ThrowContextKey.self] }
        set { self[ThrowContextKey.self] = newValue }
    }
}
