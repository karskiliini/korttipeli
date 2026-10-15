import Testing
import KorttipeliCore
@testable import KorttipeliUI

@Suite("Liukuvalinta")
struct SwipeSelectionTests {
    private func play(_ codes: [String]) -> LabeledMove {
        LabeledMove(move: .object(["type": "play", "cards": .array(codes.map { .string($0) })]), label: "play")
    }
    private let hand = ["3H", "7H", "7S", "9C", "7D", "KS"].map { Card($0)! }

    @Test("Kortti sijainnista: päällimmäinen voittaa, viimeinen koko leveydeltä, ulkopuoli nil")
    func index() {
        #expect(SwipeSelection.cardIndex(atX: -1, count: 5, step: 20, cardWidth: 60) == nil)
        #expect(SwipeSelection.cardIndex(atX: 0, count: 5, step: 20, cardWidth: 60) == 0)
        #expect(SwipeSelection.cardIndex(atX: 25, count: 5, step: 20, cardWidth: 60) == 1)
        #expect(SwipeSelection.cardIndex(atX: 79, count: 5, step: 20, cardWidth: 60) == 3)
        #expect(SwipeSelection.cardIndex(atX: 139, count: 5, step: 20, cardWidth: 60) == 4)
        #expect(SwipeSelection.cardIndex(atX: 141, count: 5, step: 20, cardWidth: 60) == nil)
        #expect(SwipeSelection.cardIndex(atX: 5, count: 0, step: 20, cardWidth: 60) == nil)
    }

    @Test("Samanarvoiset kerätään, eriarvoiset ohitetaan, paluu supistaa")
    func swept() {
        #expect(SwipeSelection.swept(hand: hand, start: 1, current: 4) == [1, 2, 4])
        #expect(SwipeSelection.swept(hand: hand, start: 4, current: 1) == [1, 2, 4])
        #expect(SwipeSelection.swept(hand: hand, start: 1, current: 2) == [1, 2])
        #expect(SwipeSelection.swept(hand: hand, start: 1, current: 1) == [1])
        #expect(SwipeSelection.swept(hand: hand, start: 9, current: 1).isEmpty)
        #expect(SwipeSelection.swept(hand: hand, start: 1, current: 99) == [1, 2, 4])
    }

    @Test("Paskahousun punainen ja musta kakkonen ovat liukuvalinnassa eri arvoja")
    func redAndBlackTwos() {
        let twos = ["2H", "2D", "2S", "2C"].map { Card($0)! }
        let moves = [play(["2H", "2D"]), play(["2S"]), play(["2C"])]
        #expect(SwipeSelection.swept(hand: twos, start: 0, current: 3, moves: moves) == [0, 1])
        #expect(SwipeSelection.swept(hand: twos, start: 2, current: 0, moves: moves) == [2])
    }

    @Test("Lopputulos: lyönti, hylkäys, ohitus")
    func outcome() {
        let moves = [play(["7H", "7S", "7D"]), play(["7H", "7S"]), play(["3H"])]
        #expect(SwipeSelection.outcome(hand: hand, swept: [1, 2], moves: moves) == .play(moves[1]))
        #expect(SwipeSelection.outcome(hand: hand, swept: [1, 2, 4], moves: moves) == .play(moves[0]))
        #expect(SwipeSelection.outcome(hand: hand, swept: [1], moves: moves) == .ignore)
        #expect(SwipeSelection.outcome(hand: hand, swept: [2, 4], moves: moves) == .rejected([hand[2], hand[4]]))
    }

    @Test("Käytössä vain omalla vuorolla, ei kasinossa, ei himmennetylle")
    func enabled() {
        let moves = [play(["7H", "7S"])]
        #expect(SwipeSelection.isEnabled(singleSelectGame: false, myTurn: true, moves: moves, card: hand[1]))
        #expect(!SwipeSelection.isEnabled(singleSelectGame: true, myTurn: true, moves: moves, card: hand[1]))
        #expect(!SwipeSelection.isEnabled(singleSelectGame: false, myTurn: false, moves: moves, card: hand[1]))
        #expect(!SwipeSelection.isEnabled(singleSelectGame: false, myTurn: true, moves: [], card: hand[1]))
        #expect(!SwipeSelection.isEnabled(singleSelectGame: false, myTurn: true, moves: moves, card: hand[0]))
        #expect(!SwipeSelection.isEnabled(singleSelectGame: false, myTurn: true, moves: moves, card: nil))
    }
}
