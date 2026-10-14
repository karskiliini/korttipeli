import Testing
import Foundation
@testable import KorttipeliCore

@Suite("Kasino: jaon pisteyhteenveto")
struct DealSummaryTests {
    private func fixture() throws -> JSONValue {
        try JSONDecoder().decode(JSONValue.self, from: Fixture.data("deal_score_event"))
    }

    @Test func decodesSummaryFromEvent() throws {
        let ev = try fixture()
        let s = try #require(DealSummary.from(event: ev))
        #expect(s.dealNo == 1 && s.complete)
        #expect(s.units.count == 2)
        let u0 = s.units[0]
        #expect(u0.seats == [0])
        #expect(u0.pile.count == 20)            // koko kääntöpakka, ei 8 korttia
        #expect(u0.pointCards == ["AC", "AS", "2S", "TD"])
        #expect(u0.breakdown.map(\.key) == ["cards", "spades", "tenOfDiamonds", "twoOfSpades", "aces", "mokit"])
        #expect(u0.breakdown.first { $0.key == "spades" }?.count == 9)
        #expect(u0.total == u0.breakdown.reduce(0) { $0 + $1.points })
        #expect(s.removed == ["KC", "KD"])
    }

    @Test func decodesResultDetails() throws {
        let d = try #require(CasinoResultDetails.from(details: try fixture()["details"]))
        #expect(!d.lowerIsBetter)
        #expect(d.deals.count == 1)
        #expect(d.deals[0].units[1].pile.count == 20)
    }

    @Test func resultTitleParts() {
        func unit(_ u: Int, _ seats: [Int]) -> UnitSummary { UnitSummary(unit: u, seats: seats) }
        let deal = DealSummary(dealNo: 1, units: [unit(0, [0, 2]), unit(1, [1, 3])])
        let lost = CasinoResultDetails(lowerIsBetter: true, deals: [deal])
        let r = GameResult(winners: [1, 3], losers: [0, 2], scores: [21, 5, 21, 5], summary: "x")
        #expect(lost.title(for: r) == .init(seatGroups: [[0, 2]], points: 21, lost: true))
        let won = CasinoResultDetails(lowerIsBetter: false, deals: [deal])
        #expect(won.title(for: r) == .init(seatGroups: [[1, 3]], points: 5, lost: false))
        #expect(lost.title(for: GameResult(winners: [0, 1], losers: [], scores: [3, 3], summary: "x")) == nil)
        #expect(lost.title(for: r)?.isPlural == true)
        let singles = CasinoResultDetails(lowerIsBetter: false, deals: [DealSummary(dealNo: 1, units: [unit(0, [0]), unit(1, [1]), unit(2, [3])])])
        #expect(singles.title(for: GameResult(winners: [1], losers: [0], scores: [10, 14, 0, 0], summary: "x"))?.isPlural == false)
        #expect(singles.title(for: GameResult(winners: [1, 3], losers: [0], scores: [1, 2, 0, 2], summary: "x"))?.isPlural == true)
    }

    @Test func ignoresOtherEventsAndMissingSummary() {
        #expect(DealSummary.from(event: .object(["type": .string("newDeal")])) == nil)
        #expect(DealSummary.from(event: .object(["type": .string("dealScore"), "points": .array([.int(1)])])) == nil)
        #expect(CasinoResultDetails.from(details: nil) == nil)
        #expect(CasinoResultDetails.from(details: .object(["deals": .array([])])) == nil)
    }

    @Test func missingFieldsGetDefaults() throws {
        let json = #"{"lowerIsBetter":true,"deals":[{"units":[{"unit":1,"breakdown":[{"key":"bonus","points":3},{"key":"x"}],"future":1}]}]}"#
        let v = try JSONDecoder().decode(JSONValue.self, from: Data(json.utf8))
        let d = try #require(CasinoResultDetails.from(details: v))
        #expect(d.lowerIsBetter)
        let deal = d.deals[0]
        #expect(deal.dealNo == 1 && deal.complete && deal.removed.isEmpty)
        let u = deal.units[0]
        #expect(u.pile.isEmpty && u.seats.isEmpty)
        #expect(u.total == 3 && u.cumulative == 3)
        #expect(u.breakdown[0].count == nil && u.breakdown[1].points == 0)
    }

    @Test func incompleteDealFlag() throws {
        let v = try JSONDecoder().decode(JSONValue.self, from: Data(#"{"deals":[{"dealNo":2,"complete":false,"units":[]}]}"#.utf8))
        let d = try #require(CasinoResultDetails.from(details: v))
        #expect(d.deals[0].dealNo == 2 && !d.deals[0].complete)
    }
}
