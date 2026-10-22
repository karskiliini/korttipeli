import Testing
import Foundation
import KorttipeliCore
@testable import KorttipeliUI

private func ev(_ pairs: KeyValuePairs<String, JSONValue>) -> JSONValue {
    var o: [String: JSONValue] = [:]
    for (k, v) in pairs { o[k] = v }
    return .object(o)
}
private func arr(_ xs: [JSONValue]) -> JSONValue { .array(xs) }

@Suite("Casino: mökin merkkikortit")
struct MokkiMarksTests {
    @Test func madeMokkiTurnsTheCapturingCardFaceUpInTheOwnersPile() {
        var m = MokkiMarks()
        m.apply(events: [ev(["type": "capture", "player": 1, "cards": arr([.string("9H")]), "take": arr([.string("4C"), .string("5D")])]),
                         ev(["type": "mokki", "player": 1, "mokit": arr([.int(0), .int(1)]), "made": true, "cancelled": arr([])])], partnership: false)
        #expect(m.marks(unit: 1) == [Card("9H")!] && m.marks(unit: 0).isEmpty)
        #expect(m.mokit == [0, 1])
    }

    @Test func opponentsMokkiIsCancelledAndNoNewOneIsMade() {
        var m = MokkiMarks()
        m.apply(events: [ev(["type": "capture", "player": 0, "cards": arr([.string("7S")])]),
                         ev(["type": "mokki", "player": 0, "mokit": arr([.int(1), .int(0)]), "made": true, "cancelled": arr([])])], partnership: false)
        m.apply(events: [ev(["type": "capture", "player": 1, "cards": arr([.string("3D")])]),
                         ev(["type": "mokki", "player": 1, "mokit": arr([.int(0), .int(0)]), "made": false, "cancelled": arr([.int(0)])])], partnership: false)
        #expect(m.marks(unit: 0).isEmpty && m.marks(unit: 1).isEmpty)
        #expect(m.mokit == [0, 0])
    }

    @Test func partnershipUsesTeamUnitsAndNewDealClears() {
        var m = MokkiMarks()
        m.apply(events: [ev(["type": "capture", "player": 3, "cards": arr([.string("AS")])]),
                         ev(["type": "mokki", "player": 3, "mokit": arr([.int(0), .int(1)]), "made": true, "cancelled": arr([])])], partnership: true)
        #expect(m.marks(unit: 1).count == 1)
        m.apply(events: [ev(["type": "newDeal"])], partnership: true)
        #expect(m.marks(unit: 1).isEmpty && m.mokit.isEmpty)
    }

    @Test func bannerOnlyWhenMokkiWasMade() {
        #expect(MokkiMarks.hasMade([ev(["type": "mokki", "player": 0, "made": true])]))
        #expect(!MokkiMarks.hasMade([ev(["type": "mokki", "player": 0, "made": false, "cancelled": arr([.int(1)])])]))
        #expect(!MokkiMarks.hasMade([ev(["type": "capture", "player": 0])]))
    }
}

@Suite("Casino: tuplanapautus tekee oletusoton")
struct DoubleTapDefaultTests {
    private func capture(_ hand: String, _ take: [String]) -> LabeledMove {
        LabeledMove(move: ev(["type": "capture", "cards": arr([.string(hand)]), "take": arr(take.map { .string($0) })]), label: "Ota")
    }
    private func trail(_ c: String) -> LabeledMove { LabeledMove(move: ev(["type": "trail", "cards": arr([.string(c)])]), label: "Pöytään") }

    @Test func casinoPrefersTheCaptureWithMorePoints() {
        // Pata-2 antaa pisteen: Casino ottaa sen, Laisto välttää.
        let table = ["2S", "2H", "2C", "5D", "9D"].compactMap(Card.init)
        let moves = [capture("9H", ["2H", "2C", "5D", "9D"]), capture("9H", ["2S", "2H", "5D", "9D"]), trail("9H")]
        func pick(_ game: String) -> LabeledMove? {
            CasinoDefaultContext.move(game: game, card: Card("9H")!, moves: moves, hand: ["9H", "KC", "QC", "JC"].compactMap(Card.init), table: table,
                                      config: ["mokkiMode": .string("normal"), "faceCardsNumeric": .bool(false)], mokit: [0, 0], mySeat: 0,
                                      numPlayers: 2, deckCount: 20, unitScores: nil)
        }
        #expect(pick("kasino") == moves[1])
        #expect(pick("laistokasino") == moves[0])
    }

    @Test func fallsBackToTrailWhenNothingCanBeCaptured() {
        let moves = [trail("KC")]
        let m = CasinoDefaultContext.move(game: "kasino", card: Card("KC")!, moves: moves, hand: [Card("KC")!], table: [Card("3D")!],
                                          config: [:], mokit: [], mySeat: 0, numPlayers: 2, deckCount: 10, unitScores: nil)
        #expect(m == moves[0])
        #expect(CasinoDefaultContext.move(game: "kasino", card: Card("KC")!, moves: [], hand: [], table: [], config: [:], mokit: [],
                                          mySeat: 0, numPlayers: 2, deckCount: 0, unitScores: nil) == nil)
    }

    @Test func partnershipUnitsAreTeams() throws {
        let v = try JSONDecoder().decode(BaseView.self, from: Data(#"{"game":"kasino","numPlayers":4,"unitScores":[3,5],"piles":[]}"#.utf8))
        #expect(v.unitScores == [3, 5])
        let (input, _) = try #require(CasinoDefaultContext.input(game: "kasino", card: Card("9H")!, moves: [trail("9H")], hand: [], table: [],
                                                                  config: ["partnership": .bool(true)], mokit: [1, 0], mySeat: 2, numPlayers: 4,
                                                                  deckCount: 8, unitScores: [3, 5]))
        #expect(input.unit == 0 && input.nextUnit == 1 && input.mokit == [1, 0])
    }
}

@Suite("Paskahousu: nostokortti vasta kaadon jälkeen")
struct DrawAfterBurnTests {
    let c = FlightContext(game: "paskahousu", mySeat: 0, numPlayers: 3, pileIDs: ["deck", "pile", "removed"])

    @Test func drawStartsOnlyAfterBurnHasFinishedAndCardLeavesDeckFaceDown() {
        let events = [ev(["type": "play", "player": 0, "cards": arr([.string("TH")])]),
                      ev(["type": "burn", "player": 0, "count": .int(3)]),
                      ev(["type": "draw", "player": 0, "count": .int(1)]),
                      ev(["type": "drawn", "player": 0, "cards": arr([.string("4S")]), "visibleTo": arr([.int(0)])])]
        let fs = FlightPlanner.flights(for: events, context: c, reduceMotion: false)
        let burn = fs.filter { $0.to == .pile("removed") }
        let draw = fs.filter { $0.to == .seat(0) }
        #expect(!burn.isEmpty && draw.count == 1)
        let burnEnd = burn.map { $0.delay + $0.duration + $0.linger }.max() ?? 0
        #expect(draw[0].delay >= burnEnd + FlightPlanner.eventGap - 0.0001)
        #expect(draw[0].delay >= BurnLogic.holdTime)
        // Oma nostokortti kääntyy lennon aikana; vastustajan nosto on selkäpuoli ilman käännettä.
        #expect(draw[0].flip && draw[0].card == Card("4S"))
        var other = c; other.mySeat = 1
        let seen = FlightPlanner.flights(for: [events[0], events[1], events[2]], context: other, reduceMotion: false)
        let theirs = seen.first { $0.to == .seat(0) }
        #expect(theirs != nil && theirs!.card == nil && !theirs!.flip)
    }
}

@Suite("Nosto napauttamalla pakkaa ja pakkosiirron laskuri")
struct DeckTapAndCountdownTests {
    @Test func drawMoveIsTheDeckTapAndIsRemovedFromTheMoveBar() {
        let draw = LabeledMove(move: ev(["type": "draw"]), label: "Ota kortti")
        let play = LabeledMove(move: ev(["type": "play", "cards": arr([.string("9H")])]), label: "Lyö 9H")
        #expect(MoveSelection.drawMove(in: [play, draw]) == draw)
        #expect(MoveSelection.drawMove(in: [play]) == nil)
        #expect(MoveSelection.withoutDraw([play, draw]) == [play])
    }

    @Test func turnInfoDecodesAutoMoveAtOptionally() throws {
        let with = try JSONDecoder().decode(TurnInfo.self, from: Data(#"{"activeSeats":[0],"deadline":null,"autoMoveAt":"2026-10-22T12:00:01.500Z"}"#.utf8))
        let without = try JSONDecoder().decode(TurnInfo.self, from: Data(#"{"activeSeats":[0],"deadline":null}"#.utf8))
        let nul = try JSONDecoder().decode(TurnInfo.self, from: Data(#"{"activeSeats":[0],"deadline":null,"autoMoveAt":null}"#.utf8))
        #expect(with.autoMoveAt == "2026-10-22T12:00:01.500Z" && without.autoMoveAt == nil && nul.autoMoveAt == nil)
    }

    @Test func countdownIsAnchoredToArrivalAndDisappearsWithoutTheField() throws {
        let arrival = Date(timeIntervalSince1970: 1_000_000)
        let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let at = f.string(from: arrival.addingTimeInterval(1.5))
        let w = try #require(AutoMoveCountdown.window(autoMoveAt: at, arrival: arrival))
        #expect(w.start == arrival && abs(w.end.timeIntervalSince(arrival) - 1.5) < 0.01)
        #expect(AutoMoveCountdown.progress(window: w, now: arrival) == 0)
        #expect(abs(AutoMoveCountdown.progress(window: w, now: arrival.addingTimeInterval(0.75)) - 0.5) < 0.01)
        #expect(AutoMoveCountdown.progress(window: w, now: arrival.addingTimeInterval(5)) == 1)
        #expect(AutoMoveCountdown.window(autoMoveAt: nil, arrival: arrival) == nil)
        #expect(AutoMoveCountdown.window(autoMoveAt: at, arrival: nil) == nil)
        // Kellojen ero ei vie laskuria äärettömiin: kesto rajataan.
        let far = ISO8601DateFormatter().string(from: arrival.addingTimeInterval(3600))
        #expect(AutoMoveCountdown.window(autoMoveAt: far, arrival: arrival)!.end.timeIntervalSince(arrival) <= 10)
    }
}

@Suite("Säännöt-nappi: pöydän asetukset oppaassa")
struct TableSettingsSummaryTests {
    @Test func includesRuleSettingsAndPileInspectState() {
        let schema = ConfigSchema(properties: ["faceCardsNumeric": ConfigProperty(type: .boolean, title: "Kuvat summissa", default: .bool(true))], order: ["faceCardsNumeric"])
        let game = GameInfo(id: "kasino", name: "Kasino", minPlayers: 2, maxPlayers: 4, configSchema: schema, pileInspectDefault: false)
        let on = TableSummary(id: "t", gameType: "kasino", gameName: "Kasino", variantConfig: ["faceCardsNumeric": .bool(false)], seats: [], pileInspect: true)
        let lines = TableSettingsSummary.lines(game: game, table: on, loc: .finnish)
        #expect(lines.contains { $0.contains("Kuvat summissa") && $0.contains("ei") })
        #expect(lines.last == "Lyöntipakan tutkiminen viuhkana: kyllä")
        let off = TableSummary(id: "t", gameType: "kasino", gameName: "Kasino", seats: [])
        #expect(TableSettingsSummary.lines(game: game, table: off, loc: .finnish).last == "Lyöntipakan tutkiminen viuhkana: ei")
        #expect(TableSettingsSummary.lines(game: nil, table: on, loc: .english).last == "Inspect the played pile as a fan: yes")
    }
}
