import Testing
import Foundation
@testable import KorttipeliCore

/// Yhteiset testivektorit (shared/protocol/test/fixtures/anim-timing.json): sama kestoarvio kuin TS:n `estimateStepMs`.
@Suite("AnimTiming: yhteiset testivektorit (TS-peili)")
struct AnimTimingTests {
    struct Vectors: Decodable {
        struct Burn: Decodable { var showMs, gatherMs, gatherGapMs, flipMs, slideMs: Int }
        struct Reduced: Decodable { var flightMs, showHoldMs, burnShowMs, burnFadeMs: Int }
        struct Anim: Decodable {
            var flightMs, ownPlayMs, cardGapMs, multiPlayGapMs, stepGapMs: Int
            var showInMs, showHoldMs, showOutMs: Int
            var showScale: Double
            var trickPauseMs, collectMs, revealShowMs, revealPauseMs, shuffleMs: Int
            var burn: Burn
            var dealGapMs: Int
            var catchUpFactor: Double
            var catchUpMinFlightMs, maxBacklogSteps: Int
            var reduced: Reduced
            var maxStepMs: Int
        }
        struct Case: Decodable {
            var id: String; var game: String; var numPlayers: Int
            var events: [JSONValue]; var expectedMs: Int
        }
        var anim: Anim
        var cases: [Case]
    }

    static func load() throws -> Vectors {
        try JSONDecoder().decode(Vectors.self, from: Fixture.data("anim-timing"))
    }

    @Test func constantsMatchTheFixture() throws {
        let a = try Self.load().anim
        typealias T = AnimTiming
        #expect(T.flightMs == a.flightMs); #expect(T.ownPlayMs == a.ownPlayMs); #expect(T.cardGapMs == a.cardGapMs)
        #expect(T.multiPlayGapMs == a.multiPlayGapMs); #expect(T.stepGapMs == a.stepGapMs)
        #expect(T.showInMs == a.showInMs); #expect(T.showHoldMs == a.showHoldMs); #expect(T.showOutMs == a.showOutMs)
        #expect(T.showScale == a.showScale)
        #expect(T.trickPauseMs == a.trickPauseMs); #expect(T.collectMs == a.collectMs)
        #expect(T.revealShowMs == a.revealShowMs); #expect(T.revealPauseMs == a.revealPauseMs); #expect(T.shuffleMs == a.shuffleMs)
        #expect(T.Burn.showMs == a.burn.showMs); #expect(T.Burn.gatherMs == a.burn.gatherMs)
        #expect(T.Burn.gatherGapMs == a.burn.gatherGapMs); #expect(T.Burn.flipMs == a.burn.flipMs)
        #expect(T.Burn.slideMs == a.burn.slideMs)
        #expect(T.dealGapMs == a.dealGapMs); #expect(T.catchUpFactor == a.catchUpFactor)
        #expect(T.catchUpMinFlightMs == a.catchUpMinFlightMs); #expect(T.maxBacklogSteps == a.maxBacklogSteps)
        #expect(T.Reduced.flightMs == a.reduced.flightMs); #expect(T.Reduced.showHoldMs == a.reduced.showHoldMs)
        #expect(T.Reduced.burnShowMs == a.reduced.burnShowMs); #expect(T.Reduced.burnFadeMs == a.reduced.burnFadeMs)
        #expect(T.maxStepMs == a.maxStepMs)
    }

    @Test func allVectorsMatch() throws {
        let v = try Self.load()
        #expect(v.cases.count >= 20)
        for c in v.cases {
            #expect(AnimTiming.estimateStepMs(c.events, game: c.game, numPlayers: c.numPlayers) == c.expectedMs, "\(c.id)")
        }
    }

    @Test func burnChainTakesAtLeast3500() {
        let events: [JSONValue] = [
            .object(["type": .string("play"), "player": .int(1), "cards": .array([.string("TH")])]),
            .object(["type": .string("burn"), "player": .int(1), "count": .int(4)]),
            .object(["type": .string("draw"), "player": .int(1), "count": .int(1)]),
        ]
        #expect(AnimTiming.estimateStepMs(events, game: "paskahousu", numPlayers: 2) >= 3500)
    }
}

@Suite("dev.check-viestit")
struct DevCheckMessageTests {
    @Test func clientMessageRoundTrips() throws {
        let m = ClientMessage.devCheck(reqId: "r1", tableId: "t1", seq: 7, hand: ["5H", "TD"])
        #expect(m.type == "dev.check")
        let data = try JSONEncoder().encode(m)
        let obj = try #require(try JSONSerialization.jsonObject(with: data) as? [String: Any])
        #expect(obj["type"] as? String == "dev.check")
        #expect(obj["seq"] as? Int == 7)
        #expect(obj["hand"] as? [String] == ["5H", "TD"])
        #expect(try JSONDecoder().decode(ClientMessage.self, from: data) == m)
        #expect(m.withReqId("x").reqId == "x")
    }

    @Test func serverResultDecodes() throws {
        let ok = #"{"type":"dev.checkResult","tableId":"t1","seq":7,"match":true}"#
        #expect(try JSONDecoder().decode(ServerMessage.self, from: Data(ok.utf8))
                == .devCheckResult(tableId: "t1", seq: 7, match: true, stale: false, server: nil))
        let bad = #"{"type":"dev.checkResult","tableId":"t1","seq":8,"match":false,"server":["5H","TD"]}"#
        let m = try JSONDecoder().decode(ServerMessage.self, from: Data(bad.utf8))
        #expect(m == .devCheckResult(tableId: "t1", seq: 8, match: false, stale: false, server: ["5H", "TD"]))
        #expect(try JSONDecoder().decode(ServerMessage.self, from: JSONEncoder().encode(m)) == m)
        let stale = #"{"type":"dev.checkResult","tableId":"t1","seq":3,"match":true,"stale":true}"#
        #expect(try JSONDecoder().decode(ServerMessage.self, from: Data(stale.utf8))
                == .devCheckResult(tableId: "t1", seq: 3, match: true, stale: true, server: nil))
    }
}
