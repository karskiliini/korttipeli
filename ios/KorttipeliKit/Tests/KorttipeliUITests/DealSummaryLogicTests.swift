import Testing
import Foundation
import KorttipeliCore
@testable import KorttipeliUI

private func unit(_ u: Int, cum: Int, keys: [String] = ["cards", "spades"]) -> UnitSummary {
    UnitSummary(unit: u, seats: [u], pile: ["AS"], pointCards: ["AS"],
                breakdown: keys.map { BreakdownItem(key: $0, count: 1, points: 1) }, total: keys.count, cumulative: cum)
}
private func scoreEvent(_ no: Int) -> JSONValue {
    let s = DealSummary(dealNo: no, units: [unit(0, cum: 3), unit(1, cum: 5)])
    let data = try! JSONEncoder().encode(s)
    let summary = try! JSONDecoder().decode(JSONValue.self, from: data)
    return .object(["type": .string("dealScore"), "summary": summary])
}
private func move(_ seat: Int) -> JSONValue { .object(["type": .string("trail"), "player": .int(seat)]) }
private let newDeal: JSONValue = .object(["type": .string("newDeal")])

@Suite("Kasino: pisteyhteenvedon logiikka")
struct DealSummaryLogicTests {
    @Test func rowKeysFixedOrderWithUnknownLast() {
        let d = DealSummary(dealNo: 1, units: [unit(0, cum: 1, keys: ["aces", "zzz", "cards"]), unit(1, cum: 1, keys: ["bonus", "spades"])])
        #expect(DealSummaryLogic.rowKeys(d) == ["cards", "spades", "aces", "bonus", "zzz"])
    }

    @Test func leadersHighOrLow() {
        let d = DealSummary(dealNo: 1, units: [unit(0, cum: 3), unit(1, cum: 5)])
        #expect(DealSummaryLogic.leaders(d, lowerIsBetter: false) == [1])
        #expect(DealSummaryLogic.leaders(d, lowerIsBetter: true) == [0])
    }

    @Test func extraPilesOnlyWhenNonEmpty() {
        let none = DealSummary(dealNo: 1, units: [unit(0, cum: 1)])
        #expect(DealSummaryLogic.extraPiles(none).isEmpty)
        let ranks = ["A", "2", "3", "4", "5", "6", "7", "8"]
        let removed = ranks.map { $0 + "C" }
        let d = DealSummary(dealNo: 1, units: [unit(0, cum: 1)], removed: removed, dead: [])
        let piles = DealSummaryLogic.extraPiles(d)
        #expect(piles.count == 1 && piles[0].kind == .removed && piles[0].cards.count == 8)
        let both = DealSummary(dealNo: 1, units: [unit(0, cum: 1)], removed: removed, dead: ["KH"])
        #expect(DealSummaryLogic.extraPiles(both).map(\.kind) == [.removed, .dead])
    }

    @Test func liftTowardsCentre() {
        #expect(DealSummaryLogic.liftDirection(unitIndex: 0, unitCount: 2) == 1)
        #expect(DealSummaryLogic.liftDirection(unitIndex: 1, unitCount: 2) == -1)
    }

    @Test func panelShowsAtDealEndAndClosesOnFirstMove() {
        // dealScore + uuden jaon aloitus samassa erässä: paneeli jää näkyviin.
        var r = DealSummaryLogic.apply(events: [scoreEvent(1), newDeal], to: [], showing: false, mySeat: 0)
        #expect(r.show && r.history.count == 1)
        // toisen pelaajan siirto ei sulje oman paikan paneelia
        r = DealSummaryLogic.apply(events: [move(1)], to: r.history, showing: r.show, mySeat: 0)
        #expect(r.show)
        r = DealSummaryLogic.apply(events: [move(0)], to: r.history, showing: r.show, mySeat: 0)
        #expect(!r.show)
        // katsoja: mikä tahansa siirto sulkee; historia säilyy ja karttuu
        var s = DealSummaryLogic.apply(events: [scoreEvent(2)], to: r.history, showing: false, mySeat: nil)
        #expect(s.show && s.history.map(\.dealNo) == [1, 2])
        s = DealSummaryLogic.apply(events: [move(1)], to: s.history, showing: s.show, mySeat: nil)
        #expect(!s.show)
    }

    @Test func sameDealReplacedNotDuplicated() {
        let r = DealSummaryLogic.apply(events: [scoreEvent(1), scoreEvent(1)], to: [], showing: false, mySeat: 0)
        #expect(r.history.count == 1)
    }
}
