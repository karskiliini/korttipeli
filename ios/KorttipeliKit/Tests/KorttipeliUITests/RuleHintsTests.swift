import Testing
import Foundation
import KorttipeliCore
@testable import KorttipeliUI

private func mv(_ type: String, _ cards: [String]) -> LabeledMove {
    LabeledMove(move: .object(["type": .string(type), "cards": .array(cards.map { .string($0) })]), label: type)
}

@Suite("Sääntöapu: laiton yritys ja sääntöviestit")
struct RuleHintsTests {
    @Test func attemptMovePicksPlayAndSkipsLegal() {
        let moves = [mv("play", ["7H"]), LabeledMove(move: .object(["type": "take"]), label: "Ota")]
        let kd = Card("KD")!
        let m = RuleHints.attemptMove(moves, cards: [kd])
        #expect(m?["type"]?.stringValue == "play")
        #expect(m?["cards"]?.arrayValue?.compactMap(\.stringValue) == ["KD"])
        #expect(RuleHints.attemptMove(moves, cards: [Card("7H")!]) == nil)
        #expect(RuleHints.attemptMove(moves, cards: []) == nil)
        #expect(RuleHints.attemptMove([LabeledMove(move: .object(["type": "take"]), label: "")], cards: [kd]) == nil)
    }

    @Test func attemptMoveFallsBackToGameTypeWhenOnlyPickUpIsLegal() {
        let pickUp = [LabeledMove(move: .object(["type": "pickUp"]), label: "Nosta")]
        let kd = Card("KD")!
        #expect(RuleHints.attemptMove(pickUp, cards: [kd], gameId: "paskahousu")?["type"]?.stringValue == "play")
        #expect(RuleHints.attemptMove(pickUp, cards: [kd], gameId: "ramina")?["type"]?.stringValue == "card")
        #expect(RuleHints.attemptMove(pickUp, cards: [kd]) == nil)
    }

    @Test func attemptMovePrefersTrailForCasino() {
        let moves = [mv("trail", ["7H"]), mv("capture", ["9H"])]
        #expect(RuleHints.attemptMove(moves, cards: [Card("KD")!])?["type"]?.stringValue == "trail")
    }

    @Test func ruleMessagesLocalized() {
        let m = Msg(key: "eng.rule.paskahousu.lowerRank", params: ["topRank": "9", "cardRank": "K"])
        #expect(EngineText.text(m, fallback: "", loc: .finnish).contains("pienempää korttia (kuningas) ei saa lyödä"))
        #expect(EngineText.text(m, fallback: "", loc: .english).contains("king"))
        let guide = EngineText.text(Msg(key: "eng.guide.paskahousu"), fallback: "", loc: .finnish)
        #expect(guide.split(separator: "\n").count >= 4)
    }
}
