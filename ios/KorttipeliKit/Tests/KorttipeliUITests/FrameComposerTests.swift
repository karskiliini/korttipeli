import Testing
import Foundation
import KorttipeliCore
@testable import KorttipeliUI

/// Näytetty kehys (docs/animaatiojono.md 3.3): aikajana, lähtemättömät kortit, kaatosarjan aikainen pino.
@Suite("Kehyksen muodostus: FrameComposer")
struct FrameComposerTests {
    static func ev(_ o: [String: JSONValue]) -> JSONValue { .object(o) }
    static func cards(_ cs: String...) -> JSONValue { .array(cs.map { .string($0) }) }

    static func view(seq: Int, hand: [String], pile: [String], deck: Int, opp: Int = 5) -> ClientView {
        ClientView(base: BaseView(game: "paskahousu", viewer: .seat(0), numPlayers: 2, activePlayers: [1],
                                  players: [PlayerView(handCount: hand.count, hand: hand), PlayerView(handCount: opp)],
                                  piles: [PileView(id: "deck", label: "Pakka", cards: [], count: deck),
                                          PileView(id: "pile", label: "Pino", cards: pile, count: pile.count)],
                                  status: ""),
                   raw: .object([:]))
    }

    static func step(_ seq: Int, events: [JSONValue], hand: [String], pile: [String], deck: Int, opp: Int = 5) -> Step {
        Step(seq: seq, events: events, view: view(seq: seq, hand: hand, pile: pile, deck: deck, opp: opp), turn: TurnInfo(activeSeats: [0]))
    }

    /// Vastustaja lyö kympin, kaataa ja nostaa yhden kortin.
    static func opponentBurn() -> (Step, BaseView) {
        let prev = view(seq: 4, hand: ["7H", "8C"], pile: ["4H", "6D"], deck: 20).base
        let events = [ev(["type": "play", "player": 1, "cards": cards("TS")]), ev(["type": "burn", "count": 3]),
                      ev(["type": "draw", "player": 1, "count": 1])]
        return (step(5, events: events, hand: ["7H", "8C"], pile: [], deck: 19), prev)
    }

    @Test func burnStepTimelineIsPlayThenBurnThenDraw() throws {
        let (s, prev) = Self.opponentBurn()
        let tl = StepTimeline.make(step: s, prev: prev, mySeat: 0, reduceMotion: false, known: ["pile": [Card("4H")!, Card("6D")!]])
        let burn = try #require(tl.burns.first)
        let play = tl.flights.filter { $0.card == Card("TS")! }
        let draw = try #require(tl.flights.first { $0.from == .pile("deck") })
        let landed = play.map { $0.delay + $0.duration + $0.linger }.max() ?? 0
        #expect(burn.showAt >= landed - 1e-9)
        #expect(draw.delay >= burn.endAt - 1e-9)
        #expect(tl.duration > burn.endAt)
        // Kaatoyhdistelmän näyttö ja nosto: vaiheen kesto sisältää kaiken ennen vuoron vaihtumista.
        #expect(tl.contentEnd >= draw.delay + draw.duration - 1e-9)
    }

    @Test func pileKeepsBurningCardsUntilGatherThenIsEmpty() throws {
        let (s, prev) = Self.opponentBurn()
        let tl = StepTimeline.make(step: s, prev: prev, mySeat: 0, reduceMotion: false, known: ["pile": [Card("4H")!, Card("6D")!]])
        let burn = try #require(tl.burns.first)
        let raw = PileView(id: "pile", label: "Pino", cards: [], count: 0) // uusi näkymä on jo tyhjä
        #expect(FrameComposer.pile(raw, timeline: tl, t: 0).visibleCards.map(\.code) == ["4H", "6D", "TS"])
        #expect(FrameComposer.pile(raw, timeline: tl, t: burn.showAt + 0.1).count == 3)
        #expect(FrameComposer.pile(raw, timeline: tl, t: burn.gatherAt).count == 0)
        #expect(FrameComposer.pile(raw, timeline: tl, t: burn.endAt - 0.01).count == 0)
        // Ei poistopinoa: kaatosarjan jälkeen pino on näkymän tilassa.
        #expect(FrameComposer.pile(raw, timeline: tl, t: burn.endAt).count == 0)
    }

    @Test func drawnCardIsNotInTheDeckCountBeforeBurnEnds() throws {
        let (s, prev) = Self.opponentBurn()
        let tl = StepTimeline.make(step: s, prev: prev, mySeat: 0, reduceMotion: false, known: [:])
        let burn = try #require(tl.burns.first)
        let deck = PileView(id: "deck", label: "Pakka", cards: [], count: 19)
        // Pakan määrä pysyy kaatoa edeltävänä (20), kunnes nosto alkaa (nostokortti ei näy ennen kaatoa).
        #expect(FrameComposer.pile(deck, timeline: tl, t: 0).count == 20)
        #expect(FrameComposer.pile(deck, timeline: tl, t: burn.endAt - 0.01).count == 20)
        let draw = try #require(tl.flights.first { $0.from == .pile("deck") })
        #expect(FrameComposer.pile(deck, timeline: tl, t: draw.delay).count == 19)
    }

    @Test func playedCardStaysInHandUntilItsFlightStarts() {
        let prev = Self.view(seq: 4, hand: ["7H", "8C", "9D"], pile: [], deck: 10).base
        let events = [Self.ev(["type": "play", "player": 0, "cards": Self.cards("7H", "8C")])]
        let s = Self.step(5, events: events, hand: ["9D"], pile: ["7H", "8C"], deck: 10)
        let tl = StepTimeline.make(step: s, prev: prev, mySeat: 0, reduceMotion: false)
        let second = tl.flights.first { $0.card == Card("8C")! }
        #expect(second != nil && second!.delay > 0)
        // Toinen kortti pysyy kädessä lentoonsa asti; ensimmäinen lähtee heti.
        #expect(FrameComposer.handDeparting(timeline: tl, mySeat: 0, t: 0) == [Card("8C")!])
        #expect(FrameComposer.handDeparting(timeline: tl, mySeat: 0, t: second!.delay).isEmpty)
    }

    @Test func opponentFanShrinksOnlyWhenTheCardLeaves() {
        let prev = Self.view(seq: 4, hand: ["7H"], pile: [], deck: 10).base
        let s = Self.step(5, events: [Self.ev(["type": "play", "player": 1, "cards": Self.cards("5S")])], hand: ["7H"], pile: ["5S"], deck: 10, opp: 4)
        let tl = StepTimeline.make(step: s, prev: prev, mySeat: 0, reduceMotion: false)
        // Vastustajan lyönti: kortti lähtee paikalta heti (viive 0), joten lähtemättömiä ei ole.
        #expect(FrameComposer.seatDeparting(timeline: tl, mySeat: 0, t: 0).isEmpty)
        var late = tl
        late.flights[0].delay = 0.3
        #expect(FrameComposer.seatDeparting(timeline: late, mySeat: 0, t: 0) == [1: 1])
        #expect(FrameComposer.seatDeparting(timeline: late, mySeat: 0, t: 0.3).isEmpty)
    }

    @Test func highlightAndBannerFollowTheBurnPhases() throws {
        let (s, prev) = Self.opponentBurn()
        let tl = StepTimeline.make(step: s, prev: prev, mySeat: 0, reduceMotion: false, known: ["pile": [Card("4H")!, Card("6D")!]])
        let burn = try #require(tl.burns.first)
        #expect(FrameComposer.highlight(timeline: tl, t: burn.showAt - 0.01) == nil)
        #expect(FrameComposer.highlight(timeline: tl, t: burn.showAt + 0.01)?.cards == [Card("TS")!])
        #expect(FrameComposer.highlight(timeline: tl, t: burn.gatherAt) == nil)
        #expect(FrameComposer.bannerPlan(timeline: tl, t: burn.showAt + 0.01) != nil)
        #expect(FrameComposer.bannerPlan(timeline: tl, t: burn.slideAt) == nil)
        #expect(FrameComposer.spritePlan(timeline: tl, t: burn.gatherAt) != nil)
        #expect(FrameComposer.spritePlan(timeline: tl, t: burn.endAt) == nil)
    }

    @Test func highlightCarriesPulseDuringTheFirstPartOfTheShowPhase() throws {
        let (s, prev) = Self.opponentBurn()
        let tl = StepTimeline.make(step: s, prev: prev, mySeat: 0, reduceMotion: false, known: ["pile": [Card("4H")!, Card("6D")!]])
        let burn = try #require(tl.burns.first)
        let mid = try #require(FrameComposer.highlight(timeline: tl, t: burn.showAt + BurnPlan.pulseSeconds / 2))
        #expect(mid.scale > 1.07 && mid.spread == 0)
        #expect(try #require(FrameComposer.highlight(timeline: tl, t: burn.showAt + 0.5)).scale == 1)
        #expect(tl.boundaries.contains { $0 > burn.showAt && $0 < burn.showAt + BurnPlan.pulseSeconds }, "pulssi saa välikehyksiä")
    }

    @Test func boundariesCoverEveryFrameChange() throws {
        let (s, prev) = Self.opponentBurn()
        let tl = StepTimeline.make(step: s, prev: prev, mySeat: 0, reduceMotion: false)
        let b = tl.boundaries
        let burn = try #require(tl.burns.first)
        #expect(b == b.sorted() && b.contains(burn.showAt) && b.contains(burn.gatherAt) && b.contains(burn.endAt))
        #expect(tl.flights.allSatisfy { $0.delay <= 0 || b.contains($0.delay) })
    }

    @Test func catchUpScalesDurationsButKeepsOrder() throws {
        let (s, prev) = Self.opponentBurn()
        let normal = StepTimeline.make(step: s, prev: prev, mySeat: 0, reduceMotion: false)
        let fast = StepTimeline.make(step: s, prev: prev, mySeat: 0, reduceMotion: false, speed: AnimTiming.catchUpFactor)
        #expect(fast.duration < normal.duration)
        let burn = try #require(fast.burns.first)
        let draw = try #require(fast.flights.first { $0.from == .pile("deck") })
        #expect(draw.delay >= burn.endAt - 1e-9)
        #expect(fast.flights.allSatisfy { $0.duration >= Double(AnimTiming.catchUpMinFlightMs) / 1000 - 1e-9 || $0.duration == 0 })
    }

    @Test func reduceMotionKeepsTheSameOrder() throws {
        let (s, prev) = Self.opponentBurn()
        let tl = StepTimeline.make(step: s, prev: prev, mySeat: 0, reduceMotion: true)
        let burn = try #require(tl.burns.first)
        let play = tl.flights.filter { $0.card == Card("TS")! }
        #expect(!play.isEmpty && play.allSatisfy { $0.fade })
        #expect(burn.showAt >= (play.map { $0.delay + $0.duration + $0.linger }.max() ?? 0) - 1e-9)
        let draw = try #require(tl.flights.first { $0.from == .pile("deck") })
        #expect(draw.delay >= burn.endAt - 1e-9)
        let normal = StepTimeline.make(step: s, prev: prev, mySeat: 0, reduceMotion: false)
        #expect(tl.duration < normal.duration)
    }

    @Test func newGameStepDealsFromTheDeck() {
        let prevFinished = BaseView(game: "paskahousu", viewer: .seat(0), numPlayers: 2, phase: "finished", activePlayers: [], players: [], piles: [], status: "")
        let next = Self.step(0, events: [], hand: ["7H", "8C"], pile: [], deck: 30)
        let tl = StepTimeline.make(step: next, prev: prevFinished, mySeat: 0, reduceMotion: false)
        #expect(!tl.flights.isEmpty && tl.flights.allSatisfy { $0.from == .pile("deck") })
        var initial = next
        initial.kind = .initialDeal
        #expect(!StepTimeline.make(step: initial, prev: nil, mySeat: 0, reduceMotion: false).flights.isEmpty)
    }
}
