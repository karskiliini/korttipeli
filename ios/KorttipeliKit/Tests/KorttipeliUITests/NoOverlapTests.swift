import Testing
import Foundation
import KorttipeliCore
@testable import KorttipeliUI

/// Kahden eri siirron lentoja ei saa olla yhtä aikaa (docs/animaatiojono.md 6, kohta 3): jono + aikajanat injektoidulla kellolla.
@Suite("Animaatiojono: ei päällekkäisiä lentoja")
struct NoOverlapTests {
    typealias F = FrameComposerTests

    /// Kolme bottisiirtoa (peräkkäiset vaiheet; toinen on kaato nostoineen) saapuvat 10 ms:n välein.
    static func threeBotSteps() -> [(Int, [JSONValue], ClientView)] {
        let play1 = [F.ev(["type": "play", "player": 1, "cards": F.cards("5S")])]
        let burn = [F.ev(["type": "play", "player": 2, "cards": F.cards("TS")]), F.ev(["type": "burn", "count": 3]),
                    F.ev(["type": "draw", "player": 2, "count": 1])]
        let play3 = [F.ev(["type": "play", "player": 1, "cards": F.cards("9H")])]
        return [(6, play1, F.view(seq: 6, hand: ["7H"], pile: ["4C", "5S"], deck: 20)),
                (7, burn, F.view(seq: 7, hand: ["7H"], pile: [], deck: 19)),
                (8, play3, F.view(seq: 8, hand: ["7H"], pile: ["9H"], deck: 19))]
    }

    struct Window { var seq: Int; var start: Double; var end: Double }

    /// Ajaa jonon kellolla `clock` (sekunteja): kunkin vaiheen alku = edellisen loppu. Palauttaa lentojen ja kaatosarjojen aikaikkunat.
    static func run(_ steps: [(Int, [JSONValue], ClientView)], reduceMotion: Bool = false) -> (windows: [Window], q: StepQueue) {
        var q = StepQueue()
        let open = F.view(seq: 5, hand: ["7H"], pile: ["4C"], deck: 21)
        q.receiveView(seq: 5, view: open, turn: TurnInfo(activeSeats: [0]))
        let epoch = Date(timeIntervalSince1970: 1_000)
        for (i, s) in steps.enumerated() {
            q.receiveEvents(seq: s.0, events: s.1)
            q.receiveView(seq: s.0, view: s.2, turn: TurnInfo(activeSeats: [0]))
            _ = i
        }
        var windows: [Window] = []
        var now = epoch
        var guardCount = 0
        while q.startNext(now: now) != nil, guardCount < 20 {
            guardCount += 1
            let step = q.current!
            let tl = StepTimeline.make(step: step, prev: q.displayed?.view.base, mySeat: 0, reduceMotion: reduceMotion, speed: q.speed)
            let t0 = now.timeIntervalSince(epoch)
            let starts = tl.flights.map(\.delay) + tl.burns.map(\.showAt)
            let ends = tl.flights.map { $0.delay + $0.duration + $0.linger } + tl.burns.map(\.endAt)
            if let lo = starts.min(), let hi = ends.max() { windows.append(Window(seq: step.seq, start: t0 + lo, end: t0 + hi)) }
            now = now.addingTimeInterval(tl.duration)
            q.finish()
        }
        return (windows, q)
    }

    @Test func flightsOfDifferentStepsNeverOverlap() {
        let r = Self.run(Self.threeBotSteps())
        #expect(r.windows.map(\.seq) == [6, 7, 8])
        for (a, b) in zip(r.windows, r.windows.dropFirst()) {
            #expect(a.end <= b.start + 1e-9, "vaihe \(a.seq) päättyy \(a.end), vaihe \(b.seq) alkaa \(b.start)")
        }
        #expect(r.q.isIdle && r.q.displayed?.seq == 8)
    }

    @Test func reduceMotionKeepsTheStepsSeparate() {
        let r = Self.run(Self.threeBotSteps(), reduceMotion: true)
        #expect(r.windows.map(\.seq) == [6, 7, 8])
        for (a, b) in zip(r.windows, r.windows.dropFirst()) { #expect(a.end <= b.start + 1e-9) }
    }

    @Test func displayedViewNeverSkipsAStep() {
        var q = StepQueue()
        q.receiveView(seq: 5, view: F.view(seq: 5, hand: [], pile: [], deck: 10), turn: TurnInfo())
        var seen: [Int] = []
        for s in Self.threeBotSteps() {
            q.receiveEvents(seq: s.0, events: s.1)
            q.receiveView(seq: s.0, view: s.2, turn: TurnInfo())
        }
        var now = Date(timeIntervalSince1970: 0)
        while q.startNext(now: now) != nil {
            // Käynnissä olevan vaiheen aikana näytetty tila on edellinen valmis vaihe (ei hyppyä seuraavaan).
            seen.append(q.displayed?.seq ?? -1)
            #expect(!q.seesLatest || q.inbox.isEmpty)
            now = now.addingTimeInterval(1)
            q.finish()
        }
        #expect(seen == [5, 6, 7])
        #expect(q.displayed?.seq == 8 && q.seesLatest)
    }

    @Test func burstOfThreeStepsRunsInCatchUpButStaysOrdered() {
        let r = Self.run(Self.threeBotSteps())
        // Kolme vaihetta jonossa: kiritila (kestot x 0,5) ja järjestys säilyy.
        var q = StepQueue()
        q.receiveView(seq: 5, view: F.view(seq: 5, hand: [], pile: [], deck: 10), turn: TurnInfo())
        for s in Self.threeBotSteps() {
            q.receiveEvents(seq: s.0, events: s.1)
            q.receiveView(seq: s.0, view: s.2, turn: TurnInfo())
        }
        _ = q.startNext(now: Date())
        #expect(q.speed == AnimTiming.catchUpFactor)
        #expect(r.windows.count == 3)
    }

    // MARK: Sopimus: asiakkaan aikajana pysyy palvelimen arvion alla

    struct Vectors: Decodable {
        struct Case: Decodable { var id: String; var game: String; var numPlayers: Int; var events: [JSONValue]; var expectedMs: Int }
        var cases: [Case]
    }

    static func vectors() throws -> Vectors {
        let url = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("KorttipeliCoreTests/Fixtures/anim-timing.json")
        return try JSONDecoder().decode(Vectors.self, from: Data(contentsOf: url))
    }

    @Test func clientTimelineStaysUnderTheSharedEstimate() throws {
        for c in try Self.vectors().cases {
            let base = BaseView(game: c.game, viewer: .spectator, numPlayers: c.numPlayers, activePlayers: [0],
                                players: (0..<c.numPlayers).map { _ in PlayerView(handCount: 4) },
                                piles: [PileView(id: "deck", label: "", cards: [], count: 20), PileView(id: "pile", label: "", cards: [], count: 0)],
                                status: "")
            let step = Step(seq: 9, events: c.events, view: ClientView(base: base, raw: .object([:])), turn: TurnInfo())
            let tl = StepTimeline.make(step: step, prev: base, mySeat: nil, reduceMotion: false)
            #expect(tl.duration * 1000 <= Double(c.expectedMs) + 100, "\(c.id): asiakas \(Int(tl.duration * 1000)) ms > arvio \(c.expectedMs) ms")
        }
    }
}
