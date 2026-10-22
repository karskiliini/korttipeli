import Testing
import Foundation
import KorttipeliCore
@testable import KorttipeliUI

/// Kaatosarja (docs/kaatoanimaatiot.md luvut 2-5): alivaiheet A-G tiukasti peräkkäin, korostus, Reduce Motion ja arvio.
@Suite("Kaatosarja: BurnPlan")
struct BurnPlanTests {
    static func ev(_ o: [String: JSONValue]) -> JSONValue { .object(o) }
    static func cards(_ cs: String...) -> JSONValue { .array(cs.map { .string($0) }) }
    static func cs(_ codes: String...) -> [Card] { codes.map { Card($0)! } }
    static func sec(_ ms: Int) -> Double { Double(ms) / 1000 }

    static func make(_ events: [JSONValue], prev: [Card] = [], playEnd: Double = 0.8, reduce: Bool = false, game: String = "paskahousu") -> BurnPlan? {
        BurnPlan.make(events: events, prevPile: prev, playEnd: playEnd, reduceMotion: reduce, game: game)
    }

    @Test func tenBurnsInStrictOrder() throws {
        let events = [Self.ev(["type": "play", "player": 1, "cards": Self.cards("TS")]), Self.ev(["type": "burn", "count": 3])]
        let p = try #require(Self.make(events, prev: Self.cs("4H", "6D")))
        #expect(p.cards.compactMap { $0 }.map(\.code) == ["4H", "6D", "TS"] && p.count == 3)
        // A (lyönti) -> B -> C -> D -> E tiukasti peräkkäin; nosto alkaa vasta E:n jälkeen.
        #expect(p.showAt == 0.8)
        #expect(p.gatherAt == 0.8 + Self.sec(AnimTiming.Burn.showMs))
        #expect(abs(p.flipAt - (p.gatherAt + Self.sec(AnimTiming.Burn.gatherMs))) < 1e-9)
        #expect(abs(p.slideAt - (p.flipAt + Self.sec(AnimTiming.Burn.flipMs))) < 1e-9)
        #expect(abs(p.endAt - (p.slideAt + Self.sec(AnimTiming.Burn.slideMs))) < 1e-9)
        #expect(p.drawNotBefore == p.endAt)
        #expect(p.highlight.map(\.code) == ["TS"])
        #expect(!p.faceDownAtStart)
    }

    @Test func pileShowsCardsUntilGatherThenIsEmptyUntilEnd() throws {
        let p = try #require(Self.make([Self.ev(["type": "burn", "count": 2])], prev: Self.cs("4H", "TS"), playEnd: 0))
        #expect(p.pileShowsCards(at: 0) && p.pileShowsCards(at: p.gatherAt - 0.01))
        #expect(!p.pileShowsCards(at: p.gatherAt) && p.spriteActive(at: p.gatherAt) && p.spriteActive(at: p.endAt - 0.01))
        #expect(!p.spriteActive(at: p.endAt))
        // Ässä/kymppi ei kaada ennen laskeutumista: korostus ja banneri vasta showAt:stä.
        #expect(!p.highlighting(at: -0.1) && p.highlighting(at: 0.1) && !p.highlighting(at: p.gatherAt))
    }

    @Test func stackFlipsAndSlidesInOrderAndFadesAfterFortyPercent() throws {
        let p = try #require(Self.make([Self.ev(["type": "burn", "count": 2])], prev: Self.cs("4H", "TS"), playEnd: 0))
        #expect(p.flipProgress(at: p.flipAt - 0.001) == 0 && p.flipProgress(at: p.slideAt) == 1)
        #expect(p.slideProgress(at: p.slideAt) == 0 && p.slideProgress(at: p.endAt) == 1)
        #expect(p.opacity(at: p.slideAt + 0.4 * (p.endAt - p.slideAt) - 0.001) == 1)
        #expect(p.opacity(at: p.endAt) == 0)
        // Kokoaminen: päällimmäinen ensin, porrastus.
        #expect(p.gatherProgress(at: p.gatherAt + 0.05, card: 0) > p.gatherProgress(at: p.gatherAt + 0.05, card: 1))
        #expect(p.gatherProgress(at: p.flipAt, card: 1) == 1)
    }

    @Test func tenPulsesAtTheStartOfTheShowPhaseOnly() throws {
        let events = [Self.ev(["type": "play", "player": 1, "cards": Self.cards("TS")]), Self.ev(["type": "burn", "count": 3])]
        let p = try #require(Self.make(events, prev: Self.cs("4H", "6D")))
        #expect(p.pulseScale(at: p.showAt - 0.01) == 1 && p.pulseScale(at: p.showAt) == 1)
        let mid = p.pulseScale(at: p.showAt + BurnPlan.pulseSeconds / 2)
        #expect(abs(mid - 1.08) < 1e-9)
        #expect(p.pulseScale(at: p.showAt + BurnPlan.pulseSeconds) == 1 && p.pulseScale(at: p.gatherAt - 0.01) == 1)
        #expect(p.spreadProgress(at: p.showAt + 0.1) == 0)
        let reduced = try #require(Self.make(events, prev: Self.cs("4H", "6D"), reduce: true))
        #expect(reduced.pulseScale(at: reduced.showAt + 0.15) == 1 && reduced.pulseTicks.isEmpty)
        #expect(!reduced.highlight.isEmpty && reduced.highlighting(at: reduced.showAt + 0.01))
        #expect(p.pulseTicks.allSatisfy { $0 > p.showAt && $0 < p.showAt + BurnPlan.pulseSeconds })
    }

    @Test func fourOfAKindSlidesOutwardAndKeepsOrderInReduceMotion() throws {
        let events = [Self.ev(["type": "play", "player": 1, "cards": Self.cards("JS", "JH")]), Self.ev(["type": "burn", "count": 6])]
        let p = try #require(Self.make(events, prev: Self.cs("3C", "4D", "JC", "JD")))
        #expect(p.isFourSpread && p.pulseScale(at: p.showAt + 0.1) == 1)
        #expect(p.spreadProgress(at: p.showAt - 0.01) == 0 && p.spreadProgress(at: p.showAt) == 0)
        #expect(p.spreadProgress(at: p.showAt + BurnPlan.spreadSeconds) == 1 && p.spreadProgress(at: p.showAt + 0.1) > 0)
        #expect(p.spreadProgress(at: p.gatherAt) == 0, "liuku kuuluu vain B:hen")
        let h = BurnHighlight(pileID: "pile", cards: Set(p.highlight), ordered: p.highlight, scale: 1, spread: 1)
        let xs = p.highlight.map { h.spreadOffset(of: $0, cardWidth: 60) }
        #expect(xs == xs.sorted() && Set(xs).count == 4 && abs(xs.reduce(0, +)) < 1e-9, "neljä korttia rinnakkain, symmetrisesti keskeltä ulospäin")
        #expect(h.spreadOffset(of: Card("5D")!, cardWidth: 60) == 0)
        let r = try #require(Self.make(events, prev: Self.cs("3C", "4D", "JC", "JD"), reduce: true))
        #expect(r.spreadProgress(at: r.showAt + 0.01) == 1, "Reduce Motion: heti perillä, ei animaatiota")
        #expect(r.showAt < r.gatherAt && r.gatherAt <= r.flipAt && r.flipAt <= r.slideAt && r.slideAt < r.endAt)
    }

    @Test func fourOfAKindHighlightsTheFourTopmost() throws {
        let events = [Self.ev(["type": "play", "player": 1, "cards": Self.cards("JS", "JH")]), Self.ev(["type": "burn", "count": 6])]
        let p = try #require(Self.make(events, prev: Self.cs("3C", "4D", "JC", "JD")))
        #expect(p.highlight.map(\.code) == ["JC", "JD", "JS", "JH"])
        // Kahden kortin lyönti, joka ei täydennä neljää: korostus on lyödyt kortit.
        let two = [Self.ev(["type": "play", "player": 1, "cards": Self.cards("KS", "KH")]), Self.ev(["type": "burn", "count": 3])]
        #expect(Self.make(two, prev: Self.cs("5D"))?.highlight.map(\.code) == ["KS", "KH"])
    }

    @Test func allCardsOfTheSameHitLandBeforeHighlight() throws {
        // playEnd = viimeisen kortin laskeutuminen; B ei ala sitä ennen.
        let p = try #require(Self.make([Self.ev(["type": "burn", "count": 4])], prev: Self.cs("2C", "2D", "2H", "2S"), playEnd: 1.37))
        #expect(p.showAt == 1.37)
    }

    @Test func deckRevealedCardBurnsAfterItsFlight() throws {
        let events = [Self.ev(["type": "reveal", "player": 1, "card": "TH", "fromDeck": true]),
                      Self.ev(["type": "play", "player": 1, "cards": Self.cards("TH")]),
                      Self.ev(["type": "burn", "count": 3])]
        let p = try #require(Self.make(events, prev: Self.cs("4C", "5C")))
        // Paljastus + lyönti ovat sama kortti: pinossa vain kerran.
        #expect(p.cards.compactMap { $0 }.map(\.code) == ["4C", "5C", "TH"])
    }

    @Test func valepaskaAcceptedBurnIsFaceDownWithoutFlip() throws {
        let events = [Self.ev(["type": "accept"]), Self.ev(["type": "burn", "count": 4])]
        let p = try #require(Self.make(events, prev: Self.cs("2C")))
        #expect(p.faceDownAtStart && p.cards.allSatisfy { $0 == nil } && p.count == 4)
        #expect(p.flipAt == p.slideAt && p.flipProgress(at: 0) == 1)
        #expect(p.highlight.isEmpty)
    }

    @Test func raminaScoreBurnIsNotAPileBurn() {
        #expect(Self.make([Self.ev(["type": "burn", "player": 1, "lostScore": 5])], game: "ramina") == nil)
        #expect(Self.make([Self.ev(["type": "play", "player": 1, "cards": Self.cards("5H")])]) == nil)
    }

    @Test func reduceMotionKeepsOrderWithShorterTimes() throws {
        let events = [Self.ev(["type": "play", "player": 1, "cards": Self.cards("TS")]), Self.ev(["type": "burn", "count": 2])]
        let normal = try #require(Self.make(events, prev: Self.cs("4H")))
        let reduced = try #require(Self.make(events, prev: Self.cs("4H"), reduce: true))
        #expect(reduced.reducedMotion)
        #expect(reduced.showAt <= reduced.gatherAt && reduced.gatherAt <= reduced.flipAt && reduced.flipAt <= reduced.slideAt && reduced.slideAt <= reduced.endAt)
        #expect(reduced.gatherAt - reduced.showAt == Self.sec(AnimTiming.Reduced.burnShowMs))
        #expect(reduced.flipAt == reduced.gatherAt) // ei kokoamista
        #expect(abs(reduced.endAt - reduced.slideAt - Self.sec(AnimTiming.Reduced.burnFadeMs)) < 1e-9)
        #expect(reduced.endAt - reduced.showAt < normal.endAt - normal.showAt)
    }

    @Test func durationStaysWithinTheSharedEstimate() throws {
        for (events, game) in [
            ([Self.ev(["type": "play", "player": 1, "cards": Self.cards("TS")]), Self.ev(["type": "burn", "count": 3])], "paskahousu"),
            ([Self.ev(["type": "accept"]), Self.ev(["type": "burn", "count": 4])], "paskahousu"),
        ] {
            let p = try #require(Self.make(events, playEnd: 0, game: game))
            let burnEstimate = AnimTiming.estimateStepMs(events.filter { $0["type"]?.stringValue == "burn" || $0["type"]?.stringValue == "accept" },
                                                         game: game, numPlayers: 3)
            #expect(p.endAt * 1000 <= Double(burnEstimate) + 100)
        }
    }

    @Test func catchUpScalingKeepsOrderAndMinimumShow() throws {
        let p = try #require(Self.make([Self.ev(["type": "burn", "count": 2])], prev: Self.cs("4H", "TS"), playEnd: 0))
        let q = p.scaled(by: AnimTiming.catchUpFactor)
        #expect(q.endAt < p.endAt && q.showAt <= q.gatherAt && q.gatherAt <= q.flipAt && q.flipAt <= q.slideAt && q.slideAt <= q.endAt)
        #expect(q.gatherAt - q.showAt >= 0.2)
    }

    @Test func demoScenarioNamesCoverTheBurnChapter() {
        #if DEBUG
        #expect(DemoLaunch.burnScenarios.count == 11)
        #expect(Set(DemoLaunch.burnScenarios).count == 11)
        #expect(DemoLaunch.burnScenarios.contains("paskahousu-burnace") && DemoLaunch.burnScenarios.contains("seiskanvaihto-reshuffle"))
        #expect(DemoLaunch.scenario(arguments: ["-demoScenario", "paskahousu-bot-burn"]) == "paskahousu-bot-burn")
        #endif
    }

    /// Liukusuunta ei riipu kaatajan paikasta: sama pino ja kaatopakka antavat saman vektorin kaikilla kaatajilla.
    @Test func slideVectorIndependentOfBurner() throws {
        let pile = CGRect(x: 100, y: 100, width: 40, height: 56)
        let discard = FlightAnchors.discardPile(center: CGRect(x: 80, y: 100, width: 200, height: 120), canvas: CGSize(width: 400, height: 300), cardWidth: 40)
        var vectors: Set<String> = []
        for burner in 0..<4 {
            let events = [Self.ev(["type": "play", "player": .int(burner), "cards": Self.cards("TS")]), Self.ev(["type": "burn", "count": 2])]
            _ = try #require(Self.make(events, prev: Self.cs("4H")))
            let v = BurnPlan.slideVector(pile: pile, discard: discard)
            vectors.insert("\(v.dx),\(v.dy)")
        }
        #expect(vectors.count == 1)
        #expect(BurnPlan.slideVector(pile: pile, discard: discard).dx > 0)
    }
}
