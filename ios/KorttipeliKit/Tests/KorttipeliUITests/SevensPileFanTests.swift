import Testing
import Foundation
import CoreGraphics
import KorttipeliCore
@testable import KorttipeliUI

private func decode<T: Decodable>(_ t: T.Type, _ json: String) throws -> T { try JSONDecoder().decode(T.self, from: Data(json.utf8)) }
private func cs(_ codes: String...) -> [Card] { codes.map { Card($0)! } }

// MARK: Lyöntipakan viuhka

@Suite("Lyöntipakan viuhka: asetus ja decode")
struct PileInspectSettingTests {
    @Test func tableSummaryDecodesWithAndWithoutField() throws {
        let on = try decode(TableSummary.self, #"{"id":"t","gameType":"ristikontra","pileInspect":true}"#)
        let off = try decode(TableSummary.self, #"{"id":"t","gameType":"ristikontra","pileInspect":false}"#)
        let old = try decode(TableSummary.self, #"{"id":"t","gameType":"ristikontra"}"#)
        #expect(on.pileInspect == true && off.pileInspect == false && old.pileInspect == nil)
    }

    @Test func gameInfoDecodesDefault() throws {
        let g = try decode(GameInfo.self, #"{"id":"ristikontra","name":"Ristikontra","pileInspectDefault":true}"#)
        let old = try decode(GameInfo.self, #"{"id":"kasino","name":"Kasino"}"#)
        #expect(g.pileInspectDefault == true && old.pileInspectDefault == nil)
    }

    @Test func tableValueWinsThenGameDefaultThenOff() {
        let on = TableSummary(id: "a", gameType: "x", gameName: "X", seats: [], pileInspect: true)
        let off = TableSummary(id: "b", gameType: "x", gameName: "X", seats: [], pileInspect: false)
        let unset = TableSummary(id: "c", gameType: "x", gameName: "X", seats: [])
        let gOn = GameInfo(id: "x", name: "X", minPlayers: 2, maxPlayers: 4, configSchema: ConfigSchema(properties: [:]), pileInspectDefault: true)
        #expect(PileInspect.enabled(table: on, game: nil))
        #expect(!PileInspect.enabled(table: off, game: gOn))
        #expect(PileInspect.enabled(table: unset, game: gOn))
        #expect(!PileInspect.enabled(table: unset, game: nil))
    }

    @Test func createRequestEncodesPileInspectOnlyWhenSet() throws {
        let req = CreateTableRequest(gameType: "ristikontra", variantConfig: [:], seats: 4, pileInspect: false)
        let data = try JSONEncoder().encode(ClientMessage.tableCreate(reqId: "1", req))
        let obj = try JSONSerialization.jsonObject(with: data) as! [String: Any]
        #expect(obj["pileInspect"] as? Bool == false)
        let back = try JSONDecoder().decode(ClientMessage.self, from: data)
        if case .tableCreate(_, let r) = back { #expect(r.pileInspect == false) } else { Issue.record("väärä viesti") }
        let none = try JSONEncoder().encode(ClientMessage.tableCreate(reqId: "1", CreateTableRequest(gameType: "x", variantConfig: [:], seats: 2)))
        #expect((try JSONSerialization.jsonObject(with: none) as! [String: Any])["pileInspect"] == nil)
    }
}

@Suite("Lyöntipakan viuhka: asettelu")
struct PileFanLayoutTests {
    @Test func offSettingMeansNothingIsInspectable() {
        #expect(!PileFanLayout.isInspectable(pileID: "pile", cardCount: 5, enabled: false))
        #expect(PileFanLayout.isInspectable(pileID: "pile", cardCount: 5, enabled: true))
        #expect(PileFanLayout.isInspectable(pileID: "trick", cardCount: 2, enabled: true))
        #expect(!PileFanLayout.isInspectable(pileID: "pile", cardCount: 0, enabled: true))
        #expect(!PileFanLayout.isInspectable(pileID: "table", cardCount: 5, enabled: true))
        #expect(!PileFanLayout.isInspectable(pileID: "row-C", cardCount: 5, enabled: true))
    }

    @Test func singleRowKeepsPlayOrderLeftToRight() {
        let r = PileFanLayout.layout(count: 5, cardWidth: 40, available: CGSize(width: 360, height: 200))
        #expect(r.rows == 1 && r.columns == 5)
        #expect(zip(r.centers, r.centers.dropFirst()).allSatisfy { $0.x < $1.x })
        #expect(r.size.width <= 360)
    }

    @Test func manyCardsWrapAndStayInsideArea() {
        let area = CGSize(width: 330, height: 220)
        let r = PileFanLayout.layout(count: 40, cardWidth: 44, available: area)
        #expect(r.rows > 1 && r.centers.count == 40)
        #expect(r.size.width <= area.width + 0.5 && r.size.height <= area.height + 0.5)
        // Lyöntijärjestys: rivi riviltä alaspäin.
        #expect(r.centers[r.columns].y > r.centers[0].y)
        #expect(r.centers.allSatisfy { $0.x >= 22 - 0.5 && $0.x <= r.size.width - 22 + 0.5 })
    }

    @Test func emptyPile() {
        #expect(PileFanLayout.layout(count: 0, cardWidth: 40, available: CGSize(width: 300, height: 100)).centers.isEmpty)
    }
}

// MARK: Risti-seiskan pöytä

@Suite("Risti-seiska: pöydän asettelu")
struct SevensBoardTests {
    private func piles(_ rows: [String: [String]]) -> [PileView] {
        rows.map { PileView(id: "row-\($0.key)", label: $0.key, cards: $0.value, count: $0.value.count) }
    }

    @Test func splitsAboveAndBelowSevenWithPlayOrder() {
        let cols = SevensBoard.columns(piles: piles(["H": ["5H", "7H", "8H", "6H", "9H"], "C": ["7C"]]), aceEnd: "low", rows: nil)
        let h = cols.first { $0.suit == .hearts }!
        #expect(h.seven == Card("7H"))
        #expect(h.high == cs("8H", "9H"))
        #expect(h.low == cs("6H", "5H"))
        #expect(cols.first { $0.suit == .clubs }!.high.isEmpty)
        #expect(cols.map(\.suit) == SevensBoard.suitOrder)
    }

    @Test func aceGoesToChosenEnd() {
        let row = ["7S", "6S", "5S", "4S", "3S", "2S", "AS", "8S"]
        let lowAce = SevensBoard.columns(piles: piles(["S": row]), aceEnd: "low", rows: nil).first { $0.suit == .spades }!
        #expect(lowAce.low.last == Card("AS") && lowAce.high == cs("8S"))
        let highAce = SevensBoard.columns(piles: piles(["S": row]), aceEnd: "high", rows: nil).first { $0.suit == .spades }!
        #expect(highAce.high.last == Card("AS") && highAce.low.last == Card("2S"))
    }

    @Test func engineRowsTakePrecedenceIncludingClosedSides() throws {
        let rows = try decode(JSONValue.self, #"{"H":{"open":true,"seven":"7H","lowCards":["6H","5H","4H","3H","2H","AH"],"highCards":["8H"],"lowClosed":true,"highClosed":false}}"#)
        let h = SevensBoard.columns(piles: [], aceEnd: "low", rows: rows).first { $0.suit == .hearts }!
        #expect(h.lowClosed && !h.highClosed && h.low.count == 6 && h.high == cs("8H"))
    }

    @Test func baseViewDecodesAceEndAndRows() throws {
        let v = try decode(BaseView.self, #"{"game":"ristiseiska","numPlayers":3,"aceEnd":"high","rows":{"C":{"open":false}},"piles":[]}"#)
        #expect(v.aceEnd == "high" && v.rows?["C"] != nil)
        let old = try decode(BaseView.self, #"{"game":"x","numPlayers":2,"piles":[]}"#)
        #expect(old.aceEnd == nil && old.rows == nil)
    }

    @Test func allFourColumnsFitIn390PointWidth() {
        // Pöydän keskialue puhelimella on korkeintaan koko leveys miinus huopa; testataan myös kapeampaa aluetta.
        for width in [374.0, 260.0, 214.0] {
            let m = SevensBoard.metrics(available: CGSize(width: width, height: 230), preferredCardWidth: 80)
            #expect(m.width <= width + 0.001)
            #expect(m.height <= 230.001)
            #expect(m.cardWidth >= 20)
        }
    }

    @Test func playsLandInTheRightPartOfTheColumn() {
        let c = FlightContext(game: "ristiseiska", mySeat: 0, numPlayers: 3, pileIDs: ["row-C", "row-D", "row-H", "row-S"])
        func dest(_ code: String, aceHigh: Bool = false) -> FlightEndpoint {
            var cc = c; cc.aceHigh = aceHigh
            return FlightPlanner.playDestination(card: Card(code)!, context: cc)
        }
        #expect(dest("7H") == .pile("row-H"))
        #expect(dest("8H") == .pile("row-H-hi"))
        #expect(dest("KH") == .pile("row-H-hi"))
        #expect(dest("6H") == .pile("row-H-lo"))
        #expect(dest("AH") == .pile("row-H-lo"))
        #expect(dest("AH", aceHigh: true) == .pile("row-H-hi"))
        let ev: JSONValue = .object(["type": .string("play"), "player": .int(0), "card": .string("9D")])
        let fs = FlightPlanner.flights(for: [ev], context: c, reduceMotion: false)
        #expect(fs.last?.to == .card(Card("9D")!, .pile("row-D-hi")))
    }
}

// MARK: Käden järjestys ja maaryhmän veto

@Suite("Risti-seiska: käden järjestys")
struct HandOrderTests {
    @Test func groupsBySuitThenByRank() {
        let hand = cs("KH", "2C", "9S", "3H", "AC", "7S", "TD", "QC")
        let out = HandGroups.sorted(hand, suitOrder: HandGroups.defaultSuitOrder, aceHigh: false)
        #expect(out == cs("AC", "2C", "QC", "TD", "7S", "9S", "3H", "KH"))
        #expect(HandGroups.groups(out).map(\.count) == [3, 1, 2, 2])
    }

    @Test func aceSortsByChosenEnd() {
        let hand = cs("KC", "AC", "5C")
        #expect(HandGroups.sorted(hand, suitOrder: [.clubs], aceHigh: false) == cs("AC", "5C", "KC"))
        #expect(HandGroups.sorted(hand, suitOrder: [.clubs], aceHigh: true) == cs("5C", "KC", "AC"))
    }

    @Test func customSuitOrderIsKeptAndKeepsRankOrderInside() {
        let hand = cs("3C", "9H", "2C", "4H")
        let out = HandGroups.sorted(hand, suitOrder: [.hearts, .clubs], aceHigh: false)
        #expect(out == cs("4H", "9H", "2C", "3C"))
    }

    @Test func reorderingFollowsDragPositionLive() {
        // ♣×3 ♦×2 ♠×2: kortin leveys 60, väli 30.
        let order: [Suit] = [.clubs, .diamonds, .spades, .hearts]
        let counts: [Suit: Int] = [.clubs: 3, .diamonds: 2, .spades: 2]
        func go(_ moving: Suit, _ left: CGFloat) -> [Suit] {
            HandGroups.reordered(order: order, counts: counts, moving: moving, left: left, step: 30, cardWidth: 60)
        }
        #expect(go(.clubs, 0) == order)
        #expect(go(.clubs, 3).prefix(3) == [.clubs, .diamonds, .spades])          // pieni veto ei vielä vaihda
        #expect(Array(go(.clubs, 90).prefix(2)) == [.diamonds, .clubs])             // ohittaa ♦:n
        #expect(Array(go(.clubs, 200).prefix(3)) == [.diamonds, .spades, .clubs])   // viimeiseksi
        #expect(Array(go(.spades, 0).prefix(3)) == [.spades, .clubs, .diamonds])    // ensimmäiseksi
        #expect(go(.hearts, 10) == order)                                           // tyhjää maata ei siirretä
    }

    @Test func dragStaysInsideHandAndGrabZoneIsTheBottom() {
        #expect(HandGroups.dragLeft(startLeft: 50, dx: -500, groupWidth: 100, total: 300) == 0)
        #expect(HandGroups.dragLeft(startLeft: 50, dx: 500, groupWidth: 100, total: 300) == 200)
        #expect(HandGroups.dragLeft(startLeft: 50, dx: 20, groupWidth: 100, total: 300) == 70)
        #expect(HandGroups.isGrabZone(y: 110, height: 122))
        #expect(!HandGroups.isGrabZone(y: 40, height: 122))
    }

    @Test func rankChangesNeverMixSuitsWhenOrderIsPartial() {
        #expect(HandGroups.normalized([.spades]).count == 4)
        #expect(HandGroups.normalized([.spades]).first == .spades)
    }
}

// MARK: Risti-seiskan uudet säännöt: ässän valinta, sulkeutuminen, otto/anto

@Suite("Risti-seiska: ässä, sulkeutuminen, otto ja anto")
struct SevensRulesUITests {
    private func ev(_ pairs: KeyValuePairs<String, JSONValue>) -> JSONValue {
        var o: [String: JSONValue] = [:]
        for (k, v) in pairs { o[k] = v }
        return .object(o)
    }
    private let c = FlightContext(game: "ristiseiska", mySeat: 0, numPlayers: 3, pileIDs: ["row-C", "row-D", "row-H", "row-S"])

    @Test func viewDecodesAceFields() throws {
        let v = try decode(BaseView.self, #"{"game":"ristiseiska","numPlayers":3,"aceValue":14,"aceChoicePending":false,"pendingFor":2,"piles":[]}"#)
        #expect(v.aceValue == 14 && v.aceChoicePending == false && v.pendingFor == 2)
        let none = try decode(BaseView.self, #"{"game":"ristiseiska","numPlayers":3,"aceValue":null,"aceChoicePending":true,"piles":[]}"#)
        #expect(none.aceValue == nil && none.aceChoicePending == true)
    }

    @Test func aceMarkerAndNotice() {
        #expect(SevensBoard.aceLabel(aceValue: 1, choicePending: false, loc: .finnish) == "Ässä: A = 1")
        #expect(SevensBoard.aceLabel(aceValue: 14, choicePending: false, loc: .english) == "Ace: A = 14")
        #expect(SevensBoard.aceLabel(aceValue: nil, choicePending: true, loc: .finnish) == "Ässän arvo valitaan")
        #expect(SevensBoard.aceLabel(aceValue: nil, choicePending: false) == nil)
        let events = [ev(["type": "aceEnd", "player": 1, "end": "high", "value": 14]), ev(["type": "play", "player": 1, "card": "KH"])]
        #expect(SevensLogic.aceNoticeText(events, name: { "P\($0 + 1)" }, loc: .finnish) == "P2 valitsi ässän arvoksi 14")
        #expect(SevensLogic.aceNoticeText([events[1]], name: { "P\($0)" }) == nil)
    }

    @Test func aceChoiceMovesAreDistinguishableAndNotQuickPlayed() {
        let lo = LabeledMove(move: ev(["type": "play", "cards": .array([.string("2H")]), "ace": "low"]), label: "A = 1")
        let hi = LabeledMove(move: ev(["type": "play", "cards": .array([.string("2H")]), "ace": "high"]), label: "A = 14")
        #expect(MoveSelection.quickMove(for: Card("2H")!, in: [lo, hi]) == nil)
        #expect(MoveSelection.matching([lo, hi], selected: [Card("2H")!], selectedTable: []).count == 2)
    }

    @Test func closeFlipsTheSideCardsFaceDownAfterTheLandingCard() {
        let events = [ev(["type": "play", "player": 1, "card": "AH"]),
                      ev(["type": "close", "player": 1, "suit": "H", "side": "low", "cards": .array(["6H", "5H", "AH"].map { .string($0) })])]
        let fs = FlightPlanner.flights(for: events, context: c, reduceMotion: false)
        let closing = fs.filter { $0.flipToBack }
        #expect(closing.count == 3)
        #expect(closing.allSatisfy { $0.to == .pile("row-H-lo") && $0.card != nil })
        let landing = fs.filter { !$0.flipToBack }
        let landed = landing.map { $0.delay + $0.duration + $0.linger }.max() ?? 0
        #expect(closing.allSatisfy { $0.delay >= landed + FlightPlanner.closeDelay - 0.0001 })
        // Yläpuoli menee yläpinoon.
        let hi = FlightPlanner.flights(for: [ev(["type": "close", "player": 1, "suit": "S", "side": "high", "cards": .array([.string("KS")])])],
                                       context: c, reduceMotion: false)
        #expect(hi.first?.to == .pile("row-S-hi"))
        #expect(FlightPlanner.flights(for: events, context: c, reduceMotion: true).allSatisfy { !$0.flipToBack })
    }

    @Test func giveFliesFromGiverToReceiverShowingCardOnlyToThem() {
        // Antopeli: julkinen give (ei korttia) ja yksityinen giveCard (visibleTo) – vain jälkimmäinen animoidaan, kun se on näkyvissä.
        let events = [ev(["type": "give", "player": 0, "to": 1]),
                      ev(["type": "giveCard", "player": 0, "to": 1, "card": "9H", "visibleTo": .array([.int(0), .int(1)])])]
        let mine = FlightPlanner.flights(for: events, context: c, reduceMotion: false)
        #expect(mine.count == 1 && mine[0].to == .seat(1) && mine[0].card == Card("9H"))
        #expect(mine[0].from == .card(Card("9H")!, .seat(0)))   // tarkka käsikortti
        // Sivullinen näkee vain julkisen give-tapahtuman: selkäpuoli antajalta saajalle.
        var other = c; other.mySeat = 2
        let seen = FlightPlanner.flights(for: [events[0]], context: other, reduceMotion: false)
        #expect(seen.count == 1 && seen[0].card == nil && seen[0].from == .seat(0) && seen[0].to == .seat(1))
    }

    @Test func takeFliesFromPreviousPlayerToTaker() {
        let events = [ev(["type": "take", "player": 1, "from": 0]),
                      ev(["type": "takeCard", "player": 1, "from": 0, "card": "4D", "visibleTo": .array([.int(1), .int(0)])])]
        let fs = FlightPlanner.flights(for: events, context: c, reduceMotion: false)
        #expect(fs.count == 1 && fs[0].from == .seat(0) && fs[0].to == .seat(1) && fs[0].card == Card("4D"))
        var other = c; other.mySeat = 2
        let seen = FlightPlanner.flights(for: [events[0]], context: other, reduceMotion: false)
        #expect(seen.count == 1 && seen[0].card == nil)
    }
}
