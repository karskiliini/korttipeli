import Testing
import KorttipeliCore
@testable import KorttipeliUI

@Suite("Paskahousu: poistopakan tarkastelu")
struct BurnHistoryDetailsTests {
    @Test func parsesPredealCardsAndBurnGroupsInOrder() {
        let details: JSONValue = .object([
            "removedBeforeDeal": .array(["AH", "3C"]),
            "burnHistory": .array([
                .object([
                    "cards": .array(["5H", "TS"]),
                    "burnCard": "TS",
                ]),
                .object([
                    "cards": .array(["7D", "7H", "7S", "7C"]),
                    "burnCard": "7C",
                ]),
            ]),
        ])

        let history = BurnHistoryDetails.from(details: details)
        #expect(history?.removedBeforeDeal.map(\.code) == ["AH", "3C"])
        #expect(history?.burns.map { $0.cards.map(\.code) } == [["5H", "TS"], ["7D", "7H", "7S", "7C"]])
        #expect(history?.burns.map { $0.burnCard?.code } == ["TS", "7C"])
    }

    @Test func staysHiddenWithoutFinishedHistory() {
        #expect(BurnHistoryDetails.from(details: nil) == nil)
        #expect(BurnHistoryDetails.from(details: .object([:])) == nil)
    }
}
