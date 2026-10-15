import Testing
import Foundation
import KorttipeliCore
@testable import KorttipeliUI

@Suite("Pikalyönti, pinon nosto, kaato, vastustajan viuhka")
struct QuickPlayBurnTests {
    private func play(_ cards: [String]) -> LabeledMove {
        LabeledMove(move: .object(["type": "play", "cards": .array(cards.map { .string($0) })]), label: "play")
    }
    private let hand = ["7S", "7H", "9C", "7D"].map { Card($0)! }

    @Test func selectionKeepsSameRankAndResetsOnOther() {
        let moves = [play(["7S"]), play(["7H"]), play(["7D"]), play(["9C"]),
                     play(["7S", "7H"]), play(["7S", "7D"]), play(["7H", "7D"]), play(["7S", "7H", "7D"])]
        #expect(MoveSelection.toggledSelection([0], index: 1, hand: hand, moves: moves) == [0, 1])
        #expect(MoveSelection.toggledSelection([0, 1], index: 3, hand: hand, moves: moves) == [0, 1, 3])
        #expect(MoveSelection.toggledSelection([0, 1], index: 2, hand: hand, moves: moves) == [2])
        #expect(MoveSelection.toggledSelection([0, 1], index: 1, hand: hand, moves: moves) == [0])
        // Ei omaa vuoroa: vapaa monivalinta.
        #expect(MoveSelection.toggledSelection([0], index: 2, hand: hand, moves: nil) == [0, 2])
    }

    @Test func singleOnlyRulesBlockMultiSelect() {
        // Kakkoset/kaatokortit vain yksi kerrallaan: ei monilyöntisiirtoa -> valinta vaihtuu.
        let h = ["2S", "2C"].map { Card($0)! }
        let moves = [play(["2S"]), play(["2C"])]
        #expect(MoveSelection.toggledSelection([0], index: 1, hand: h, moves: moves) == [1])
    }

    @Test func quickPlayNeedsExactlyOneMove() {
        let moves = [play(["7S"]), play(["7H"]), play(["7S", "7H"])]
        #expect(MoveSelection.quickPlayMove(cards: [Card("7H")!, Card("7S")!], in: moves) != nil)
        #expect(MoveSelection.quickPlayMove(cards: [Card("7D")!, Card("7S")!], in: moves) == nil)
        #expect(MoveSelection.quickPlayMove(cards: [Card("7H")!], in: moves) != nil)
        #expect(MoveSelection.quickPlayMove(cards: [], in: moves) == nil)
    }

    @Test func pickUpMoveFound() {
        let pick = LabeledMove(move: .object(["type": "pickUp"]), label: "Nosta")
        #expect(MoveSelection.pickUpMove(in: [play(["7S"]), pick]) != nil)
        #expect(MoveSelection.pickUpMove(in: [play(["7S"])]) == nil)
    }

    @Test func burnHoldFromEvents() {
        let events: [JSONValue] = [.object(["type": "play", "player": 1, "cards": .array([.string("TS")])]), .object(["type": "burn", "count": 3])]
        let h = BurnLogic.hold(events: events, knownPile: ["4H", "6D"].map { Card($0)! }, n: 1)
        #expect(h?.cards.map(\.code) == ["4H", "6D", "TS"] && h?.count == 3)
        // Määrä ei täsmää -> selkäpuolet.
        let h2 = BurnLogic.hold(events: events, knownPile: [], n: 2)
        #expect(h2?.cards.isEmpty == true && h2?.count == 3)
        #expect(BurnLogic.hold(events: [events[0]], knownPile: [], n: 3) == nil)
    }

    @Test func burnFlightsAreDelayed() {
        let ctx = FlightContext(game: "paskahousu", mySeat: 0, numPlayers: 2, pileIDs: ["pile", "removed"])
        let fs = FlightPlanner.flights(for: [.object(["type": "burn", "count": 2])], context: ctx, reduceMotion: false)
        #expect(!fs.isEmpty && fs.allSatisfy { $0.delay >= BurnLogic.holdTime && $0.delay >= BurnLogic.flightDelay })
        #expect(BurnLogic.flightDelay > BurnLogic.holdTime)
    }

    @Test func opponentFanWidthGrowsAndCaps() {
        #expect(OpponentFanLayout.widthRatio(count: 0) == 0)
        #expect(OpponentFanLayout.widthRatio(count: 1) == 1)
        #expect(OpponentFanLayout.widthRatio(count: 5) < OpponentFanLayout.widthRatio(count: 10))
        #expect(abs(OpponentFanLayout.widthRatio(count: 30) - OpponentFanLayout.widthRatio(count: 13)) < 1e-9)
    }

    @Test @MainActor func burnSoundIsValidWav() {
        let d = BurnSound.wav() ?? Data()
        #expect(d.count > 44 && String(data: d.prefix(4), encoding: .ascii) == "RIFF")
    }

    @Test func removedPileKeepsPreBurnCountWhileHeld() {
        let removed = PileView(id: "removed", label: "Poistetut", cards: [], count: 4)
        // Kaato pidossa/lennossa: näkymä on jo päivittynyt (4), mutta näytetään kaatoa edeltävä (0).
        #expect(BurnLogic.displayed(removed, hold: nil, removedBefore: 0).count == 0)
        // Edellinen poisto 3 + kaato 4 = 7; näytetään 3.
        let seven = PileView(id: "removed", label: "Poistetut", count: 7)
        #expect(BurnLogic.displayed(seven, hold: nil, removedBefore: 3).count == 3)
        // Näkymä ei ole vielä päivittynyt: ei kasvateta.
        let old = PileView(id: "removed", label: "Poistetut", count: 3)
        #expect(BurnLogic.displayed(old, hold: nil, removedBefore: 3).count == 3)
        // Pidätyksen jälkeen (nil): tosiarvo.
        #expect(BurnLogic.displayed(removed, hold: nil, removedBefore: nil).count == 4)
        // Muut pinot eivät muutu.
        let other = PileView(id: "discard", label: "x", count: 5)
        #expect(BurnLogic.displayed(other, hold: nil, removedBefore: 0).count == 5)
        // Pinon pidätys toimii edelleen.
        let pile = PileView(id: "pile", label: "Pino", cards: [], count: 0)
        let hold = BurnHold(n: 1, cards: ["7S"].map { Card($0)! }, count: 1)
        #expect(BurnLogic.displayed(pile, hold: hold, removedBefore: 0).count == 1)
    }

    @Test func removedHoldOutlastsFlightUnlessReduceMotion() {
        #expect(BurnLogic.removedHoldTime(count: 4, reduceMotion: true) == BurnLogic.holdTime)
        #expect(BurnLogic.removedHoldTime(count: 4, reduceMotion: false) > BurnLogic.flightDelay + FlightPlanner.flightTime)
    }
}
