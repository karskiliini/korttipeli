import Testing
import Foundation
import KorttipeliCore
@testable import KorttipeliUI

@Suite("UI 15.10.: tummennus, pakka, käden järjestys, pakkaklikkaus, neljä samaa")
struct TableExtrasTests {
    private func mv(_ type: String, cards: [String]? = nil) -> LabeledMove {
        var o: [String: JSONValue] = ["type": .string(type)]
        if let cards { o["cards"] = .array(cards.map { .string($0) }) }
        return LabeledMove(move: .object(o), label: type)
    }

    @Test func dimmingOnlyOnMyTurnAndNeverLeaksOffTurn() {
        let moves = [mv("play", cards: ["7S"])]
        #expect(MoveSelection.isDimmed(Card("9C")!, moves: moves, myTurn: true))
        #expect(!MoveSelection.isDimmed(Card("7S")!, moves: moves, myTurn: true))
        #expect(!MoveSelection.isDimmed(Card("9C")!, moves: moves, myTurn: false))
        // Valepaska: kaikki kortit lyötäviä -> ei tummennusta.
        let all = ["7S", "9C"].map { mv("play", cards: [$0]) }
        #expect(!MoveSelection.isDimmed(Card("9C")!, moves: all, myTurn: true))
        #expect(DimPreference.storageKey == "korttipeli.dimUnplayable")
    }

    @Test func deckLayers() {
        let expected = [0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 4, 6: 5, 10: 5, 11: 6, 52: 6]
        for (n, l) in expected { #expect(DeckStack.layers(count: n) == l, "n=\(n)") }
        #expect(DeckStack.isDeck(PileView(id: "deck", label: "Pakka", cards: [], count: 5)))
        #expect(DeckStack.isDeck(PileView(id: "stock", label: "x", cards: [], count: 5)))
        #expect(!DeckStack.isDeck(PileView(id: "pile", label: "x", cards: [], count: 5)))
    }

    @Test func handOrderRedTwosLeftBlackTwosRight() {
        let hand = ["AS", "2S", "KD", "3H", "2H", "2D", "5C", "2C"].map { Card($0)! }
        let on = HandOrder.sorted(hand, game: "paskahousu", config: [:]).map(\.code)
        #expect(on == ["2D", "2H", "3H", "5C", "KD", "AS", "2C", "2S"])
        let explicitOn = HandOrder.sorted(hand, game: "paskahousu", config: ["redTwoOrdinary": .bool(true)]).map(\.code)
        #expect(explicitOn == on)
        // Pois päältä tai muu peli: järjestys ennallaan.
        #expect(HandOrder.sorted(hand, game: "paskahousu", config: ["redTwoOrdinary": .bool(false)]) == hand)
        #expect(HandOrder.sorted(hand, game: "ramina", config: [:]) == hand)
    }

    @Test func tryDeckMoveAndFourChoice() {
        let moves = [mv("tryDeck"), mv("pickUp")]
        #expect(MoveSelection.tryDeckMove(in: moves) != nil)
        #expect(MoveSelection.tryDeckMove(in: [mv("pickUp")]) == nil)
        #expect(MoveSelection.fourChoice(in: moves) == nil)
        let four = [mv("burnFour"), mv("keepFour")]
        let c = MoveSelection.fourChoice(in: four)
        #expect(c?.burn.move["type"]?.stringValue == "burnFour")
        #expect(c?.keep.move["type"]?.stringValue == "keepFour")
        #expect(MoveSelection.fourChoice(in: [mv("burnFour")]) == nil)
        #expect(MoveSelection.withoutFourChoice(four + [mv("pickUp")]).count == 1)
        // Napit odottavat käynnissä olevaa lentoa.
        #expect(MoveSelection.fourChoiceReady(c, flightsActive: true) == nil)
        #expect(MoveSelection.fourChoiceReady(c, flightsActive: false) != nil)
        #expect(MoveSelection.fourChoiceReady(nil, flightsActive: false) == nil)
    }

    @Test func fourChoiceAndToastTextsTranslated() {
        for key in ["Kaada", "Älä kaada", "Tummenna pelaamattomat kortit", "Napauta sulkeaksesi"] {
            let en = EventLoc.english.string(String.LocalizationValue(key))
            #expect(en != key, "puuttuva en-käännös: \(key)")
        }
        #expect(EventLoc.english.string("Kaada") == "Burn")
        #expect(EventLoc.english.string("Älä kaada") == "Don't burn")
    }

    @Test func ruleToastLasts5Seconds() {
        #expect(RuleHints.popupSeconds == 5.0)
    }
}
