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
/// Lyöntinäytön jälkeiset (pöytään laskeutuvat) lennot: ilman lyöjän paikalle lentävää ensimmäistä vaihetta.
private func landings(_ fs: [CardFlight]) -> [CardFlight] {
    fs.filter { if case .seatShow = $0.to { false } else { true } }
}
private func pileCard(_ code: String, _ pile: String) -> FlightEndpoint { .card(Card(code)!, .pile(pile)) }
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
        #expect(f[1].from == pileCard("4S", "table") && f[1].to == .center && f[1].card == Card("4S"))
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
        #expect(landings(trail).first?.to == pileCard("5S", "table"))
        let build = plan([ev(["type": "build", "player": 1, "card": "5S", "take": cards("2C"), "value": 7])], kasino)
        #expect(build.map(\.to) == [.pile("build-1"), .pile("build-1")])
        #expect(build.last?.from == pileCard("2C", "table"))
        let draw = plan([ev(["type": "draw", "player": 0, "card": "AS", "visibleTo": .array([0])])], kasino)
        #expect(draw.first?.from == .pile("deck") && draw.first?.to == .seat(0) && draw.first?.card == Card("AS"))
        let deal = plan([ev(["type": "dealHand", "player": 1, "cards": cards("2C", "3C"), "visibleTo": .array([1])])], kasino)
        #expect(deal.count == 2 && deal.allSatisfy { $0.card == nil }) // toisen pelaajan käsi: selkäpuoli
        let sweep = plan([ev(["type": "sweepRest", "player": 0, "cards": cards("2C")])], kasino)
        #expect(sweep.first?.from == pileCard("2C", "table") && sweep.first?.to == .pile("taken-0"))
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
        #expect(landings(plan([ev(["type": "play", "player": 1, "cards": cards("5S", "5H")])], c)).map(\.to)
                == [pileCard("5S", "pile"), pileCard("5H", "pile")])
        let faceDown = plan([ev(["type": "play", "player": 1, "count": 2, "faceDown": true])], c)
        #expect(faceDown.count == 4 && faceDown.allSatisfy { $0.card == nil } && faceDown.prefix(2).allSatisfy { $0.from == .seat(1) })
        let pick = plan([ev(["type": "pickUp", "player": 1, "count": 4])], c)
        #expect(pick.count == 4 && pick.allSatisfy { $0.from == .pile("pile") && $0.to == .seat(1) && $0.card == nil })
        // Poistopakkaa ei ole: kaato ei ole korttilento vaan kaatosarja (BurnPlan, selkäpuolet = tuntemattomat kortit).
        let burn = FlightPlanner.plan(events: [ev(["type": "burn", "player": 0, "count": 5])], context: c, reduceMotion: false)
        #expect(burn.flights.isEmpty && burn.burns.count == 1 && burn.burns[0].count == 5 && burn.burns[0].cards.allSatisfy { $0 == nil })
        #expect(plan([ev(["type": "starter", "player": 1, "card": "2H"])], c).isEmpty)
        let swap = plan([ev(["type": "swap", "player": 0, "cards": cards("2S", "KH")])], c)
        #expect(swap.map(\.to) == [.pile("table-0"), .seat(0)])
        let hidden = plan([ev(["type": "reveal", "player": 0, "card": "4D", "hidden": true])], c)
        #expect(hidden.first?.from == .pile("hidden-0") && hidden.first?.to == .pile("pile"))
    }

    @Test func burnAndFollowingPlayRunInEventOrder() {
        let c = ctx("paskahousu", piles: ["deck", "pile", "removed"])
        let r = FlightPlanner.plan(events: [
            ev(["type": "play", "player": 0, "cards": cards("TH")]),
            ev(["type": "burn", "player": 0, "count": 2]),
            ev(["type": "play", "player": 0, "cards": cards("4H")]),
        ], context: c, reduceMotion: false)
        let first = r.flights.first { $0.card == Card("TH")! }!
        let after = r.flights.first { $0.card == Card("4H")! }!
        let burn = r.burns[0]
        #expect(burn.showAt >= first.delay + first.duration + first.linger - 1e-9)
        #expect(after.delay >= burn.endAt - 1e-9)
    }

    @Test func initialDealMovesFiveBacksBeforeHands() {
        let view = BaseView(
            game: "paskahousu", viewer: .seat(0), numPlayers: 2, phase: "playing", result: nil,
            activePlayers: [0], players: [PlayerView(handCount: 5), PlayerView(handCount: 5)],
            piles: [PileView(id: "deck", label: "", cards: [], count: 37), PileView(id: "removed", label: "", cards: [], count: 5)], status: ""
        )
        let b = FlightPlanner.initialDealBatch(id: 1, view: view, game: "paskahousu", reduceMotion: false)!
        let removed = b.flights.filter { $0.to == .offTable }
        let dealt = b.flights.filter { if case .seat = $0.to { true } else { false } }
        #expect(removed.count == 5 && dealt.count == 10)
        #expect(!b.flights.contains { $0.to == .pile("removed") })
        #expect(dealt.map(\.delay).min()! >= removed.map { $0.delay + $0.duration }.max()!)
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
        #expect(plan([ev(["type": "play", "player": 1, "card": "KS"])], c).last?.to == pileCard("KS", "trick"))
        #expect(plan([ev(["type": "trickWon", "player": 0, "card": "KS", "score": 1])], c).first?.to == .seatAvatar(0))
        #expect(plan([ev(["type": "trickWon", "player": 2, "card": "KS", "score": 1])], c).first?.to == .seatAvatar(2))
        let ex = plan([ev(["type": "exchange", "player": 1, "count": 2]), ev(["type": "exchange", "player": 0, "cards": cards("2S")])], c)
        #expect(ex.count == 2 && ex.allSatisfy { $0.to == .pile("discards") && $0.card == nil })
        #expect(plan([ev(["type": "takeTrump", "player": 1, "card": "9H"])], c).first?.from == .pile("stock"))
        // Jako johdetaan käden kasvusta (handGrowth), ei tapahtumasta.
        #expect(plan([ev(["type": "deal", "dealer": 0, "deal": 1])], c).isEmpty)
    }

    @Test func ristikontraEvents() {
        let c = ctx("ristikontra", n: 4, piles: ["deck", "trick", "won0", "won1"])
        #expect(plan([ev(["type": "play", "player": 2, "card": "KS", "fromDeck": true])], c).first?.from == .pile("deck"))
        let won = plan([ev(["type": "trickWon", "player": 1, "team": 1, "cards": cards("2S", "3S", "4S", "5S"), "points": 0])], c)
        #expect(won.count == 4 && won.allSatisfy { $0.from == pileCard(String($0.card!.code), "trick") && $0.to == .pile("won1") && $0.flipToBack })
        let draw = plan([ev(["type": "drawCount", "player": 1, "count": 1]), ev(["type": "draw", "player": 1, "cards": cards("2S"), "visibleTo": .array([1])])], c)
        #expect(draw.count == 1)
        #expect(plan([ev(["type": "redKingRejected", "player": 1, "card": "KD"])], c).isEmpty)
    }

    @Test func ristiseiskaEvents() {
        let c = ctx("ristiseiska", n: 3, piles: ["row-S", "row-H", "row-D", "row-C"])
        #expect(plan([ev(["type": "play", "player": 1, "card": "7H"])], c).last?.to == pileCard("7H", "row-H"))
        let give = plan([ev(["type": "give", "player": 0, "to": 1])], c)
        #expect(give.first?.from == .seat(0) && give.first?.to == .seat(1) && give.first?.card == nil)
        let take = plan([ev(["type": "takeCard", "player": 0, "from": 2, "card": "4S", "visibleTo": .array([0, 2])])], c)
        #expect(take.first?.from == .seat(2) && take.first?.to == .seat(0) && take.first?.card == Card("4S"))
    }

    @Test func seiskanvaihtoEvents() {
        let c = ctx("seiskanvaihto", piles: ["stock", "discard"])
        #expect(landings(plan([ev(["type": "play", "player": 1, "cards": cards("7S", "7H")])], c)).count == 2)
        #expect(plan([ev(["type": "play", "player": 1, "cards": cards("7S")])], c).last?.to == pileCard("7S", "discard"))
        #expect(plan([ev(["type": "draw", "player": 1, "count": 3])], c).count == 3)
        #expect(plan([ev(["type": "lappuPenalty", "player": 1, "count": 3])], c).count == 3)
        #expect(plan([ev(["type": "reshuffle", "count": 20])], c).first?.to == .pile("stock"))
    }

    @Test func marjapussiEvents() {
        let c = ctx("marjapussi", n: 4, piles: ["trick", "devil", "taken0", "taken1"])
        #expect(plan([ev(["type": "play", "player": 3, "card": "AH"])], c).last?.to == pileCard("AH", "trick"))
        let trick = plan([ev(["type": "trick", "winner": 3, "cards": cards("AH", "2H", "3H", "4H")])], c)
        #expect(trick.count == 4 && trick.allSatisfy { $0.to == .pile("taken1") })
    }

    @Test func batchStaggersEventsAndLimitsCards() {
        let c = ctx("paskahousu", piles: ["deck", "pile"])
        let f = plan([ev(["type": "play", "player": 1, "cards": cards("5S")]), ev(["type": "pickUp", "player": 0, "count": 30])], c)
        #expect(f.count == 2 + FlightPlanner.maxCardsPerEvent) // lyönti: 2 vaihetta + nosto
        #expect(f[2].delay >= f[1].delay + FlightPlanner.showcaseOut + FlightPlanner.eventGap)
        #expect(Set(f.map(\.id)).count == f.count)
        let b = FlightPlanner.batch(id: 1, events: [ev(["type": "play", "player": 1, "cards": cards("5S")])], context: c, reduceMotion: false)
        #expect(b != nil && b!.duration > FlightPlanner.flightTime)
    }

    /// Regressio (kuvasarja): pinon otsikon "Pino (n)" ei saa laskea vielä lentämässä olevaa korttia mukaan.
    @Test func pileLabelCountExcludesCardsStillInFlight() {
        var h = HiddenArrivals()
        h.pending["table"] = 1
        #expect(h.landedCount(4, in: "table") == 3)
        #expect(h.landedCount(4, in: "deck") == 4)
        #expect(h.landedCount(0, in: "table") == 0)
        h.pending["table"] = 0
        #expect(h.landedCount(4, in: "table") == 4)
    }

    @Test func destinationCardsHiddenUntilLanded() {
        let c = ctx("kasino", piles: ["table", "deck", "taken-0"])
        let b = FlightPlanner.batch(id: 7, events: [ev(["type": "trail", "player": 1, "card": "5S"]), ev(["type": "draw", "player": 0, "card": "AS", "visibleTo": .array([0])])],
                                    context: c, reduceMotion: false)!
        let h = HiddenArrivals.make(batches: [b], landed: [], mySeat: 0)
        #expect(h.isHidden(Card("5S")!, in: "table") && h.isHidden(Card("AS")!, in: "hand"))
        #expect(!h.isHidden(Card("5S")!, in: "hand"))
        let after = HiddenArrivals.make(batches: [b], landed: [HiddenArrivals.landedKey(7, 0), HiddenArrivals.landedKey(7, 1)], mySeat: 0)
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
        // Lyöty kortti näytetään silti hetken suurena (ei lentoa, pitoaika säilyy).
        let trail = FlightPlanner.flights(for: [ev(["type": "trail", "player": 1, "card": "7H"])], context: kasino, reduceMotion: true)
        #expect(!trail.isEmpty && trail.allSatisfy { $0.duration <= FlightPlanner.reducedFlightTime + 1e-9 })
        #expect(trail.contains { $0.endScale == FlightPlanner.showcaseScale })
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
            "ristiseiska": ["aceEnd", "ask", "close", "continue", "give", "giveCard", "pass", "play", "pledge", "take", "takeCard", "win"],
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
        let r = FlightPlanner.plan(events: [
            ev(["type": "reveal", "player": 1, "card": "TH", "fromDeck": true]),
            ev(["type": "play", "player": 1, "cards": cards("TH")]),
            ev(["type": "burn", "player": 1, "count": 3]),
        ], context: c, reduceMotion: false)
        let fs = r.flights
        #expect(fs.count == 1 && r.burns.count == 1)
        #expect(fs[0].flip && fs[0].from == .pile("deck"))
        // Kaato alkaa vasta paljastuksen laskeuduttua.
        #expect(r.burns[0].showAt >= fs[0].delay + fs[0].duration - 1e-9)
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
        #expect(landings(fs).count == 3) // paljastus + kaksi lyöntiä (lyöntinäyttö ei lisää laskeutumisia)
    }

    @Test func plainPlayIsNotFlipped() {
        #expect(plan([ev(["type": "play", "player": 0, "cards": cards("9H")])], c).allSatisfy { !$0.flip })
    }

    @Test func reduceMotionDisablesRevealFlights() {
        let e = [ev(["type": "reveal", "player": 0, "card": "9H", "fromDeck": true])]
        // Reduce Motion: lento on lyhyt häivytys (järjestys säilyy), ei liikettä eikä käännöstä.
        let fs = FlightPlanner.flights(for: e, context: c, reduceMotion: true)
        #expect(!fs.isEmpty && fs.allSatisfy { $0.fade && !$0.flip && $0.duration <= FlightPlanner.reducedFlightTime + 1e-9 })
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


private func view(_ game: String, hands: [Int], me: Int? = 0, myHand: [String]? = nil, piles: [PileView] = [], phase: String = "playing") -> BaseView {
    BaseView(game: game, viewer: me.map { .seat($0) } ?? .spectator, numPlayers: hands.count, phase: phase, result: nil,
             activePlayers: [0], players: hands.enumerated().map { PlayerView(handCount: $1, hand: $0 == me ? myHand : nil) },
             piles: piles, status: "")
}
private func pile(_ id: String, _ cards: [String] = [], count: Int? = nil) -> PileView {
    PileView(id: id, label: id, cards: cards, count: count ?? cards.count)
}
private func lastEnd(_ fs: [CardFlight]) -> Double { fs.map { $0.delay + $0.duration + $0.linger }.max() ?? 0 }

@Suite("Animaatiopaketit D/E: tikin loppu, lyöntinäyttö, kohteet, jako")
struct AnimationAuditFlightTests {
    let ristikontra = ctx("ristikontra", n: 4, piles: ["deck", "trick", "won0", "won1"])

    // F1
    @Test func trickCollectWaitsPausesAndFlipsToBack() {
        let events = [
            ev(["type": "play", "player": 3, "card": "5S"]),
            ev(["type": "trickWon", "player": 1, "team": 1, "cards": cards("2S", "3S", "4S", "5S"), "points": 0]),
        ]
        var c = ristikontra
        c.knownPiles = ["trick": [Card("2S")!, Card("3S")!, Card("4S")!]]
        let fs = FlightPlanner.flights(for: events, context: c, reduceMotion: false)
        let collect = fs.filter { $0.flipToBack }
        let play = fs.filter { !$0.flipToBack }
        #expect(collect.count == 4 && collect.allSatisfy { $0.to == .pile("won1") })
        #expect(collect.allSatisfy { $0.delay >= lastEnd(play) + FlightPlanner.trickPause })
        #expect(collect.allSatisfy { $0.card != nil && $0.from == pileCard($0.card!.code, "trick") })
        #expect(collect.allSatisfy { !$0.flip && $0.duration <= 0.5 })
    }

    // F2
    @Test func playShowsCardLargerOnPlayersSeatBeforeTable() {
        let other = FlightPlanner.flights(for: [ev(["type": "play", "player": 1, "card": "5S"])], context: ristikontra, reduceMotion: false)
        #expect(other.count == 2)
        #expect(other[0].from == .seat(1) && other[0].to == .seatShow(1) && other[0].linger > 0)
        #expect((other[0].endScale ?? 1) > 1.2)
        #expect(other[1].from == .seatShow(1) && other[1].to == pileCard("5S", "trick") && other[1].startScale > 1.2)
        #expect(other[1].delay >= other[0].delay + other[0].duration + other[0].linger)
        // Oma paikka: lähde on tarkka käsikortti.
        let mine = FlightPlanner.flights(for: [ev(["type": "play", "player": 0, "card": "5S"])], context: ristikontra, reduceMotion: false)
        #expect(mine[0].from == .card(Card("5S")!, .seat(0)))
    }

    @Test func multiCardPlayShowsAllCardsThenMovesThem() {
        let c = ctx("paskahousu", piles: ["deck", "pile"])
        let fs = FlightPlanner.flights(for: [ev(["type": "play", "player": 1, "cards": cards("5S", "5H")])], context: c, reduceMotion: false)
        #expect(fs.count == 4 && fs.prefix(2).allSatisfy { $0.to == .seatShow(1) })
        #expect(fs[2].delay >= fs[0].delay + fs[0].duration + fs[0].linger - 0.0001)
        #expect(fs[0].toOffset != fs[1].toOffset)
    }

    // F3
    @Test func trickHoldKeepsFullTrickUntilCollect() {
        let events = [
            ev(["type": "play", "player": 3, "card": "5S"]),
            ev(["type": "trickWon", "player": 1, "team": 1, "cards": cards("2S", "3S", "4S", "5S")]),
        ]
        var c = ristikontra
        let known = [Card("2S")!, Card("3S")!, Card("4S")!]
        c.knownPiles = ["trick": known]
        let batch = FlightPlanner.batch(id: 1, events: events, context: c, reduceMotion: false)!
        let hold = TrickHold.make(events: events, knownTrick: known, batch: batch)!
        let collectDelay = batch.flights.filter(\.flipToBack).map(\.delay).min()!
        #expect(hold.pileID == "trick" && hold.cards.count == 4 && hold.cards.last == Card("5S"))
        #expect(hold.release == collectDelay)
        #expect(hold.end > hold.release)
        #expect(TrickHold.make(events: [events[0]], knownTrick: known, batch: batch) == nil)
        let shown = TrickHold.displayed(pile("trick"), held: hold.cards)
        #expect(shown.cards == ["2S", "3S", "4S", "5S"] && shown.count == 4)
        #expect(TrickHold.displayed(pile("trick"), held: nil).count == 0)
    }

    @Test func casinoCaptureHoldsTableCardsUntilGroupPhase() {
        let c = FlightContext(game: "kasino", mySeat: 0, numPlayers: 2, pileIDs: ["table", "deck", "taken-1"],
                              knownPiles: ["table": [Card("4S")!, Card("5D")!, Card("KC")!]])
        let events = [ev(["type": "capture", "player": 1, "card": "9H", "take": cards("4S", "5D"), "captureGroups": .array([cards("4S", "5D")]), "captureValue": 9])]
        let batch = FlightPlanner.batch(id: 1, events: events, context: c, reduceMotion: false)!
        let holds = TrickHold.holds(batch: batch, known: c.knownPiles)
        #expect(holds.count == 1 && holds[0].pileID == "table")
        #expect(holds[0].cards == [Card("4S")!, Card("5D")!, Card("KC")!])
        #expect(Set(holds[0].releases.keys) == [Card("4S")!, Card("5D")!])
        #expect(holds[0].release > 0)
    }

    // F4
    @Test func marjapussiTrickGoesToWinnersOwnPileInThreePlayers() {
        let three = ctx("marjapussi", n: 3, piles: ["trick", "taken0", "taken1", "taken2"])
        let t = FlightPlanner.flights(for: [ev(["type": "trick", "winner": 2, "cards": cards("AH", "2H", "3H")])], context: three, reduceMotion: false)
        #expect(t.count == 3 && t.allSatisfy { $0.to == .pile("taken2") && $0.flipToBack })
        let four = ctx("marjapussi", n: 4, piles: ["trick", "taken0", "taken1"])
        let u = FlightPlanner.flights(for: [ev(["type": "trick", "winner": 3, "cards": cards("AH", "2H", "3H", "4H")])], context: four, reduceMotion: false)
        #expect(u.allSatisfy { $0.to == .pile("taken1") })
        // Enginen `team` ratkaisee, kun se on mukana.
        let teamed = FlightPlanner.flights(for: [ev(["type": "trick", "winner": 2, "team": 1, "cards": cards("AH")])], context: four, reduceMotion: false)
        #expect(teamed.first?.to == .pile("taken1"))
    }

    // F5
    @Test func raminaTrickCollectsAllCardsToWinnerSameInOldAndNewLogs() {
        let c = FlightContext(game: "ramina", mySeat: 0, numPlayers: 3, pileIDs: ["stock", "trick", "won", "discards"],
                              knownPiles: ["trick": [Card("2S")!, Card("3S")!, Card("4S")!]])
        // Uusi loki: kaikki kortit mukana.
        let new = FlightPlanner.flights(for: [ev(["type": "trickWon", "player": 0, "card": "5S", "cards": cards("2S", "3S", "4S", "5S"), "score": 1])], context: c, reduceMotion: false)
        #expect(new.count == 4 && new.allSatisfy { $0.to == .seatAvatar(0) && $0.flipToBack })
        // Vanha loki (vain voittokortti): tikki edellisestä näkymästä + viimeinen lyönti samassa erässä.
        let old = FlightPlanner.flights(for: [ev(["type": "play", "player": 2, "card": "5S"]), ev(["type": "trickWon", "player": 0, "card": "5S", "score": 1])], context: c, reduceMotion: false)
        let oldCollect = old.filter(\.flipToBack)
        #expect(oldCollect.count == 4 && Set(oldCollect.compactMap(\.card)) == Set(["2S", "3S", "4S", "5S"].compactMap(Card.init)))
        // Voittajana toinen paikka: sama kohde (ei yhteistä won-pinoa).
        let other = FlightPlanner.flights(for: [ev(["type": "trickWon", "player": 2, "card": "5S", "cards": cards("2S", "5S")])], context: c, reduceMotion: false)
        #expect(other.allSatisfy { $0.to == .seatAvatar(2) })
    }

    // F8
    @Test func playFromOpenTableCardLeavesFromOwnTablePile() {
        var c = FlightContext(game: "paskahousu", mySeat: 0, numPlayers: 2, pileIDs: ["deck", "pile", "table-0", "table-1"])
        c.knownPiles = ["table-1": [Card("9H")!], "table-0": [Card("8C")!]]
        let other = FlightPlanner.flights(for: [ev(["type": "play", "player": 1, "cards": cards("9H")])], context: c, reduceMotion: false)
        #expect(other.first?.from == pileCard("9H", "table-1"))
        let mine = FlightPlanner.flights(for: [ev(["type": "play", "player": 0, "cards": cards("8C")])], context: c, reduceMotion: false)
        #expect(mine.first?.from == pileCard("8C", "table-0"))
        // Käsikortti (ei pöytäpinossa) lähtee edelleen paikalta.
        let hand = FlightPlanner.flights(for: [ev(["type": "play", "player": 1, "cards": cards("2D")])], context: c, reduceMotion: false)
        #expect(hand.first?.from == .seat(1))
    }

    // F11
    @Test func buildIncreaseFliesToExistingBuildAndHidesInBothPiles() {
        let c = FlightContext(game: "kasino", mySeat: 0, numPlayers: 2, pileIDs: ["table", "deck", "build-0", "build-1"])
        let fs = FlightPlanner.flights(for: [ev(["type": "buildIncrease", "player": 0, "onto": 1, "card": "4S"])], context: c, reduceMotion: false)
        #expect(fs.last?.to == .pile("build-1"))
        let b = FlightBatch(id: 1, flights: fs)
        let h = HiddenArrivals.make(batches: [b], landed: [], mySeat: 0)
        #expect(h.isHidden(Card("4S")!, in: "build-1") && h.isHidden(Card("4S")!, in: "build-0"))
    }

    // F16
    @Test func trailLandsOnExactCardSpotOfTable() {
        let c = FlightContext(game: "kasino", mySeat: 0, numPlayers: 2, pileIDs: ["table", "deck"])
        let fs = FlightPlanner.flights(for: [ev(["type": "trail", "player": 1, "card": "6C"])], context: c, reduceMotion: false)
        #expect(fs.last?.to == pileCard("6C", "table"))
    }

    // F9
    @Test func casinoCardsLeaveFromTheirOwnSpots() {
        let c = FlightContext(game: "kasino", mySeat: 0, numPlayers: 2, pileIDs: ["table", "deck", "taken-0", "build-0"])
        let cap = FlightPlanner.flights(for: [ev(["type": "capture", "player": 0, "card": "9H", "take": cards("5H", "5D"), "captureGroups": .array([cards("5H", "5D")])])], context: c, reduceMotion: false)
        let groups = cap.filter { $0.capturePhase == .group }
        #expect(groups.map(\.from) == [pileCard("5H", "table"), pileCard("5D", "table")])
        #expect(cap.first?.from == .card(Card("9H")!, .seat(0)))
        let sweep = FlightPlanner.flights(for: [ev(["type": "sweepRest", "player": 0, "cards": cards("2C", "3C")])], context: c, reduceMotion: false)
        #expect(sweep.map(\.from) == [pileCard("2C", "table"), pileCard("3C", "table")] && sweep.allSatisfy { $0.to == .pile("taken-0") })
        let build = FlightPlanner.flights(for: [ev(["type": "build", "player": 0, "card": "5S", "take": cards("2C"), "value": 7])], context: c, reduceMotion: false)
        #expect(build.map(\.from) == [.card(Card("5S")!, .seat(0)), pileCard("2C", "table")])
    }

    @Test func anchorKeysTryExactCardBeforeFallback() {
        let e = FlightEndpoint.card(Card("5H")!, .pile("table"))
        #expect(FlightAnchors.key(e, mySeat: 0) == ["card:5H", "pile:table", "center"])
        #expect(FlightAnchors.key(.card(Card("5H")!, .seat(0)), mySeat: 0) == ["hand:5H", "hand", "seat:0", "center"])
        #expect(e.pileID == "table" && FlightEndpoint.card(Card("5H")!, .seat(2)).seatIndex == 2)
    }

    @Test func cardAnchorIsOnlyATargetWhileOnScreenButStaysAsSource() {
        let r = FlightRects()
        let rect = CGRect(x: 10, y: 10, width: 20, height: 30)
        r.update(["card:5H": rect, "pile:table": rect])
        r.update(["pile:table": rect])
        #expect(r.target("card:5H") == nil)
        #expect(r.source("card:5H") == rect)
        #expect(r.target("pile:table") == rect)
    }

    // F10
    @Test func challengeRevealShowsCardsThenPickUpWaits() {
        let c = FlightContext(game: "paskahousu", mySeat: 0, numPlayers: 2, pileIDs: ["deck", "pile", "removed"])
        let fs = FlightPlanner.flights(for: [
            ev(["type": "challenge", "player": 0]),
            ev(["type": "reveal", "player": 1, "cards": cards("7H", "7S")]),
            ev(["type": "pickUp", "player": 0, "count": 3]),
        ], context: c, reduceMotion: false)
        let shown = fs.filter { $0.from == .pile("pile") && $0.to == .pile("pile") }
        let pick = fs.filter { $0.to == .seat(0) }
        #expect(shown.count == 2 && shown.allSatisfy { $0.linger > 0 && $0.card != nil })
        #expect(pick.count == 3 && pick.allSatisfy { $0.delay >= lastEnd(shown) })
    }

    // F14
    @Test func ristikontraDeckPlayFlipsFromDeck() {
        let fs = FlightPlanner.flights(for: [ev(["type": "play", "player": 2, "card": "KS", "fromDeck": true])], context: ristikontra, reduceMotion: false)
        #expect(fs.count == 1 && fs[0].flip && fs[0].from == .pile("deck") && fs[0].to == pileCard("KS", "trick"))
    }

    // F15
    @Test func marjapussiDealEndIsClassified() {
        #expect(FlightPlanner.staticTypes.contains("deal_end"))
        #expect(FlightPlanner.flights(for: [ev(["type": "deal_end"])], context: ctx("marjapussi", n: 4, piles: ["trick"]), reduceMotion: false).isEmpty)
    }

    // F19
    @Test func largeEventBatchesAreBoundedNotDropped() {
        let c = ctx("seiskanvaihto", piles: ["stock", "discard"])
        let many = (0..<FlightPlanner.maxEvents + 10).map { _ in ev(["type": "lappuPenalty", "player": 1, "count": 1]) }
        #expect(FlightPlanner.flights(for: many, context: c, reduceMotion: false).count == FlightPlanner.maxEvents)
        let huge = (0..<FlightPlanner.maxEventBatch + 1).map { _ in ev(["type": "lappuPenalty", "player": 1, "count": 1]) }
        #expect(FlightPlanner.flights(for: huge, context: c, reduceMotion: false).isEmpty)
        // Net seat delta ei rajoita korttimääriä.
        let draw = ev(["type": "draw", "player": 1, "count": 20])
        #expect(FlightPlanner.seatDelta(events: [draw], context: c)[1] == 20)
    }

    // F21
    @Test func paskahousuPickUpFlipsKnownPileFaceUp() {
        let c = FlightContext(game: "paskahousu", mySeat: 0, numPlayers: 2, pileIDs: ["deck", "pile"], knownPiles: ["pile": [Card("5H")!, Card("6S")!]])
        let fs = FlightPlanner.flights(for: [ev(["type": "pickUp", "player": 1, "count": 2])], context: c, reduceMotion: false)
        #expect(fs.count == 2 && Set(fs.compactMap(\.card)) == Set([Card("5H")!, Card("6S")!]))
        #expect(fs.allSatisfy { $0.to == .seat(1) })
        // Ilman tietoa pinosta: selkäpuolet.
        let blind = FlightPlanner.flights(for: [ev(["type": "pickUp", "player": 1, "count": 2])], context: ctx("paskahousu", piles: ["deck", "pile"]), reduceMotion: false)
        #expect(blind.allSatisfy { $0.card == nil })
    }

    // F6 / F24
    @Test func initialDealIsGeneralAndDealsInRounds() {
        let v = view("kasino", hands: [4, 4], myHand: ["2C", "3C", "4C", "5C"],
                     piles: [pile("deck", count: 36), pile("table", ["AS", "KS", "QS", "JS"]), pile("taken-0"), pile("taken-1")])
        let b = FlightPlanner.initialDealBatch(id: 1, view: v, game: "kasino", reduceMotion: false)!
        let table = b.flights.filter { $0.to == .pile("table") }
        let dealt = b.flights.filter { if case .seat = $0.to { true } else { false } }
        #expect(table.count == 4 && table.allSatisfy { $0.from == .pile("deck") })
        #expect(dealt.count == 8 && dealt.allSatisfy { $0.from == .pile("deck") })
        #expect(dealt.map(\.to).prefix(4) == [.seat(0), .seat(1), .seat(0), .seat(1)]) // kierroksittain
        #expect(dealt.first?.card == Card("2C") && dealt[1].card == nil)
        #expect(dealt.map(\.delay).min()! >= table.map(\.delay).max()!)
        #expect(FlightPlanner.initialDealBatch(id: 1, view: v, game: "kasino", reduceMotion: true) == nil)
        #expect(FlightPlanner.initialDealBatch(id: 1, view: view("kasino", hands: [4, 4], phase: "finished"), game: "kasino", reduceMotion: false) == nil)
    }

    @Test func initialDealWithoutDeckStartsFromCenter() {
        let v = view("marjapussi", hands: [2, 2, 2], piles: [pile("trick")])
        let b = FlightPlanner.initialDealBatch(id: 1, view: v, game: "marjapussi", reduceMotion: false)!
        #expect(b.flights.count == 6 && b.flights.allSatisfy { $0.from == .center })
    }

    @Test func rematchStartsWhenFinishedViewIsReplacedByRunningOne() {
        let done = view("kasino", hands: [0, 0], phase: "finished")
        let fresh = view("kasino", hands: [4, 4])
        #expect(FlightPlanner.startsNewGame(prev: done, next: fresh))
        #expect(!FlightPlanner.startsNewGame(prev: fresh, next: fresh) && !FlightPlanner.startsNewGame(prev: fresh, next: done))
    }

    // F7
    @Test func handGrowthDealsBackCardsToOpponents() {
        let c = FlightContext(game: "kasino", mySeat: 0, numPlayers: 2, pileIDs: ["deck", "table"])
        let prev = view("kasino", hands: [4, 0], myHand: ["2C", "3C", "4C", "5C"])
        let next = view("kasino", hands: [4, 4], myHand: ["2C", "3C", "4C", "5C"])
        let b = FlightPlanner.handGrowthBatch(id: 1, prev: prev, next: next, mySeat: 0, explained: [:], context: c)!
        #expect(b.flights.count == 4 && b.flights.allSatisfy { $0.from == .pile("deck") && $0.to == .seat(1) && $0.card == nil })
        #expect(b.flights.map(\.delay) == b.flights.map(\.delay).sorted())
        // Selitetty kasvu (tapahtuma jo lennätetty) ei lennä uudestaan; kasvun vähennys ei laukaise mitään.
        #expect(FlightPlanner.handGrowthBatch(id: 1, prev: prev, next: next, mySeat: 0, explained: [1: 4], context: c) == nil)
        #expect(FlightPlanner.handGrowthBatch(id: 1, prev: next, next: prev, mySeat: 0, explained: [:], context: c) == nil)
    }

    @Test func handGrowthShowsMyNewCardsFaceUpAndUsesStockOrCenter() {
        let prev = view("ramina", hands: [2, 2], myHand: ["2C", "3C"])
        let next = view("ramina", hands: [4, 2], myHand: ["2C", "3C", "9H", "KD"])
        let stock = FlightContext(game: "ramina", mySeat: 0, numPlayers: 2, pileIDs: ["stock", "trick"])
        let b = FlightPlanner.handGrowthBatch(id: 1, prev: prev, next: next, mySeat: 0, explained: [:], context: stock)!
        #expect(b.flights.map(\.card) == [Card("9H"), Card("KD")] && b.flights.allSatisfy { $0.from == .pile("stock") && $0.to == .seat(0) })
        let none = FlightContext(game: "marjapussi", mySeat: 0, numPlayers: 2, pileIDs: ["trick"])
        #expect(FlightPlanner.handGrowthBatch(id: 1, prev: prev, next: next, mySeat: 0, explained: [:], context: none)!.flights.allSatisfy { $0.from == .center })
    }

    // F12
    @Test func raminaExchangeDrawIsDerivedFromHandGrowthWhenNoPublicDrawEvent() {
        let c = FlightContext(game: "ramina", mySeat: 0, numPlayers: 3, pileIDs: ["stock", "trick", "discards"])
        let exchange = [ev(["type": "exchange", "player": 1, "count": 3])]
        let discard = FlightPlanner.flights(for: exchange, context: c, reduceMotion: false)
        #expect(discard.count == 3 && discard.allSatisfy { $0.from == .seat(1) && $0.to == .pile("discards") })
        let explained = FlightPlanner.seatDelta(events: exchange, context: c)
        #expect(explained[1] == -3)
        let hands = view("ramina", hands: [5, 5, 5])
        let grow = FlightPlanner.handGrowthBatch(id: 1, prev: hands, next: hands, mySeat: 0, explained: explained, context: c)!
        #expect(grow.flights.count == 3 && grow.flights.allSatisfy { $0.from == .pile("stock") && $0.to == .seat(1) && $0.card == nil })
        // Julkinen drawCount selittää noston: ei toista lentoa.
        let withDraw = exchange + [ev(["type": "drawCount", "player": 1, "count": 3])]
        let balanced = FlightPlanner.seatDelta(events: withDraw, context: c)
        #expect(FlightPlanner.handGrowthBatch(id: 1, prev: hands, next: hands, mySeat: 0, explained: balanced, context: c) == nil)
        #expect(FlightPlanner.flights(for: withDraw, context: c, reduceMotion: false).filter { $0.to == .seat(1) }.count == 3)
    }

    // F17
    @Test func pendingArrivalsKeepDestinationCountsBack() {
        let c = FlightContext(game: "marjapussi", mySeat: 0, numPlayers: 3, pileIDs: ["trick", "taken0", "taken1", "taken2"])
        let b = FlightPlanner.batch(id: 4, events: [ev(["type": "trick", "winner": 1, "cards": cards("AH", "2H", "3H")])], context: c, reduceMotion: false)!
        let h = HiddenArrivals.make(batches: [b], landed: [], mySeat: 0)
        #expect(h.pending["taken1"] == 3)
        #expect(h.pendingBack(in: "taken1", among: []) == 3)
        let one = HiddenArrivals.make(batches: [b], landed: [HiddenArrivals.landedKey(4, 0)], mySeat: 0)
        #expect(one.pending["taken1"] == 2)
        let all = HiddenArrivals.make(batches: [b], landed: Set(b.flights.map { HiddenArrivals.landedKey(4, $0.id) }), mySeat: 0)
        #expect(all.pending.isEmpty && all.pendingSeats.isEmpty)
    }

    @Test func pendingSeatCardsShrinkOpponentFanUntilLanded() {
        let c = FlightContext(game: "kasino", mySeat: 0, numPlayers: 2, pileIDs: ["deck", "table"])
        let b = FlightPlanner.handGrowthBatch(id: 9, prev: view("kasino", hands: [4, 0]), next: view("kasino", hands: [4, 4]), mySeat: 0, explained: [:], context: c)!
        let h = HiddenArrivals.make(batches: [b], landed: [HiddenArrivals.landedKey(9, 0)], mySeat: 0)
        #expect(h.pendingSeats == [1: 3])
        #expect(h.cards["hand"] == nil)
    }

    @Test func holdsDoNotCountAsHiddenArrivalsAndMergeGone() {
        let h = HiddenArrivals().merging(gone: ["trick": [Card("2S")!]])
        #expect(h.isHidden(Card("2S")!, in: "trick") && !h.isHidden(Card("3S")!, in: "trick"))
    }

    // F18
    @Test func dealSummaryWaitsForFlightQueue() {
        #expect(FlightPlanner.dealSummaryDelay(queueRemaining: 2.0, reduceMotion: false) == 2.0 + FlightPlanner.dealSummaryDelay)
        #expect(FlightPlanner.dealSummaryDelay(queueRemaining: -1, reduceMotion: false) == FlightPlanner.dealSummaryDelay)
        #expect(FlightPlanner.dealSummaryDelay(queueRemaining: 2.0, reduceMotion: true) < 1)
    }

    // Pinomuisti
    @Test func pileMemoryReturnsStateBeforeEvents() {
        let m = PileMemory()
        m.record([pile("trick", ["2S", "3S", "4S"])], eventCount: 5)
        m.record([pile("trick")], eventCount: 8)
        #expect(m.before(eventCount: 5)["trick"]?.count == 3)
        #expect(m.before(eventCount: 8)["trick"]?.isEmpty == true)
        m.reset(to: [pile("trick", ["AS"])], eventCount: 0)
        #expect(m.before(eventCount: 0)["trick"] == [Card("AS")!])
    }

    @Test func reduceMotionKeepsTrickPauseButNoFlightMotion() {
        // Käyttäjän vastaus 22.10.: lennot pois, pysähdys säilyy (kortit siirtyvät lähes hetkessä tauon jälkeen, ei kääntöä).
        let events = [ev(["type": "trickWon", "player": 1, "team": 1, "cards": cards("2S", "3S")])]
        let batch = FlightPlanner.batch(id: 1, events: events, context: ristikontra, reduceMotion: true)
        #expect(batch != nil)
        #expect(batch!.flights.allSatisfy { $0.delay >= FlightPlanner.trickPause && $0.duration <= FlightPlanner.reducedFlightTime + 1e-9 && !$0.flipToBack })
    }
}

@Suite("Tikkipelit: jokainen tikin kortti lentää ensin pöytään, sitten keruu (26.10.)")
struct TrickPlayFirstTests {
    static let order = ["6H", "KS", "AS", "9D"]
    static func events(game: String, players: [Int], winner: Int) -> [JSONValue] {
        let plays = players.enumerated().map { i, p in ev(["type": "play", "player": .int(p), "card": .string(order[i])]) }
        let all: JSONValue = .array(order.map { .string($0) })
        switch game {
        case "marjapussi": return plays + [ev(["type": "trick", "winner": .int(winner), "cards": all])]
        case "ramina": return plays + [ev(["type": "trickWon", "player": .int(winner), "cards": all])]
        default: return plays + [ev(["type": "trickWon", "player": .int(winner), "team": .int(winner % 2), "cards": all, "points": 5])]
        }
    }

    @Test(arguments: [("ristikontra", ["deck", "trick", "won0", "won1"]), ("marjapussi", ["trick", "taken0", "taken1"]), ("ramina", ["stock", "trick", "won"])])
    func everyTrickCardFliesToTableBeforeCollect(game: String, piles: [String]) {
        for me in 0..<4 {
            for first in 0..<4 {
                for winner in 0..<4 {
                    let players = (0..<4).map { (first + $0) % 4 }
                    let c = ctx(game, me: me, n: 4, piles: piles)
                    let fs = plan(Self.events(game: game, players: players, winner: winner), c)
                    let where_ = "\(game) oma \(me) aloittaja \(first) ottaja \(winner)"
                    let collect = fs.filter { $0.flipToBack }
                    #expect(collect.count == 4, Comment(rawValue: where_))
                    let lastCollectStart = collect.map(\.delay).min() ?? 0
                    for (i, p) in players.enumerated() {
                        let code = Self.order[i]
                        let land = fs.filter { !$0.flipToBack && $0.card?.code == code && $0.to == pileCard(code, "trick") }
                        #expect(land.count == 1, Comment(rawValue: "\(where_) \(code) lyönti pöytään"))
                        guard let l = land.first else { continue }
                        // Lähtö = lyöjän käsi (oma tarkka kortti) tai istuin (muut, suoraan tai lyöntinäytön kautta).
                        let origin = p == me ? FlightEndpoint.card(Card(code)!, .seat(p)) : (fs.contains { $0.card?.code == code && $0.from == .seat(p) } ? .seat(p) : .seatShow(p))
                        #expect(fs.contains { $0.card?.code == code && $0.from == origin }, Comment(rawValue: "\(where_) \(code) lähtö"))
                        #expect(l.delay + l.duration <= lastCollectStart + 0.0001, Comment(rawValue: "\(where_) \(code) perillä ennen keruuta"))
                    }
                }
            }
        }
    }
}

@Suite("Oma lyönti: käden ja pinon kortin ankkurit eivät sekoitu (26.10.)")
struct HandPileAnchorTests {
    @Test func ownPlayStartsInHandAndLandsOnPileCard() {
        let play = plan([ev(["type": "play", "player": 0, "card": "6H"])], ctx("ristikontra", me: 0, n: 4, piles: ["deck", "trick", "won0", "won1"]))
        let f = play[0]
        #expect(FlightAnchors.key(f.from, mySeat: 0).first == "hand:6H")
        #expect(FlightAnchors.key(f.to, mySeat: 0).first == "card:6H")
        // Sama kortti on yhtä aikaa kädessä ja pinossa: kohde löytyy pinosta, lähtö kädestä.
        let r = FlightRects()
        let hand = CGRect(x: 100, y: 700, width: 40, height: 56), trick = CGRect(x: 200, y: 300, width: 40, height: 56)
        r.update(["hand:6H": hand, "card:6H": trick, "pile:trick": trick])
        #expect(r.target("card:6H") == trick)
        #expect(r.source("hand:6H") == hand)
    }
}

@Suite("Pinojärjestys = lyöntijärjestys kaikilta paikoilta (26.10.)")
struct PileOrderTests {
    @Test(arguments: [0, 1, 2, 3])
    func fourPlaysFromAnySeatKeepPlayOrder(start: Int) {
        let c = ctx("ristikontra", me: 0, n: 4, piles: ["deck", "trick", "won0", "won1"])
        let codes = ["6H", "KS", "AS", "9D"]
        var ledger = PlayLedger()
        for (i, code) in codes.enumerated() {
            ledger.record(events: [ev(["type": "play", "player": .int((start + i) % 4), "card": .string(code)])], context: c)
            // Palvelin kertoo vain päällimmäisen kortin: järjestys tulee kirjanpidosta, ja uusin on aina päällimmäinen.
            let pile = PileView(id: "trick", label: "Tikki", cards: [code], count: i + 1)
            #expect(ledger.cards(of: pile).map(\.code) == Array(codes.prefix(i + 1)))
        }
    }
}
