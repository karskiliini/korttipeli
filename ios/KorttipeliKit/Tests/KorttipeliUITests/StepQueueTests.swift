import Testing
import Foundation
import KorttipeliCore
@testable import KorttipeliUI

/// Animaatiojono (docs/animaatiojono.md 3.2, 3.7, 3.8): luokitus, vaiheiden järjestys, kiritila ja pikakelaus.
@Suite("Animaatiojono: StepQueue")
struct StepQueueTests {
    static func view(_ seq: Int, game: String = "paskahousu", hand: [String] = ["7H"]) -> ClientView {
        ClientView(base: BaseView(game: game, viewer: .seat(0), numPlayers: 2, activePlayers: [0],
                                  players: [PlayerView(handCount: hand.count, hand: hand), PlayerView(handCount: 3)],
                                  piles: [PileView(id: "pile", label: "Pino", cards: [], count: seq)],
                                  status: "s\(seq)"),
                   raw: .object(["status": .string("s\(seq)")]))
    }

    static func play(_ card: String, player: Int = 1) -> JSONValue {
        .object(["type": "play", "player": .int(player), "cards": .array([.string(card)])])
    }

    /// Vastaanottaa siirron `seq` (tapahtuma + näkymä) kuten palvelin: event ensin, view perässä.
    static func deliver(_ q: inout StepQueue, _ seq: Int, events: [JSONValue] = []) {
        if !events.isEmpty { q.receiveEvents(seq: seq, events: events) }
        q.receiveView(seq: seq, view: view(seq), turn: TurnInfo(activeSeats: [0]))
    }

    static func opened(at seq: Int = 5) -> StepQueue {
        var q = StepQueue()
        q.receiveView(seq: seq, view: view(seq), turn: TurnInfo(activeSeats: [0]))
        return q
    }

    @Test func classifyFollowsTheTable() {
        #expect(StepQueue.classify(seq: 6, latest: 5) == .enqueue)
        #expect(StepQueue.classify(seq: 5, latest: 5) == .replace)
        #expect(StepQueue.classify(seq: 7, latest: 5) == .fastForward(deal: false))
        #expect(StepQueue.classify(seq: 4, latest: 5) == .fastForward(deal: false))
        #expect(StepQueue.classify(seq: 5, latest: nil) == .fastForward(deal: false))
        #expect(StepQueue.classify(seq: 0, latest: nil) == .fastForward(deal: true))
        #expect(StepQueue.classify(seq: 0, latest: 9) == .fastForward(deal: true))
    }

    @Test func firstViewFastForwardsAndShowsItAtOnce() {
        let q = Self.opened()
        #expect(q.displayed?.seq == 5 && q.latest?.seq == 5 && q.isIdle && q.seesLatest)
    }

    @Test func threeMovesInOneTickBecomeThreeStepsInOrder() {
        var q = Self.opened()
        Self.deliver(&q, 6, events: [Self.play("5H")])
        Self.deliver(&q, 7, events: [Self.play("6H")])
        Self.deliver(&q, 8, events: [Self.play("7H")])
        #expect(q.inbox.map(\.seq) == [6, 7, 8])
        #expect(q.inbox.map { $0.events.count } == [1, 1, 1])
        // Uusin tila ei ole näytetty ennen kuin jono saavuttaa sen.
        #expect(q.latest?.seq == 8 && q.displayed?.seq == 5 && !q.seesLatest)
    }

    @Test func stepsAdvanceOnlyOneAtATime() {
        var q = Self.opened()
        Self.deliver(&q, 6, events: [Self.play("5H")])
        Self.deliver(&q, 7, events: [Self.play("6H")])
        let now = Date(timeIntervalSince1970: 1000)
        #expect(q.startNext(now: now)?.seq == 6)
        // Käynnissä oleva vaihe estää seuraavan aloituksen.
        #expect(q.startNext(now: now) == nil)
        #expect(q.displayed?.seq == 5 && q.current?.seq == 6)
        q.finish()
        #expect(q.displayed?.seq == 6 && q.current == nil)
        #expect(q.startNext(now: now)?.seq == 7)
        q.finish()
        #expect(q.isIdle && q.seesLatest)
    }

    @Test func sameSeqReplacesWithoutAnimation() {
        var q = Self.opened()
        q.receiveView(seq: 5, view: Self.view(5, hand: ["9S"]), turn: TurnInfo(activeSeats: [0], deadline: "x"))
        #expect(q.displayed?.view.base.players[0].hand == ["9S"])
        #expect(q.displayed?.turn.deadline == "x" && q.isIdle)
        // Kesken vaiheen: sama seq päivittää jonossa odottavan vaiheen, ei näytettyä.
        Self.deliver(&q, 6)
        _ = q.startNext(now: Date())
        Self.deliver(&q, 7)
        q.receiveView(seq: 7, view: Self.view(7, hand: ["AS"]), turn: TurnInfo(activeSeats: [0]))
        #expect(q.inbox.first?.view.base.players[0].hand == ["AS"])
        #expect(q.displayed?.seq == 5)
    }

    @Test func gapJumpsToLatest() {
        var q = Self.opened()
        Self.deliver(&q, 6, events: [Self.play("5H")])
        q.receiveView(seq: 9, view: Self.view(9), turn: TurnInfo(activeSeats: [0]))
        #expect(q.displayed?.seq == 9 && q.isIdle && q.inbox.isEmpty && q.current == nil)
        // Ohitettujen vaiheiden tapahtumat jäävät äänettömään kirjanpitoon.
        #expect(q.skippedEvents.count == 1)
    }

    @Test func rematchSeqZeroFastForwardsThenDeals() {
        var q = Self.opened(at: 12)
        q.receiveView(seq: 0, view: Self.view(0), turn: TurnInfo(activeSeats: [0]))
        #expect(q.displayed == nil && q.inbox.count == 1 && q.inbox[0].kind == .initialDeal && q.inbox[0].seq == 0)
        #expect(q.startNext(now: Date())?.kind == .initialDeal)
        q.finish()
        #expect(q.displayed?.seq == 0 && q.seesLatest)
    }

    @Test func firstViewAtSeqZeroStartsWithTheDeal() {
        var q = StepQueue()
        q.receiveView(seq: 0, view: Self.view(0), turn: TurnInfo(activeSeats: [0]))
        #expect(q.inbox.first?.kind == .initialDeal && q.displayed == nil)
    }

    @Test func backlogModeThresholds() {
        #expect(StepQueue.backlogMode(inboxCount: 0, estimatedMs: 0) == .normal)
        #expect(StepQueue.backlogMode(inboxCount: 2, estimatedMs: 5000) == .normal)
        #expect(StepQueue.backlogMode(inboxCount: 3, estimatedMs: 0) == .catchUp)
        #expect(StepQueue.backlogMode(inboxCount: 1, estimatedMs: 6001) == .catchUp)
        #expect(StepQueue.backlogMode(inboxCount: 11, estimatedMs: 0) == .catchUp)
        #expect(StepQueue.backlogMode(inboxCount: 12, estimatedMs: 0) == .fastForward)
    }

    @Test func catchUpStartsAtThreeStepsAndEndsWithOne() {
        var q = Self.opened()
        for s in 6...8 { Self.deliver(&q, s, events: [Self.play("5H")]) }
        _ = q.startNext(now: Date())
        #expect(q.speed == AnimTiming.catchUpFactor)
        q.finish()
        _ = q.startNext(now: Date())   // jäljellä 2
        #expect(q.speed == 1)
        q.finish()
        _ = q.startNext(now: Date())
        #expect(q.speed == 1)
    }

    @Test func twelveStepsFastForward() {
        var q = Self.opened()
        for s in 6...17 { Self.deliver(&q, s, events: [Self.play("5H")]) }
        #expect(q.inbox.isEmpty && q.displayed?.seq == 17 && q.seesLatest)
        #expect(q.fastForwardToken == 2)   // avaus + ruuhka
    }

    @Test func returningFromBackgroundCatchesUpOnlyWhenBackedUp() {
        var q = Self.opened()
        Self.deliver(&q, 6)
        Self.deliver(&q, 7)
        q.fastForwardIfBacklogged()
        #expect(q.displayed?.seq == 7 && q.isIdle)
        var one = Self.opened()
        Self.deliver(&one, 6)
        one.fastForwardIfBacklogged()
        #expect(one.inbox.count == 1 && one.displayed?.seq == 5)
    }

    @Test func inputGateNeedsIdleAndLatest() {
        var q = Self.opened()
        #expect(q.seesLatest)
        Self.deliver(&q, 6)
        #expect(!q.seesLatest)
        _ = q.startNext(now: Date())
        #expect(!q.seesLatest)
        q.finish()
        #expect(q.seesLatest)
    }
}
