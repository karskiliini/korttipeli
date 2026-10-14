import Testing
import Foundation
import KorttipeliCore
@testable import KorttipeliUI

private func move(_ type: String, cards: [String] = [], extra: [String: JSONValue] = [:], label: String = "") -> LabeledMove {
    var o: [String: JSONValue] = ["type": .string(type)]
    if !cards.isEmpty { o["cards"] = .array(cards.map { .string($0) }) }
    for (k, v) in extra { o[k] = v }
    return LabeledMove(move: .object(o), label: label.isEmpty ? type : label)
}

@Suite("Pöydän asettelu")
struct TableLayoutTests {
    @Test func rotationPutsMySeatFirst() {
        #expect(TableLayout.displayOrder(count: 4, mySeat: 2) == [2, 3, 0, 1])
        #expect(TableLayout.displayOrder(count: 3, mySeat: nil) == [0, 1, 2])
        #expect(TableLayout.displayOrder(count: 0, mySeat: 1).isEmpty)
        #expect(TableLayout.displayOrder(count: 3, mySeat: 9) == [0, 1, 2])
        #expect(TableLayout.slot(of: 0, count: 4, mySeat: 2) == 2)
    }

    @Test func mySlotIsBottomCentre() {
        let size = CGSize(width: 400, height: 300), seat = CGSize(width: 80, height: 100)
        let p0 = TableLayout.position(slot: 0, count: 5, in: size, seatSize: seat)
        #expect(abs(p0.x - 200) < 0.001 && abs(p0.y - 250) < 0.001)
        let top = TableLayout.position(slot: 1, count: 2, in: size, seatSize: seat)
        #expect(abs(top.x - 200) < 0.001 && abs(top.y - 50) < 0.001)
    }

    @Test func allSlotsInsideBoundsAndDistinct() {
        let size = CGSize(width: 400, height: 300), seat = CGSize(width: 80, height: 100)
        for n in 2...8 {
            var pts: [CGPoint] = []
            for s in 0..<n {
                let p = TableLayout.position(slot: s, count: n, in: size, seatSize: seat)
                #expect(p.x >= 40 - 0.01 && p.x <= 360 + 0.01 && p.y >= 50 - 0.01 && p.y <= 250 + 0.01)
                pts.append(p)
            }
            #expect(Set(pts.map { "\(Int($0.x.rounded()))/\(Int($0.y.rounded()))" }).count == n)
        }
        // seuraava slotti on vasemmalla (myötäpäivään)
        #expect(TableLayout.position(slot: 1, count: 4, in: size, seatSize: seat).x < 200)
    }

    @Test func fanAndHandStep() {
        let a = TableLayout.fanAngles(count: 5)
        #expect(a.count == 5 && abs(a[2]) < 1e-9 && abs(a[0] + a[4]) < 1e-9)
        #expect(TableLayout.fanAngles(count: 1) == [0] && TableLayout.fanAngles(count: 0).isEmpty)
        #expect((TableLayout.fanAngles(count: 40).last ?? 0) <= 15.0001)
        let few = TableLayout.handStep(count: 5, cardWidth: 60, available: 400)
        #expect(few.step == 60 * 0.62 && !few.scrolls)
        let tight = TableLayout.handStep(count: 14, cardWidth: 60, available: 400)
        #expect(!tight.scrolls && tight.step < 60 * 0.62 && tight.step >= 18)
        #expect(TableLayout.handStep(count: 60, cardWidth: 60, available: 400).scrolls)
    }

    @Test func uniqueIDsForDuplicates() {
        let c = Card("7H")!
        #expect(TableLayout.uniqueIDs([c, Card("8S")!, c]) == ["7H#0", "8S#0", "7H#1"])
    }

    @Test func seatDisplayFromViewAndTable() {
        let table = TableSummary(id: "t", gameType: "paskahousu", gameName: "Paskahousu",
                                 seats: [SeatInfo(index: 0, user: UserSummary(id: "a", displayName: "Aino", avatarId: "mozart"), connected: true),
                                         SeatInfo(index: 1, isBot: true),
                                         SeatInfo(index: 2, user: UserSummary(id: "b", displayName: "Bo", avatarId: "x"), connected: false, autopilot: true)],
                                 status: .playing, createdAt: "2026-10-14T00:00:00Z")
        let base = BaseView(game: "paskahousu", viewer: .seat(0), numPlayers: 3, activePlayers: [2],
                            players: [PlayerView(handCount: 3, hand: ["7H", "8S", "AC"]),
                                      PlayerView(handCount: 4, score: 12, info: ["mökit": 2, "kaatui": true, "ei": false]),
                                      PlayerView(handCount: 0)])
        let s = SeatDisplay.make(table: table, base: base, activeSeats: [2], mySeat: 0)
        #expect(s.count == 3)
        #expect(s[0].isMe && s[0].name == "Aino" && s[0].handCount == 3)
        #expect(s[1].isBot && s[1].name == "Botti" && s[1].scoreText == "12" && s[1].infoLines == ["kaatui", "mökit: 2"])
        #expect(s[2].isActive && s[2].autopilot && !s[2].connected)
    }

    @Test func turnTimer() {
        let now = Date(timeIntervalSince1970: 1_000_000)
        let iso = ISO8601DateFormatter().string(from: now.addingTimeInterval(30))
        #expect(TurnTimer.remaining(deadline: iso, now: now) == 30)
        #expect(TurnTimer.remaining(deadline: iso, now: now.addingTimeInterval(99)) == 0)
        #expect(TurnTimer.remaining(deadline: nil, now: now) == nil)
        #expect(TurnTimer.parse("2026-10-14T06:00:00.250Z") != nil)
        #expect(TurnTimer.progress(remaining: 15, total: 60) == 0.25)
        #expect(TurnTimer.progress(remaining: 15, total: 0) == 1)
        #expect(TurnTimer.text(75) == "1:15" && TurnTimer.text(9.2) == "10 s")
    }

    @Test func eventLines() {
        let play: JSONValue = .object(["type": "play", "player": 1, "cards": .array(["7H", "7S"])])
        #expect(EventLog.line(play, name: { "P\($0)" }) == "P1 pelasi ♥7 ♠7")
        let cap: JSONValue = .object(["type": "capture", "player": 0, "card": "TD", "take": .array(["5C", "5H"])])
        #expect(EventLog.line(cap, name: { "P\($0)" }) == "P0 otti ♦10 (♣5 ♥5)")
        let draw: JSONValue = .object(["type": "draw", "player": 2, "count": 3])
        #expect(EventLog.line(draw, name: { "P\($0)" }) == "P2 nosti ×3")
        let events = (0..<8).map { JSONValue.object(["type": "pass", "player": .int($0)]) }
        #expect(EventLog.lines(events, limit: 5, name: { "P\($0)" }).count == 5)
        #expect(EventLog.line(.object([:]), name: { _ in "" }) == nil)
    }
}

@Suite("Siirtovalinta")
struct MoveSelectionTests {
    let moves = [
        move("play", cards: ["7H"], label: "Pelaa ♥7"),
        move("play", cards: ["7H", "7S"], label: "Pelaa ♥7 ♠7"),
        move("seven", cards: ["7H"], extra: ["suit": "S"], label: "Seiska, maa pata"),
        move("seven", cards: ["7H"], extra: ["suit": "C"], label: "Seiska, maa risti"),
        move("play", cards: ["KD"], label: "Pelaa ♦K"),
        move("pickUp", label: "Ota pino"),
        move("tryDeck", label: "Kokeile pakkaa"),
    ]
    let h = { (s: String) in Card(s)! }

    @Test func noSelectionShowsCardlessMoves() {
        #expect(MoveSelection.matching(moves, selected: []).map(\.label) == ["Ota pino", "Kokeile pakkaa"])
    }

    @Test func selectionMatchesRegardlessOfOrder() {
        let m = MoveSelection.matching(moves, selected: [h("7S"), h("7H")])
        #expect(m.map(\.label) == ["Pelaa ♥7 ♠7"])
        #expect(MoveSelection.matching(moves, selected: [h("7H")]).count == 3)   // play + 2 × seven
        #expect(MoveSelection.matching(moves, selected: [h("2C")]).isEmpty)
    }

    @Test func dimming() {
        #expect(!MoveSelection.isDimmed(h("7H"), moves: moves, myTurn: true))
        #expect(MoveSelection.isDimmed(h("2C"), moves: moves, myTurn: true))
        #expect(!MoveSelection.isDimmed(h("2C"), moves: moves, myTurn: false))
        #expect(!MoveSelection.isDimmed(h("2C"), moves: [], myTurn: true))
        #expect(MoveSelection.playableCards(moves) == [h("7H"), h("7S"), h("KD")])
        #expect(MoveSelection.hasCardMoves(moves) && !MoveSelection.hasCardMoves([moves[5]]))
    }

    @Test func quickMoveOnlyWhenUnique() {
        #expect(MoveSelection.quickMove(for: h("KD"), in: moves)?.label == "Pelaa ♦K")
        #expect(MoveSelection.quickMove(for: h("7H"), in: moves) == nil)   // kolme yhden kortin siirtoa
        #expect(MoveSelection.quickMove(for: h("7S"), in: moves) == nil)   // vain parina
    }

    @Test func kasinoCaptureCarriesTakeSeparately() {
        let kasino = [move("capture", cards: ["TD"], extra: ["take": .array(["5C", "5H"])], label: "Ota 5+5"),
                      move("trail", cards: ["TD"], label: "Jätä pöytään")]
        #expect(MoveSelection.cards(of: kasino[0]) == [h("TD")])
        #expect(MoveSelection.quickMove(for: h("TD"), in: kasino) == nil)
        #expect(MoveSelection.matching(kasino, selected: [h("TD")]).count == 2)
    }

    @Test func cardIndexText() {
        #expect(CardIndex.rankText(h("AS"), finnish: true) == "1" && CardIndex.rankText(h("AS"), finnish: false) == "A")
        #expect(CardIndex.rankText(h("KS"), finnish: true) == "13" && CardIndex.rankText(h("QH"), finnish: true) == "12")
        #expect(CardIndex.rankText(h("TC"), finnish: false) == "10")
        #expect(CardIndex.faceLetter(h("JD")) == "J" && CardIndex.faceLetter(h("9D")) == nil)
        #expect(h("QH").finnishName == "hertta-rouva")
    }
}
