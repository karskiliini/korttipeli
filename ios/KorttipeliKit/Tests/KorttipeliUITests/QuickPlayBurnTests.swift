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

    @Test func burnIsNoLongerAFlight() {
        // Kaato on kaatosarja (BurnPlan), ei korttilento: `.pile("removed")`-lentoja ei enää ole.
        let ctx = FlightContext(game: "paskahousu", mySeat: 0, numPlayers: 2, pileIDs: ["pile", "removed"])
        let r = FlightPlanner.plan(events: [.object(["type": "burn", "count": 2])], context: ctx, reduceMotion: false)
        #expect(r.flights.isEmpty && r.burns.count == 1)
        #expect(FlightPlanner.flights(for: [.object(["type": "burn", "count": 2])], context: ctx, reduceMotion: false).isEmpty)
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
}
