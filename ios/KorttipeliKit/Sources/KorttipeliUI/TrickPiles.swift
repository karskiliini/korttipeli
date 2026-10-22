import SwiftUI
import KorttipeliCore

/// Joukkueen tikkipinot (Ristikontra `won0`/`won1`, Marjapussi `taken0`…): yksi pino per joukkue, kiinteästi yhden joukkueen
/// pelaajan luona pöydän syrjässä, pienempinä kortteina kuin pelikortit (SPEC §10 "Tikkipinot"). Puhdas asettelu (testattavissa).
enum TrickPileLayout {
    /// Pinon korttien leveys (pelikortit ovat 44–104).
    static let cardWidth: CGFloat = 22
    static let gap: CGFloat = 4
    static var size: CGSize { CGSize(width: cardWidth + 12, height: cardWidth * 1.4 + 12) }

    /// `won0`, `won1`, `taken0`, `taken1`… (ei kasinon `taken-N`, ei Raminan yhteistä `won`-pinoa).
    static func teamIndex(_ id: String) -> Int? {
        for prefix in ["won", "taken"] where id.hasPrefix(prefix) {
            let rest = id.dropFirst(prefix.count)
            if !rest.isEmpty, rest.allSatisfy(\.isNumber) { return Int(rest) }
        }
        return nil
    }

    static func isTrickPile(_ id: String) -> Bool { teamIndex(id) != nil }

    /// Pinon joukkueen paikat: 4+ pelaajan joukkuepelissä parilliset/parittomat paikat, muuten yksi paikka per pino.
    static func memberSeats(pileID: String, numPlayers: Int) -> [Int] {
        guard let t = teamIndex(pileID), numPlayers > 0 else { return [] }
        if numPlayers >= 4, numPlayers % 2 == 0 { return (0..<numPlayers).filter { $0 % 2 == t % 2 } }
        return t < numPlayers ? [t] : []
    }

    /// Pelaaja, jonka luona pino on: tallennettu (ensimmäisen tikin ottaja) tai oletuksena oma paikka / joukkueen ensimmäinen
    /// paikka näyttöjärjestyksessä (`order` = paikat slotti 0:sta alkaen).
    static func ownerSeat(pileID: String, numPlayers: Int, mySeat: Int?, order: [Int], recorded: [String: Int]) -> Int? {
        let members = memberSeats(pileID: pileID, numPlayers: numPlayers)
        if let r = recorded[pileID], members.contains(r) { return r }
        if let me = mySeat, members.contains(me) { return me }
        return order.first { members.contains($0) } ?? members.first
    }

    /// Kasinon ottopinon omistaja: yksikkö on paikka (4 yksikköä/4 pelaajaa tai 2/2) -> sama paikka; parikasinossa (yksiköitä
    /// vähemmän kuin pelaajia) joukkueen ensimmäisen ottajan paikka (oletuksena oma paikka tai joukkueen ensimmäinen).
    static func capturedOwner(unit: Int, pileID: String, numPlayers: Int, mySeat: Int?, order: [Int], recorded: [String: Int]) -> Int? {
        guard unit >= 0 else { return nil }
        let pairs = numPlayers >= 4 && numPlayers % 2 == 0
        guard pairs else { return unit < numPlayers ? unit : nil }
        let members = (0..<numPlayers).filter { $0 % 2 == unit % 2 }
        if let r = recorded[pileID], members.contains(r) { return r }
        if let me = mySeat, members.contains(me) { return me }
        return order.first { members.contains($0) } ?? members.first
    }

    /// Pinon keskipiste. Kiinteä: riippuu vain paikan sijainnista, pöydän koosta ja keskialueesta, ei korttien määrästä.
    /// Kokeilee paikan vierestä (vasen, oikea, alla, päällä) ensimmäistä pöydän sisällä olevaa vapaata paikkaa, joka ei leikkaa
    /// vältettäviä alueita (keskialue, muut paikat, aiemmat pinot); useammasta vapaasta valitaan kauimpana keskustasta oleva (syrjässä).
    static func position(seat: CGPoint, seatSize: CGSize, table: CGSize, avoid: [CGRect]) -> CGPoint {
        let s = size
        let seatRect = CGRect(x: seat.x - seatSize.width / 2, y: seat.y - seatSize.height / 2, width: seatSize.width, height: seatSize.height)
        let candidates: [CGPoint] = [
            CGPoint(x: seatRect.minX - gap - s.width / 2, y: seat.y),
            CGPoint(x: seatRect.maxX + gap + s.width / 2, y: seat.y),
            CGPoint(x: seat.x, y: seatRect.maxY + gap + s.height / 2),
            CGPoint(x: seat.x, y: seatRect.minY - gap - s.height / 2),
        ]
        let bounds = CGRect(origin: .zero, size: table)
        let centre = CGPoint(x: table.width / 2, y: table.height / 2)
        func rect(_ p: CGPoint) -> CGRect { CGRect(x: p.x - s.width / 2, y: p.y - s.height / 2, width: s.width, height: s.height) }
        func overlap(_ p: CGPoint) -> CGFloat {
            avoid.reduce(CGFloat(0)) { acc, a in
                let i = rect(p).intersection(a)
                return acc + (i.isNull ? 0 : i.width * i.height)
            }
        }
        func outside(_ p: CGPoint) -> CGFloat {
            let r = rect(p)
            return max(0, bounds.minX - r.minX) + max(0, r.maxX - bounds.maxX) + max(0, bounds.minY - r.minY) + max(0, r.maxY - bounds.maxY)
        }
        func far(_ p: CGPoint) -> CGFloat { hypot(p.x - centre.x, p.y - centre.y) }
        let free = candidates.filter { outside($0) == 0 && overlap($0) == 0 }
        if let best = free.max(by: { far($0) < far($1) }) { return best }
        // Ei vapaata paikkaa: vähiten leikkaava (sitten pöydän sisällä oleva).
        return candidates.min { (overlap($0) + outside($0) * 1000) < (overlap($1) + outside($1) * 1000) } ?? seat
    }

    /// Kaikkien pinojen paikat. `piles` = tikkipinojen tunnisteet (järjestys määrää vältettävät aiemmat pinot).
    static func placements(piles: [String], numPlayers: Int, mySeat: Int?, recorded: [String: Int], table: CGSize,
                           seatBox: CGSize, center: CGSize) -> [String: CGPoint] {
        let order = TableLayout.displayOrder(count: numPlayers, mySeat: mySeat)
        let seatPos = order.enumerated().map { TableLayout.position(slot: $0.offset, count: numPlayers, in: table, seatSize: seatBox) }
        let seatRects = seatPos.map { CGRect(x: $0.x - seatBox.width / 2, y: $0.y - seatBox.height / 2, width: seatBox.width, height: seatBox.height) }
        let centreRect = CGRect(x: (table.width - center.width) / 2, y: (table.height - center.height) / 2, width: center.width, height: center.height)
        var out: [String: CGPoint] = [:]
        var placed: [CGRect] = []
        for id in piles {
            guard let owner = ownerSeat(pileID: id, numPlayers: numPlayers, mySeat: mySeat, order: order, recorded: recorded),
                  let slot = order.firstIndex(of: owner) else { continue }
            let others = seatRects.enumerated().filter { $0.offset != slot }.map(\.element)
            let p = position(seat: seatPos[slot], seatSize: seatBox, table: table, avoid: [centreRect] + others + placed)
            out[id] = p
            placed.append(CGRect(x: p.x - size.width / 2, y: p.y - size.height / 2, width: size.width, height: size.height))
        }
        return out
    }
}

/// Joukkueen ottopino: kuka joukkueen pelaaja otti ensimmäisen tikin/oton, ja pino pysyy sen pelaajan luona (SPEC 22.10., F23).
struct TeamPileOwners: Equatable, Sendable {
    private(set) var owners: [String: Int] = [:]

    var recorded: [String: Int] { owners }

    /// Tikin/oton voittajan joukkueen pino -> voittaja, jos pinolla ei vielä ole omistajaa.
    mutating func record(events: [JSONValue], context: FlightContext) {
        for e in events {
            guard let type = e["type"]?.stringValue else { continue }
            var pile: String?
            var taker: Int?
            switch type {
            case "trickWon", "trick":
                guard let w = e["winner"]?.intValue ?? e["player"]?.intValue else { continue }
                taker = w
                pile = FlightPlanner.trickDestination(winner: w, team: e["team"]?.intValue, context: context).pileID
            case "capture", "sweepRest":
                guard let p = e["player"]?.intValue else { continue }
                taker = p
                pile = FlightPlanner.takenPile(seat: p, context: context).pileID
            default:
                continue
            }
            if let pile, let taker, owners[pile] == nil { owners[pile] = taker }
        }
    }

    /// Tyhjät pinot unohdetaan (uusi jako/peli): seuraava ensimmäinen ottaja saa pinon.
    mutating func prune(piles: [PileView]) {
        owners = owners.filter { id, _ in (piles.first { $0.id == id }?.count ?? 0) > 0 }
    }

    mutating func reset() { owners = [:] }
}

/// Pieni tikkipino: korttiselät kerroksina, tyhjänä katkoviivakehys. Lentoankkuri `pile:<id>`.
struct TrickPileStack: View {
    let pile: PileView
    var finnishIndex = false
    @Environment(\.hiddenArrivals) private var hiddenArrivals
    @Environment(\.redKingReveal) private var redKingReveal

    var body: some View {
        let w = TrickPileLayout.cardWidth
        let count = max(0, pile.count - hiddenArrivals.pendingBack(in: pile.id, among: []))
        let layers = CapturedPileLayout.layers(count: (count + 3) / 4)
        ZStack {
            Color.clear.frame(width: TrickPileLayout.size.width, height: TrickPileLayout.size.height)
            if layers == 0 {
                RoundedRectangle(cornerRadius: w * 0.1)
                    .strokeBorder(Color.white.opacity(0.3), style: StrokeStyle(lineWidth: 1, dash: [3]))
                    .frame(width: w, height: w * 1.4)
            }
            ForEach(0..<layers, id: \.self) { index in
                let at = CapturedPileLayout.scatter(seed: pile.id, index: index)
                CardBackView(width: w)
                    .rotationEffect(.degrees(at.degrees * 0.6))
                    .offset(x: at.x * 0.3, y: at.y * 0.3)
            }
            if let r = redKingReveal, r.pileID == pile.id {
                RedKingFlipCard(reveal: r, width: 40, finnishIndex: finnishIndex)
            }
        }
        .flightAnchor("pile:\(pile.id)")
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(EngineText.label(pile)))
    }
}
