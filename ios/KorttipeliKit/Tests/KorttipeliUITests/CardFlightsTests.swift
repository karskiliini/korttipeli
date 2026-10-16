import Testing
import Foundation
import KorttipeliCore
@testable import KorttipeliUI

private func ev(_ pairs: KeyValuePairs<String, JSONValue>) -> JSONValue {
    var o: [String: JSONValue] = [:]
    for (k, v) in pairs { o[k] = v }
    return .object(o)
}
private func cards(_ cs: String...) -> JSONValue { .array(cs.map { .string($0) }) }
private func ctx(_ game: String, me: Int? = 0, n: Int = 2, piles: [String]) -> FlightContext {
    FlightContext(game: game, mySeat: me, numPlayers: n, pileIDs: Set(piles))
}
private func plan(_ events: [JSONValue], _ c: FlightContext) -> [CardFlight] {
    FlightPlanner.flights(for: events, context: c, reduceMotion: false)
}
private func capture(_ hand: String, _ take: [String]) -> LabeledMove {
    LabeledMove(move: ev(["type": "capture", "cards": cards(hand), "take": .array(take.map { .string($0) })]), label: "Ota")
}
private func trailMove(_ c: String) -> LabeledMove { LabeledMove(move: ev(["type": "trail", "cards": cards(c)]), label: "Lyö pöytään") }

@Suite("Kasino: ottokombinaatiot")
struct CaptureChoiceTests {
    let moves = [capture("7H", ["3C", "4D"]), capture("7H", ["7S"]), capture("9H", ["9C"]), trailMove("7H"), trailMove("9H")]

    @Test func optionsBuiltFromSelectedCard() {
        let o = CaptureChoice.options(for: Card("7H")!, in: moves)
        #expect(o.count == 2)
        #expect(o[0].take == [Card("3C")!, Card("4D")!])
        #expect(o[1].take == [Card("7S")!])
        #expect(CaptureChoice.options(for: Card("9H")!, in: moves).count == 1)
        #expect(CaptureChoice.options(for: Card("2H")!, in: moves).isEmpty)
    }

    @Test func optionReadsGroupsAndMokkiBadgeFromEngineDetails() {
        let detailed = LabeledMove(
            move: ev(["type": "capture", "cards": cards("JH"), "take": cards("6H", "5D", "JS", "7C", "4D")]),
            label: "Ota",
            details: [
                "captureGroups": .array([cards("JS"), cards("6H", "5D"), cards("7C", "4D")]),
                "captureValue": 11,
                "mokki": true,
            ]
        )
        let option = CaptureChoice.options(for: Card("JH")!, in: [detailed])[0]
        #expect(option.mokki)
        #expect(option.groups == [[Card("JS")!], [Card("6H")!, Card("5D")!], [Card("7C")!, Card("4D")!]])
        #expect(option.groupLabel(finnish: false) == "J · 6+5 · 7+4")
        #expect(option.groupLabel(finnish: true) == "11 · 6+5 · 7+4")
    }

    @Test func mokkiEventStartsTableBanner() {
        #expect(SweepLogic.hasSweep([ev(["type": "capture"]), ev(["type": "mokki", "player": 0])]))
        #expect(!SweepLogic.hasSweep([ev(["type": "capture"])]))
    }

    @Test func chooserWhenAnyCaptureOption() {
        #expect(CaptureChoice.isActive(CaptureChoice.options(for: Card("7H")!, in: moves), hasTrail: true))
        #expect(CaptureChoice.isActive(CaptureChoice.options(for: Card("9H")!, in: moves), hasTrail: true))
        #expect(CaptureChoice.isActive(CaptureChoice.options(for: Card("9H")!, in: moves), hasTrail: false))
        #expect(!CaptureChoice.isActive(CaptureChoice.options(for: Card("2H")!, in: moves), hasTrail: false))
        #expect(CaptureChoice.supports(game: "kasino") && CaptureChoice.supports(game: "laistokasino"))
        #expect(!CaptureChoice.supports(game: "paskahousu"))
    }

    @Test func trailStaysSelectable() {
        let shown = MoveSelection.matching(moves, selected: [Card("7H")!])
        let rest = CaptureChoice.withoutCaptures(shown)
        #expect(rest.map { $0.move["type"]?.stringValue } == ["trail"])
    }

    @Test func doubleTapTrailsUnlessCombinationChosen() {
        let card = Card("7H")!
        let o = CaptureChoice.options(for: card, in: moves)
        // Ei valittua yhdistelmää: lyönti pöytään, ei koskaan ottoa.
        #expect(CaptureChoice.doubleTapMove(for: card, preview: nil, in: moves)?.move["type"]?.stringValue == "trail")
        // Valittu yhdistelmä: sen siirto.
        #expect(CaptureChoice.doubleTapMove(for: card, preview: o[1], in: moves)?.move["type"]?.stringValue == "capture")
        // Esikatselu toiselle kortille ei vaikuta.
        let other = CaptureChoice.options(for: Card("9H")!, in: moves)[0]
        #expect(CaptureChoice.doubleTapMove(for: card, preview: other, in: moves)?.move["type"]?.stringValue == "trail")
        // Jos trail ei ole laillinen ja ottoja on useita: valinta vaaditaan.
        let onlyCapture = [capture("7H", ["3C", "4D"]), capture("7H", ["7S"])]
        #expect(CaptureChoice.doubleTapMove(for: card, preview: nil, in: onlyCapture) == nil)
        // Yksi pakollinen otto tehdään suoraan.
        let forced = [capture("7H", ["3C", "4D"])]
        #expect(CaptureChoice.automaticMove(for: card, in: forced) == forced[0])
        #expect(CaptureChoice.doubleTapMove(for: card, preview: nil, in: forced) == forced[0])
    }

    @Test func singleCaptureStillAllowsTrail() {
        let card = Card("7H")!
        let one = [capture("7H", ["7S"]), trailMove("7H")]
        #expect(CaptureChoice.isActive(CaptureChoice.options(for: card, in: one), hasTrail: true))
        // Otto ei ole pakollinen: tuplanapautus lyö pöytään.
        let shown = MoveSelection.matching(one, selected: [card])
        #expect(shown.count == 2 && shown.contains { $0.move["type"]?.stringValue == "trail" })
        #expect(CaptureChoice.doubleTapMove(for: card, preview: nil, in: one)?.move["type"]?.stringValue == "trail")
    }

    @Test func handSelectionIsSingleInCasino() {
        #expect(MoveSelection.toggledSelection([], index: 1, singleSelect: true) == [1])
        #expect(MoveSelection.toggledSelection([1], index: 3, singleSelect: true) == [3])
        #expect(MoveSelection.toggledSelection([3], index: 3, singleSelect: true) == [])
        #expect(MoveSelection.toggledSelection([1], index: 3, singleSelect: false) == [1, 3])
    }

    @Test func hoverShowsOptionsWithoutSelection() {
        let a = Card("7H")!, b = Card("9H")!
        #expect(CaptureChoice.optionCard(selected: [], hovered: a) == a)
        #expect(CaptureChoice.optionCard(selected: [b], hovered: a) == b)
        #expect(CaptureChoice.optionCard(selected: [a, b], hovered: a) == nil)
        #expect(CaptureChoice.optionCard(selected: [], hovered: nil) == nil)
    }

    @Test func highlightsTakenAndDimsRest() {
        let o = CaptureChoice.options(for: Card("7H")!, in: moves)
        #expect(CaptureChoice.mark(Card("3C")!, preview: o[0]) == .taken)
        #expect(CaptureChoice.mark(Card("7S")!, preview: o[0]) == .left)
        #expect(CaptureChoice.mark(Card("7S")!, preview: o[1]) == .taken)
        #expect(CaptureChoice.mark(Card("3C")!, preview: nil) == nil)
        #expect(CaptureChoice.affects(pileID: "table") && CaptureChoice.affects(pileID: "build-1"))
        #expect(!CaptureChoice.affects(pileID: "deck") && !CaptureChoice.affects(pileID: "taken-0"))
    }
}

@Suite("Lentävät kortit: tapahtuma -> lentosuunnitelma")
struct CardFlightPlanTests {
    let kasino = ctx("kasino", piles: ["table", "deck", "taken-0", "taken-1", "build-1"])

    @Test func kasinoCaptureShowsPlayedCardGroupsAndCollection() {
        let groups: JSONValue = .array([cards("4S", "5D"), cards("9D")])
        let f = plan([ev([
            "type": "capture", "player": 1, "card": "9H", "take": cards("4S", "5D", "9D"),
            "captureGroups": groups, "captureValue": 9,
        ])], kasino)
        #expect(f.map(\.capturePhase) == [.played, .group, .group, .group, .collect, .collect, .collect, .collect])
        #expect(f[0].from == .seat(1) && f[0].to == .center && f[0].card == Card("9H"))
        #expect(f[1].from == .pile("table") && f[1].to == .center && f[1].card == Card("4S"))
        #expect(f[1].cue == "4+5 = 9" && f[3].cue == "9 = 9")
        #expect(f.suffix(4).allSatisfy { $0.to == .pile("taken-1") })
        #expect(Set(f.filter { $0.capturePhase == .collect }.map(\.delay)).count == 1)
        #expect(f.map { $0.delay + $0.duration + $0.linger }.max()! <= 3.0)
    }

    @Test func ownCaptureIsFasterAndLegacyEventUsesOneGroup() {
        let own = plan([ev(["type": "capture", "player": 0, "card": "5H", "take": cards("2S", "3D")])], kasino)
        let opponent = plan([ev(["type": "capture", "player": 1, "card": "5H", "take": cards("5S"), "captureGroups": .array([cards("5S")]), "captureValue": 5])], kasino)
        #expect(own.first?.duration ?? 99 < opponent.first?.duration ?? 0)
        #expect(own.filter { $0.capturePhase == .group }.map(\.card) == [Card("2S"), Card("3D")])
        #expect(own.first { $0.capturePhase == .group }?.cue == "2+3 = 5")
    }

    @Test func kasinoTrailBuildDrawDealSweep() {
        let trail = plan([ev(["type": "trail", "player": 0, "card": "5S"])], kasino)
        #expect(trail.first?.from == .seat(0) && trail.first?.to == .pile("table"))
        let build = plan([ev(["type": "build", "player": 1, "card": "5S", "take": cards("2C"), "value": 7])], kasino)
        #expect(build.map(\.to) == [.pile("build-1"), .pile("build-1")])
        let draw = plan([ev(["type": "draw", "player": 0, "card": "AS", "visibleTo": .array([0])])], kasino)
        #expect(draw.first?.from == .pile("deck") && draw.first?.to == .seat(0) && draw.first?.card == Card("AS"))
        let deal = plan([ev(["type": "dealHand", "player": 1, "cards": cards("2C", "3C"), "visibleTo": .array([1])])], kasino)
        #expect(deal.count == 2 && deal.allSatisfy { $0.card == nil }) // toisen pelaajan käsi: selkäpuoli
        let sweep = plan([ev(["type": "sweepRest", "player": 0, "cards": cards("2C")])], kasino)
        #expect(sweep.first?.from == .pile("table") && sweep.first?.to == .pile("taken-0"))
        let newDeal = plan([ev(["type": "newDeal", "table": cards("2C", "3C", "4C", "5C"), "deckCount": 40])], kasino)
        #expect(newDeal.count == 4 && newDeal.allSatisfy { $0.from == .pile("deck") && $0.to == .pile("table") })
    }

    @Test func partnershipUsesTeamTakenPile() {
        let c = ctx("laistokasino", n: 4, piles: ["table", "deck", "taken-0", "taken-1"])
        let f = plan([ev(["type": "capture", "player": 3, "card": "7H", "take": cards("7S"), "captureGroups": .array([cards("7S")]), "captureValue": 7])], c)
        #expect(f.last?.to == .pile("taken-1"))
    }

    @Test func paskahousuEvents() {
        let c = ctx("paskahousu", piles: ["deck", "pile", "removed", "table-0", "hidden-0"])
        #expect(plan([ev(["type": "play", "player": 1, "cards": cards("5S", "5H")])], c).map(\.to) == [.pile("pile"), .pile("pile")])
        let faceDown = plan([ev(["type": "play", "player": 1, "count": 2, "faceDown": true])], c)
        #expect(faceDown.count == 2 && faceDown.allSatisfy { $0.card == nil && $0.from == .seat(1) })
        let pick = plan([ev(["type": "pickUp", "player": 1, "count": 4])], c)
        #expect(pick.count == 4 && pick.allSatisfy { $0.from == .pile("pile") && $0.to == .seat(1) && $0.card == nil })
        // Poistopakka on piilossa: kaato lentää pinosta poistoon selkäpuoli ylöspäin.
        let burn = plan([ev(["type": "burn", "player": 0, "count": 5])], c)
        #expect(burn.count == 5 && burn.allSatisfy { $0.card == nil && $0.from == .pile("pile") && $0.to == .pile("removed") })
        #expect(plan([ev(["type": "starter", "player": 1, "card": "2H"])], c).isEmpty)
        let swap = plan([ev(["type": "swap", "player": 0, "cards": cards("2S", "KH")])], c)
        #expect(swap.map(\.to) == [.pile("table-0"), .seat(0)])
        let hidden = plan([ev(["type": "reveal", "player": 0, "card": "4D", "hidden": true])], c)
        #expect(hidden.first?.from == .pile("hidden-0") && hidden.first?.to == .pile("pile"))
    }

    @Test func burnAndFollowingPlayRunInEventOrder() {
        let c = ctx("paskahousu", piles: ["deck", "pile", "removed"])
        let f = plan([
            ev(["type": "play", "player": 0, "cards": cards("TH")]),
            ev(["type": "burn", "player": 0, "count": 2]),
            ev(["type": "play", "player": 0, "cards": cards("4H")]),
        ], c)
        let first = f.first { $0.card == Card("TH")! }!
        let burn = f.first { $0.to == .pile("removed") }!
        let after = f.first { $0.card == Card("4H")! }!
        #expect(burn.delay >= first.delay + FlightPlanner.flightTime)
        #expect(after.delay >= burn.delay + FlightPlanner.flightTime)
    }

    @Test func initialDealMovesFiveBacksBeforeHands() {
        let view = BaseView(
            game: "paskahousu", viewer: .seat(0), numPlayers: 2, phase: "playing", result: nil,
            activePlayers: [0], players: [PlayerView(handCount: 5), PlayerView(handCount: 5)],
            piles: [PileView(id: "deck", label: "", cards: [], count: 37), PileView(id: "removed", label: "", cards: [], count: 5)], status: ""
        )
        let b = FlightPlanner.initialDealBatch(id: 1, view: view, game: "paskahousu", reduceMotion: false)!
        let removed = b.flights.filter { $0.to == .pile("removed") }
        let dealt = b.flights.filter { if case .seat = $0.to { true } else { false } }
        #expect(removed.count == 5 && dealt.count == 10)
        #expect(dealt.map(\.delay).min()! > removed.map { $0.delay + FlightPlanner.flightTime }.max()!)
    }

    @Test func drawPublicAndPrivateAreNotDoubled() {
        let c = ctx("paskahousu", piles: ["deck", "pile"])
        let mine = plan([ev(["type": "draw", "player": 0, "count": 2]), ev(["type": "drawn", "player": 0, "cards": cards("2S", "3S"), "visibleTo": .array([0])])], c)
        #expect(mine.count == 2 && mine.allSatisfy { $0.card != nil })
        let theirs = plan([ev(["type": "draw", "player": 1, "count": 2])], c)
        #expect(theirs.count == 2 && theirs.allSatisfy { $0.card == nil && $0.to == .seat(1) })
    }

    @Test func privateEventsNeverRevealToOthers() {
        let c = ctx("paskahousu", me: 1, piles: ["deck", "pile"])
        let f = plan([ev(["type": "drawn", "player": 0, "cards": cards("2S"), "visibleTo": .array([0])])], c)
        #expect(f.allSatisfy { $0.card == nil })
        let spectator = ctx("kasino", me: nil, piles: ["deck", "table"])
        #expect(plan([ev(["type": "draw", "player": 0, "card": "AS", "visibleTo": .array([0])])], spectator).allSatisfy { $0.card == nil })
    }

    @Test func raminaEvents() {
        let c = ctx("ramina", n: 3, piles: ["stock", "trick", "won", "discards"])
        #expect(plan([ev(["type": "play", "player": 1, "card": "KS"])], c).first?.to == .pile("trick"))
        #expect(plan([ev(["type": "trickWon", "player": 0, "card": "KS", "score": 1])], c).first?.to == .pile("won"))
        #expect(plan([ev(["type": "trickWon", "player": 2, "card": "KS", "score": 1])], c).first?.to == .seat(2))
        let ex = plan([ev(["type": "exchange", "player": 1, "count": 2]), ev(["type": "exchange", "player": 0, "cards": cards("2S")])], c)
        #expect(ex.count == 2 && ex.allSatisfy { $0.to == .pile("discards") && $0.card == nil })
        #expect(plan([ev(["type": "takeTrump", "player": 1, "card": "9H"])], c).first?.from == .pile("stock"))
        #expect(plan([ev(["type": "deal", "dealer": 0, "deal": 1])], c).count == 3)
    }

    @Test func ristikontraEvents() {
        let c = ctx("ristikontra", n: 4, piles: ["deck", "trick", "won0", "won1"])
        #expect(plan([ev(["type": "play", "player": 2, "card": "KS", "fromDeck": true])], c).first?.from == .pile("deck"))
        let won = plan([ev(["type": "trickWon", "player": 1, "team": 1, "cards": cards("2S", "3S", "4S", "5S"), "points": 0])], c)
        #expect(won.count == 4 && won.allSatisfy { $0.from == .pile("trick") && $0.to == .pile("won1") })
        let draw = plan([ev(["type": "drawCount", "player": 1, "count": 1]), ev(["type": "draw", "player": 1, "cards": cards("2S"), "visibleTo": .array([1])])], c)
        #expect(draw.count == 1)
        #expect(plan([ev(["type": "redKingRejected", "player": 1, "card": "KD"])], c).isEmpty)
    }

    @Test func ristiseiskaEvents() {
        let c = ctx("ristiseiska", n: 3, piles: ["row-S", "row-H", "row-D", "row-C"])
        #expect(plan([ev(["type": "play", "player": 1, "card": "7H"])], c).first?.to == .pile("row-H"))
        let give = plan([ev(["type": "give", "player": 0, "to": 1])], c)
        #expect(give.first?.from == .seat(0) && give.first?.to == .seat(1) && give.first?.card == nil)
        let take = plan([ev(["type": "takeCard", "player": 0, "from": 2, "card": "4S", "visibleTo": .array([0, 2])])], c)
        #expect(take.first?.from == .seat(2) && take.first?.to == .seat(0) && take.first?.card == Card("4S"))
    }

    @Test func seiskanvaihtoEvents() {
        let c = ctx("seiskanvaihto", piles: ["stock", "discard"])
        #expect(plan([ev(["type": "play", "player": 1, "cards": cards("7S", "7H")])], c).count == 2)
        #expect(plan([ev(["type": "play", "player": 1, "cards": cards("7S")])], c).first?.to == .pile("discard"))
        #expect(plan([ev(["type": "draw", "player": 1, "count": 3])], c).count == 3)
        #expect(plan([ev(["type": "lappuPenalty", "player": 1, "count": 3])], c).count == 3)
        #expect(plan([ev(["type": "reshuffle", "count": 20])], c).first?.to == .pile("stock"))
    }

    @Test func marjapussiEvents() {
        let c = ctx("marjapussi", n: 4, piles: ["trick", "devil", "taken0", "taken1"])
        #expect(plan([ev(["type": "play", "player": 3, "card": "AH"])], c).first?.to == .pile("trick"))
        let trick = plan([ev(["type": "trick", "winner": 3, "cards": cards("AH", "2H", "3H", "4H")])], c)
        #expect(trick.count == 4 && trick.allSatisfy { $0.to == .pile("taken1") })
    }

    @Test func batchStaggersEventsAndLimitsCards() {
        let c = ctx("paskahousu", piles: ["deck", "pile"])
        let f = plan([ev(["type": "play", "player": 1, "cards": cards("5S")]), ev(["type": "pickUp", "player": 0, "count": 30])], c)
        #expect(f.count == 1 + FlightPlanner.maxCardsPerEvent)
        #expect(f[1].delay >= FlightPlanner.eventGap)
        #expect(Set(f.map(\.id)).count == f.count)
        let b = FlightPlanner.batch(id: 1, events: [ev(["type": "play", "player": 1, "cards": cards("5S")])], context: c, reduceMotion: false)
        #expect(b != nil && b!.duration > FlightPlanner.flightTime)
    }

    @Test func destinationCardsHiddenUntilLanded() {
        let c = ctx("kasino", piles: ["table", "deck", "taken-0"])
        let b = FlightPlanner.batch(id: 7, events: [ev(["type": "trail", "player": 1, "card": "5S"]), ev(["type": "draw", "player": 0, "card": "AS", "visibleTo": .array([0])])],
                                    context: c, reduceMotion: false)!
        let h = HiddenArrivals.make(batches: [b], landed: [], mySeat: 0)
        #expect(h.isHidden(Card("5S")!, in: "table") && h.isHidden(Card("AS")!, in: "hand"))
        #expect(!h.isHidden(Card("5S")!, in: "hand"))
        let after = HiddenArrivals.make(batches: [b], landed: [HiddenArrivals.landedKey(7, 0)], mySeat: 0)
        #expect(!after.isHidden(Card("5S")!, in: "table") && after.isHidden(Card("AS")!, in: "hand"))
        // Selkäpuoliset (piilotieto) eivät piilota mitään.
        let back = FlightPlanner.batch(id: 8, events: [ev(["type": "draw", "player": 1, "count": 1])], context: c, reduceMotion: false)!
        #expect(HiddenArrivals.make(batches: [back], landed: [], mySeat: 0).cards.isEmpty)
    }

    @Test func sourceUsesPreviousLayoutBrieflyAfterChange() {
        let r = FlightRects()
        let t0 = Date()
        r.update(["pile:table": CGRect(x: 0, y: 0, width: 100, height: 100)], now: t0)
        r.update(["pile:table": CGRect(x: 0, y: 0, width: 200, height: 100)], now: t0.addingTimeInterval(1))
        #expect(r.source("pile:table", now: t0.addingTimeInterval(1.1))?.width == 100) // edellinen asettelu
        #expect(r.source("pile:table", now: t0.addingTimeInterval(2))?.width == 200)   // muisti vanhentunut
        #expect(r.target("pile:table")?.width == 200)
    }

    @Test func reduceMotionKeepsShortCaptureButDisablesOtherFlights() {
        let e = [ev(["type": "capture", "player": 1, "card": "7H", "take": cards("3C")])]
        let reduced = FlightPlanner.flights(for: e, context: kasino, reduceMotion: true)
        #expect(!reduced.isEmpty && reduced.allSatisfy { $0.duration <= 0.12 })
        #expect(FlightPlanner.batch(id: 1, events: e, context: kasino, reduceMotion: true) != nil)
        #expect(FlightPlanner.flights(for: [ev(["type": "trail", "player": 1, "card": "7H"])], context: kasino, reduceMotion: true).isEmpty)
    }

    @Test func staticEventsHaveNoFlights() {
        let c = ctx("kasino", piles: ["table", "deck"])
        for t in ["gameEnd", "dealScore", "mokki", "dealMore", "redKingRejected", "pass", "win"] {
            #expect(plan([ev(["type": .string(t), "player": 0])], c).isEmpty, "\(t)")
        }
    }

    /// Kaikki enginen tapahtumatyypit (8 peliä) on luokiteltu: joko animoitu tai tietoisesti liikkeetön.
    @Test func everyEngineEventTypeIsClassified() {
        let engineTypes: [String: [String]] = [
            "kasino": ["build", "buildIncrease", "capture", "dealHand", "dealMore", "dealScore", "draw", "gameEnd", "mokki", "newDeal", "sweepRest", "trail"],
            "laistokasino": ["capture", "dealHand", "dealMore", "gameEnd", "mokki", "newRound", "roundScore", "sweepRest", "trail", "draw"],
            "marjapussi": ["answer", "ask", "deal", "declare", "hand", "play", "trick"],
            "paskahousu": ["accept", "burn", "challenge", "deadPile", "draw", "drawn", "out", "pickUp", "play", "ready", "reveal", "starter", "swap", "tryDeck"],
            "ramina": ["burn", "chip", "deal", "decision", "draw", "exchange", "lonePlayer", "play", "rest", "takeTrump", "trickWon", "trump", "voidDeal", "win"],
            "ristikontra": ["draw", "drawCount", "gameOver", "play", "redKingRejected", "trickWon"],
            "ristiseiska": ["aceEnd", "ask", "continue", "give", "giveCard", "pass", "play", "pledge", "take", "takeCard", "win"],
            "seiskanvaihto": ["draw", "drawn", "finish", "lappu", "lappuPenalty", "pass", "play", "reshuffle", "reverse", "seven"],
        ]
        #expect(engineTypes.count == 8)
        for (game, types) in engineTypes {
            for t in types {
                #expect(FlightPlanner.animatedTypes.contains(t) || FlightPlanner.staticTypes.contains(t), "\(game): \(t)")
            }
        }
    }
}


@Suite("Paskahousu: pakan ja piilokortin paljastus")
struct DeckRevealFlightTests {
    let c = ctx("paskahousu", piles: ["deck", "pile", "hidden-0"])

    @Test func deckRevealFlipsFromDeckAndPlayIsDeduped() {
        let fs = plan([
            ev(["type": "reveal", "player": 0, "card": "9H", "fromDeck": true]),
            ev(["type": "play", "player": 0, "cards": cards("9H")]),
        ], c)
        #expect(fs.count == 1)
        #expect(fs[0].from == .pile("deck") && fs[0].to == .pile("pile"))
        #expect(fs[0].flip && fs[0].card == Card("9H"))
    }

    @Test func deckRevealWithBurnKeepsBurn() {
        let fs = plan([
            ev(["type": "reveal", "player": 1, "card": "TH", "fromDeck": true]),
            ev(["type": "play", "player": 1, "cards": cards("TH")]),
            ev(["type": "burn", "player": 1, "count": 3]),
        ], c)
        #expect(fs.count == 4)
        #expect(fs[0].flip && fs[0].from == .pile("deck"))
        #expect(fs.dropFirst().allSatisfy { !$0.flip })
    }

    @Test func deckRevealThenPickUpIncludesRevealedCardFaceUp() {
        let fs = plan([
            ev(["type": "reveal", "player": 0, "card": "3C", "fromDeck": true]),
            ev(["type": "pickUp", "player": 0, "count": 3]),
        ], c)
        #expect(fs.count == 4)
        #expect(fs[0].flip && fs[0].to == .pile("pile"))
        let pick = Array(fs.dropFirst())
        #expect(pick.allSatisfy { $0.from == .pile("pile") && $0.to == .seat(0) && !$0.flip })
        #expect(pick.map(\.card) == [Card("3C"), nil, nil])
    }

    @Test func hiddenRevealFlipsAndDedupesPlay() {
        let fs = plan([
            ev(["type": "reveal", "player": 0, "card": "4D", "hidden": true]),
            ev(["type": "play", "player": 0, "cards": cards("4D")]),
        ], c)
        #expect(fs.count == 1)
        #expect(fs[0].from == .pile("hidden-0") && fs[0].to == .pile("pile") && fs[0].flip)
    }

    @Test func playOfOtherPlayerOrCardIsNotDeduped() {
        let fs = plan([
            ev(["type": "reveal", "player": 0, "card": "9H", "fromDeck": true]),
            ev(["type": "play", "player": 1, "cards": cards("9H")]),
            ev(["type": "play", "player": 0, "cards": cards("5S")]),
        ], c)
        #expect(fs.count == 3)
    }

    @Test func plainPlayIsNotFlipped() {
        #expect(plan([ev(["type": "play", "player": 0, "cards": cards("9H")])], c).allSatisfy { !$0.flip })
    }

    @Test func reduceMotionDisablesRevealFlights() {
        let e = [ev(["type": "reveal", "player": 0, "card": "9H", "fromDeck": true])]
        #expect(FlightPlanner.flights(for: e, context: c, reduceMotion: true).isEmpty)
    }

    @Test func pickUpWaitsForRevealToLandOnPile() {
        let fs = plan([
            ev(["type": "reveal", "player": 0, "card": "3C", "fromDeck": true]),
            ev(["type": "pickUp", "player": 0, "count": 3]),
        ], c)
        let landed = fs[0].delay + FlightPlanner.flightTime
        #expect(fs.dropFirst().allSatisfy { $0.delay >= landed + FlightPlanner.revealPause })
    }

    @Test func hiddenRevealThenPickUpAlsoWaits() {
        let fs = plan([
            ev(["type": "reveal", "player": 0, "card": "4D", "hidden": true]),
            ev(["type": "pickUp", "player": 0, "count": 3]),
        ], c)
        #expect(fs[0].flip && fs[0].from == .pile("hidden-0"))
        #expect(fs[1].delay >= FlightPlanner.flightTime + FlightPlanner.revealPause)
    }

    @Test func revealHoldKeepsOldPileUntilPickUpFlight() {
        let events = [
            ev(["type": "reveal", "player": 0, "card": "3C", "fromDeck": true]),
            ev(["type": "pickUp", "player": 0, "count": 3]),
        ]
        let batch = FlightPlanner.batch(id: 1, events: events, context: c, reduceMotion: false)!
        let known = [Card("7H")!, Card("QH")!]
        let hold = RevealHold.make(events: events, knownPile: known, batch: batch)
        #expect(hold?.cards == known && hold?.revealed == Card("3C"))
        #expect(hold?.release == batch.flights[1].delay)
        let shown = RevealHold.displayed(PileView(id: "pile", label: "Pino"), hold: hold)
        #expect(shown.cards == ["7H", "QH", "3C"] && shown.count == 3)
        let other = PileView(id: "deck", label: "Pakka", count: 5)
        #expect(RevealHold.displayed(other, hold: hold) == other)
        #expect(RevealHold.displayed(PileView(id: "pile", label: "Pino"), hold: nil).count == 0)
    }

    @Test func noRevealHoldWhenCardPlays() {
        let events = [
            ev(["type": "reveal", "player": 0, "card": "9H", "fromDeck": true]),
            ev(["type": "play", "player": 0, "cards": cards("9H")]),
        ]
        let batch = FlightPlanner.batch(id: 1, events: events, context: c, reduceMotion: false)!
        #expect(RevealHold.make(events: events, knownPile: [Card("5S")!], batch: batch) == nil)
    }
}
