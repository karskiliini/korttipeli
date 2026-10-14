import Testing
import Foundation
import KorttipeliCore
@testable import KorttipeliUI

private func ev(_ type: String, _ player: Int? = nil) -> JSONValue {
    var o: [String: JSONValue] = ["type": .string(type)]
    if let player { o["player"] = .int(player) }
    return .object(o)
}

@Suite("Avatar-reaktiot")
struct AvatarReactionTests {
    @Test func paskahousuPickUpIsLoss() {
        let r = ReactionMapper.reaction(game: "paskahousu", event: ev("pickUp", 2))
        #expect(r?.seat == 2)
        #expect(r?.reaction == .lose)
    }

    @Test func paskahousuOutIsWin() {
        #expect(ReactionMapper.reaction(game: "paskahousu", event: ev("out", 1))?.reaction == .win)
    }

    @Test func irrelevantEventsGiveNothing() {
        #expect(ReactionMapper.reaction(game: "paskahousu", event: ev("play", 0)) == nil)
        #expect(ReactionMapper.reaction(game: "paskahousu", event: ev("burn", 0)) == nil)
        #expect(ReactionMapper.reaction(game: "paskahousu", event: ev("pickUp")) == nil)   // ei paikkaa
        #expect(ReactionMapper.reaction(game: "kasino", event: ev("pickUp", 0)) == nil)    // eri peli
    }

    @Test func otherGames() {
        #expect(ReactionMapper.reaction(game: "ramina", event: ev("burn", 3))?.reaction == .lose)
        #expect(ReactionMapper.reaction(game: "ramina", event: ev("win", 0))?.reaction == .win)
        #expect(ReactionMapper.reaction(game: "seiskanvaihto", event: ev("lappuPenalty", 1))?.reaction == .lose)
    }

    @Test func batchLaterEventWins() {
        let m = ReactionMapper.reactions(game: "paskahousu", events: [ev("out", 0), ev("pickUp", 1), ev("pickUp", 0)])
        #expect(m[0] == .lose)
        #expect(m[1] == .lose)
        #expect(m.count == 2)
    }

    @Test func resultMapsWinnersAndLosers() {
        let m = ReactionMapper.reactions(result: GameResult(winners: [0, 1], losers: [3], summary: ""))
        #expect(m == [0: .win, 1: .win, 3: .lose])
        #expect(ReactionMapper.reactions(result: GameResult()).isEmpty)
    }

    @Test func displayedPrefersOneShotOverIdle() {
        #expect(ReactionMapper.displayed(transient: .win, isActive: true) == .win)
        #expect(ReactionMapper.displayed(transient: .lose, isActive: false) == .lose)
        #expect(ReactionMapper.displayed(transient: nil, isActive: true) == .idle)
        #expect(ReactionMapper.displayed(transient: nil, isActive: false) == .none)
        #expect(ReactionMapper.displayed(transient: .idle, isActive: false) == .none)
    }

    @Test func repeatedReactionGetsFreshToken() {
        var t = ReactionTokens()
        #expect(t[0] == 0)
        t.bump([0])
        let first = t[0]
        t.bump([0])
        #expect(t[0] != first)
        #expect(ReactionTrigger(reaction: .win, token: first) != ReactionTrigger(reaction: .win, token: t[0]))
        t.bump([1, 2])
        #expect(t[1] != t[2])
    }
}
