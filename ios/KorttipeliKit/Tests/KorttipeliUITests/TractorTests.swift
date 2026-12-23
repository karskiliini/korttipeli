import Testing
import SwiftUI
import Foundation
import KorttipeliCore
import KorttipeliNet
@testable import KorttipeliUI

private func ev(_ type: String, _ extra: [String: JSONValue] = [:]) -> JSONValue {
    var o: [String: JSONValue] = ["type": .string(type)]
    for (k, v) in extra { o[k] = v }
    return .object(o)
}
private func codes(_ cs: [String]) -> JSONValue { .array(cs.map { .string($0) }) }
private func cs(_ s: String) -> [Card] { s.split(separator: " ").map { Card(String($0))! } }
private func ctx(me: Int? = 0) -> FlightContext {
    FlightContext(game: "tractor", mySeat: me, numPlayers: 4, pileIDs: ["trick", "won0", "won1", "kitty"])
}
private func plan(_ events: [JSONValue], me: Int? = 0) -> [CardFlight] {
    FlightPlanner.flights(for: events, context: ctx(me: me), reduceMotion: false)
}
private func names(_ i: Int) -> String { "P\(i + 1)" }
private func move(_ type: String, _ cards: [String]) -> LabeledMove { LabeledMove(move: ev(type, ["cards": codes(cards)]), label: type) }

private let handResult: [String: JSONValue] = [
    "attackerPoints": 95, "kittyPoints": 10, "multiplier": 4, "winnerTeam": 1, "levelsGained": 0, "levels": .array([2, 14]), "kitty": codes(["XR", "5H"]),
]

@Suite("Tractor: jokerit ja kahden pakan kortit")
struct TractorCardTests {
    @Test func jokerNamesInBothLanguages() {
        #expect(EventLoc.finnish.cardName(.jokerRed) == "punainen jokeri")
        #expect(EventLoc.finnish.cardName(.jokerBlack) == "musta jokeri")
        #expect(EventLoc.english.cardName(.jokerRed) == "red joker")
        #expect(EventLoc.english.cardName(.jokerBlack) == "black joker")
        #expect(EventLog.cardsText(codes(["XR", "7H"]), loc: .english)?.contains("red joker") == true)
    }

    @Test func multisetKeepsBothCopies() {
        #expect(CardMultiset.union(cs("7H 7H 8H"), cs("7H 8H 8H")) == cs("7H 7H 8H 8H"))
        #expect(CardMultiset.subtract(cs("7H 7H 8H"), cs("7H")) == cs("7H 8H"))
    }

    @Test func departingTwinStaysInItsPlace() {
        // Kädessä kaksi 7H:ta, toinen lyödään: lentoon asti molemmat näkyvät edellisen käden järjestyksessä.
        #expect(HandOrder.merged(next: cs("5C 7H XB"), departing: cs("7H"), prev: cs("5C 7H 7H XB")) == cs("5C 7H 7H XB"))
        #expect(HandOrder.merged(next: cs("5C 9C"), departing: [], prev: cs("5C")) == cs("5C 9C"))
    }

    @Test func trickHoldKeepsBothCopies() {
        let c = ctx()
        let fs = plan([ev("trickWon", ["player": 0, "team": 0, "cards": codes(["7H", "7H", "8H", "8H"]), "points": 0])])
        #expect(fs.count == 4)
        let hold = TrickHold.holds(batch: FlightBatch(id: 1, flights: fs), known: ["trick": cs("7H 7H 8H 8H")])
        #expect(hold.first { $0.pileID == "trick" }?.cards == cs("7H 7H 8H 8H"))
        #expect(c.pileIDs.contains("won0") && fs.allSatisfy { $0.to.pileID == "won0" })
    }

    @Test func onlyTheMissingCopyIsHidden() {
        var h = HiddenArrivals()
        h.copies = ["trick": [Card("7H")!: 1]]
        #expect(h.hiddenIndices(in: "trick", among: cs("7H 9C 7H")) == [2])
        h.copies = ["trick": [Card("7H")!: 2]]
        #expect(h.hiddenIndices(in: "trick", among: cs("7H 9C 7H")) == [0, 2])
        #expect(h.hiddenIndices(in: "hand", among: cs("7H")) == [])
    }
}

@Suite("Tractor: korttilennot")
struct TractorFlightTests {
    @Test func kittyFliesFaceDownForOthersAndFaceUpForTheStarter() {
        let kitty = ["2C", "2C", "3D", "4D", "5H", "XB", "KS", "KS"]
        let publicOnly = plan([ev("kittyTaken", ["player": 2, "count": 8])])
        #expect(publicOnly.count == 8 && publicOnly.allSatisfy { $0.card == nil && $0.to.seatIndex == 2 && $0.from.pileID == "kitty" })
        let own = plan([ev("kittyTaken", ["player": 0, "count": 8]),
                        ev("kittyCards", ["player": 0, "cards": codes(kitty), "visibleTo": .array([0])])])
        #expect(own.compactMap(\.card).map(\.code) == kitty)
        #expect(own.count == 8)
    }

    @Test func buryFliesBacksToTheKitty() {
        let fs = plan([ev("bury", ["player": 0, "count": 8])])
        #expect(fs.count == 8 && fs.allSatisfy { $0.card == nil && $0.to.pileID == "kitty" })
    }

    @Test func throwFailedOnlyFliesTheForcedCards() {
        let fs = plan([ev("throwFailed", ["player": 0, "attempted": codes(["AH", "KH"]), "forced": codes(["KH"]), "penalty": 10]),
                       ev("play", ["player": 0, "cards": codes(["KH"])])])
        #expect(fs.compactMap(\.card) == cs("KH"))
    }

    /// Uusi jako (4 x 25 korttia) mahtuu `newHand`-tapahtuman arvioon.
    @Test func newHandDealFitsTheEstimate() throws {
        func view(_ n: Int) -> BaseView {
            BaseView(game: "tractor", viewer: .seat(0), numPlayers: 4, activePlayers: [0],
                     players: (0..<4).map { PlayerView(handCount: n, hand: $0 == 0 ? Array(repeating: "7H", count: n) : nil) }, status: "")
        }
        let b = try #require(FlightPlanner.handGrowthBatch(id: 0, prev: view(0), next: view(25), mySeat: 0, explained: [:], context: ctx()))
        #expect(b.flights.count == 100)
        #expect((b.flights.map { $0.delay + $0.duration }.max() ?? 0) <= Double(AnimTiming.newHandMs) / 1000 + 1e-9)
    }

    @Test func clientTimelineStaysUnderTheEstimate() {
        for e in [ev("kittyTaken", ["player": 1, "count": 8]), ev("bury", ["player": 1, "count": 8])] {
            let end = plan([e]).map { $0.delay + $0.duration }.max() ?? 0
            #expect(end * 1000 <= Double(AnimTiming.estimateStepMs([e], game: "tractor", numPlayers: 4)))
        }
    }
}

@Suite("Tractor: näkymä ja siirrot")
struct TractorLogicTests {
    private let raw: JSONValue = .object([
        "stage": "play", "hand": 3, "level": 11, "trump": "H", "levels": .array([11, 5]), "declarerTeam": 0, "starter": 2,
        "attackerPoints": 35, "declaration": .object(["player": 2, "cards": codes(["JH", "JH"]), "trump": "H"]),
        "trickPlays": .array([.object(["player": 2, "cards": codes(["7C", "7C"])])]), "lastHand": .object(handResult),
    ])

    @Test func readsViewFields() throws {
        let s = try #require(TractorState(raw: raw))
        #expect(s.stage == .play && s.hand == 3 && s.level == 11 && s.trump == "H" && s.levels == [11, 5])
        #expect(s.declarerTeam == 0 && s.starter == 2 && s.attackerPoints == 35 && s.declarer == 2)
        #expect(s.trickPlays == [TractorPlay(player: 2, cards: cs("7C 7C"))])
        #expect(s.lastHand?.winnerTeam == 1)
        #expect(TractorMoves.requiredCount(s) == 2)
        #expect(TractorState(raw: .object(["game": "ramina"])) == nil)
    }

    @Test func attemptSendsListedOrConstructedMove() {
        let listed = move("play", ["7H", "7H"])
        #expect(TractorMoves.attempt(stage: .play, cards: cs("7H 7H"), moves: [listed]) == listed.move)
        // Ei otoksessa: lähetetään silti, molemmat kappaleet mukana.
        #expect(TractorMoves.attempt(stage: .play, cards: cs("8H 8H 9H 9H"), moves: [listed]) == ev("play", ["cards": codes(["8H", "8H", "9H", "9H"])]))
        #expect(TractorMoves.attempt(stage: .play, cards: cs("7H"), moves: [listed]) == ev("play", ["cards": codes(["7H"])]))
        #expect(TractorMoves.attempt(stage: .bury, cards: cs("2C XR"), moves: []) == ev("bury", ["cards": codes(["2C", "XR"])]))
        #expect(TractorMoves.attempt(stage: .declare, cards: cs("2C"), moves: []) == nil)
        #expect(TractorMoves.attempt(stage: .play, cards: [], moves: [listed]) == nil)
    }

    @Test func selectionFollowsTheCardsWhenTheHandShrinks() {
        #expect(TractorMoves.remap(selected: [2, 3], from: cs("5C 7H 8H 9H"), to: cs("5C 8H 9H")) == [1, 2])
        #expect(TractorMoves.remap(selected: [1], from: cs("5C 7H 8H"), to: cs("5C 8H")) == [])
        #expect(TractorMoves.remap(selected: [1, 2], from: cs("5C 7H 7H"), to: cs("5C 7H 7H XB")) == [1, 2])
    }

    @Test func declareButtonsFilterBySelection() {
        let pass = LabeledMove(move: ev("pass"), label: "Passaa")
        let moves = [move("declare", ["2H"]), move("declare", ["2H", "2H"]), pass]
        #expect(TractorMoves.buttons(stage: .declare, selected: [], moves: moves).count == 3)
        #expect(TractorMoves.buttons(stage: .play, selected: [], moves: moves).isEmpty)
        #expect(TractorMoves.buttons(stage: .declare, selected: cs("2H"), moves: moves).contains { $0.move == pass.move })
        #expect(TractorMoves.buttons(stage: .handOver, selected: [], moves: [LabeledMove(move: ev("nextHand"), label: "Seuraava")]).count == 1)
    }

    @Test func trickStaysUntilItsCardsLeave() {
        let prev = [TractorPlay(player: 0, cards: cs("7H")), TractorPlay(player: 1, cards: cs("7H")), TractorPlay(player: 2, cards: cs("8H"))]
        let events = [ev("play", ["player": 3, "cards": codes(["9H"])]),
                      ev("trickWon", ["player": 3, "team": 1, "cards": codes(["7H", "7H", "8H", "9H"]), "points": 0])]
        #expect(TractorTrick.displayed(prev: prev, next: [], events: events, timeline: nil, t: 0).isEmpty)
        let c = FlightContext(game: "tractor", mySeat: 0, numPlayers: 4, pileIDs: ["trick", "won0", "won1", "kitty"], knownPiles: ["trick": cs("7H 7H 8H")])
        let tl = StepTimeline(seq: 1, flights: FlightPlanner.plan(events: events, context: c, reduceMotion: false).flights, burns: [], speed: 1)
        let start = TractorTrick.displayed(prev: prev, next: [], events: events, timeline: tl, t: 0)
        #expect(start.map(\.player) == [0, 1, 2, 3])
        let leaving = tl.flights.filter { $0.from.pileID == "trick" }.map(\.delay).sorted()
        #expect(leaving.count == 4)
        // Ensimmäisen lähdettyä toinen 7H on yhä pöydällä.
        #expect(TractorTrick.displayed(prev: prev, next: [], events: events, timeline: tl, t: leaving[0]).flatMap(\.cards) == cs("7H 8H 9H"))
        #expect(TractorTrick.displayed(prev: prev, next: [], events: events, timeline: tl, t: leaving[3]).isEmpty)
    }

    @Test func genericCenterLeavesTrickAndKittyToTractorViews() {
        let piles = ["trick", "kitty", "won0"].map { PileView(id: $0, label: $0, cards: [], count: 1) }
        #expect(TableLayout.centerPiles(piles, game: "tractor").map(\.id) == ["won0"])
        #expect(TableLayout.centerPiles(piles, game: "ristikontra").count == 3)
    }

    @Test(arguments: [25, 33], [351.0, 406.0, 744.0, 1000.0])
    func wholeHandFitsAndCornersStayVisible(count: Int, width: Double) {
        let l = TractorLayout.hand(count: count, available: width)
        for r in 0..<l.rows { #expect(l.rowWidth(r, count: count) <= width + 0.01) }
        #expect(l.rows * l.perRow >= count && l.rows <= 2)
        // Napautettava ja luettava kaista jokaisesta kortista.
        #expect(l.step >= 17)
    }

    @Test func trickFitsItsColumn() {
        for n in [1, 2, 4, 8, 12] {
            let size = CGSize(width: 200, height: 170)
            let m = TractorLayout.trick(center: size, cards: n)
            #expect(m.cardWidth + m.step * CGFloat(n - 1) <= size.width / 3 + 0.01)
            #expect(m.cardWidth * 1.4 <= size.height / 2)
        }
    }

    @Test func levelMarks() {
        #expect([2, 10, 11, 12, 13, 14, 15].map(TractorText.level) == ["2", "10", "J", "Q", "K", "A", "A"])
        #expect(TractorText.trump("NT", loc: .finnish) == "ei valttimaata")
        #expect(TractorText.trump("NT", loc: .english) == "no trump suit")
    }
}

@Suite("Tractor: tapahtumatekstit")
struct TractorEventTextTests {
    private let events: [JSONValue] = [
        ev("declare", ["player": 0, "cards": codes(["2H", "2H"]), "trump": "H"]),
        ev("declare", ["player": 0, "cards": codes(["XR", "XR"]), "trump": "NT"]),
        ev("pass", ["player": 1]), ev("redeal"),
        ev("kittyReveal", ["cards": codes(["XB", "2S"]), "trump": "S"]),
        ev("kittyTaken", ["player": 0, "count": 8]),
        ev("bury", ["player": 0, "count": 8]),
        ev("throwFailed", ["player": 0, "attempted": codes(["AH", "KH"]), "forced": codes(["KH"]), "penalty": 10]),
        ev("play", ["player": 0, "cards": codes(["XR"])]),
        ev("trickWon", ["player": 0, "team": 0, "cards": codes(["5H"]), "points": 5]),
        ev("handResult", handResult), ev("newHand", ["hand": 2, "level": 11, "starter": 1]),
        ev("gameOver", ["summary": "P1 ja P3 voittivat"]),
    ]

    @Test func everyEventHasTextInBothLanguages() throws {
        for e in events {
            let fi = try #require(EventText.line(game: "tractor", event: e, loc: .finnish, name: names))
            let en = try #require(EventText.line(game: "tractor", event: e, loc: .english, name: names))
            #expect(!fi.contains("%") && !en.contains("%"))
            #expect(fi != en, "\(fi)")
        }
    }

    @Test func exactTexts() {
        func t(_ i: Int, _ loc: EventLoc) -> String? { EventText.line(game: "tractor", event: events[i], loc: loc, name: names) }
        #expect(t(1, .english) == "P1 showed red joker red joker, trump: no trump suit")
        #expect(t(7, .finnish) == "P1 yritti yhdistelmää ♥A ♥K, mutta joutui lyömään ♥K (rangaistus 10 p)")
        #expect(t(10, .finnish) == "Jaon voitti P2 + P4: puolustajien pisteet 95, pohjan pisteet 10, kerroin 4, saa pelinviennin, taso ei nouse, tasot 2 – A")
        #expect(t(11, .english) == "Deal 2 begins, level card J")
    }

    /// Moottorin viestit: jokerin nimi ja voittajaparin nimet kuten engine/src/core/msg.ts.
    @Test func engineMessagesRenderJokersAndNames() {
        let play = Msg(key: "eng.tractor.move.play", params: ["moveCards": "XR,XB"])
        #expect(EngineText.text(play, fallback: "", loc: .finnish) == "Lyö punainen jokeri, musta jokeri")
        #expect(EngineText.text(play, fallback: "", loc: .english) == "Play red joker, black joker")
        let won = Msg(key: "eng.tractor.result.attackers", params: ["w": 2, "w1": 2, "w2": 4, "points": 80])
        #expect(EngineText.text(won, fallback: "", name: names, loc: .finnish) == "Puolustajat P2 ja P4 voittivat ja saivat 80 pistettä.")
    }

    @Test func noticeOnlyForSurprises() {
        #expect(TractorText.notice([events[7], events[8]], loc: .english, name: names)?.contains("penalty 10") == true)
        #expect(TractorText.notice([events[8]], name: names) == nil)
    }
}

@Suite("Tractor: kootun siirron lähetys")
@MainActor
struct TractorAttemptTests {
    private func playing() async throws -> Harness {
        let h = Harness(token: "tok")
        h.model.restoreSession()
        try await eventually { h.conn.token }
        h.connect()
        h.model.handle(.message(.tableState(TableState(table: makeTable("T1", game: "tractor", seats: 4, filled: 4, status: .playing), mySeat: 0, spectating: false))))
        h.model.handle(.message(.gameView(makeView(table: "T1", seq: 4))))
        return h
    }

    /// Siirto lähtee palvelimelle, vaikka se ei ole `legalMoves`-otoksessa (tässä otos on tyhjä).
    @Test func sendsMoveOutsideTheSample() async throws {
        let h = try await playing()
        let m = ev("play", ["cards": codes(["7H", "7H"])])
        #expect(await h.model.attemptMove(m, tableId: "T1") == nil)
        guard case .gameMove(_, let table, let sent, let seq) = h.conn.lastMove else { Issue.record("siirtoa ei lähetetty"); return }
        #expect(table == "T1" && sent == m && seq == 4)
    }

    @Test func rejectionReturnsTheRule() async throws {
        let h = try await playing()
        let rule = Msg(key: "eng.rule.test")
        h.conn.responder = { _ in throw NetError.server(code: .illegalMove, message: "ei", msg: rule) }
        #expect(await h.model.attemptMove(ev("play"), tableId: "T1") == rule)
        #expect(h.model.sessions["T1"]?.message == nil)
        #expect(await h.model.attemptMove(ev("play"), tableId: "T1", showsRule: true) == rule)
        #expect(h.model.sessions["T1"]?.message != nil)
    }

    @Test func staleMoveAsksForResync() async throws {
        let h = try await playing()
        h.conn.responder = { _ in throw NetError.server(code: .staleMove, message: "vanha", msg: nil) }
        #expect(await h.model.attemptMove(ev("play"), tableId: "T1") == nil)
        #expect(h.conn.sent.contains { if case .gameResync = $0 { true } else { false } })
        #expect(await h.model.attemptMove(ev("play"), tableId: "missing") == nil)
    }
}

#if canImport(AppKit)
import AppKit

/// Piirtää Tractorin osat PNG-kuviksi, kun `KP_TRACTOR_SHOTS=<hakemisto>` on asetettu (silmämääräinen tarkistus; muuten ohitetaan).
@Suite("Tractor: kuvat")
@MainActor
struct TractorSnapshotTests {
    @Test func renders() throws {
        guard let dir = ProcessInfo.processInfo.environment["KP_TRACTOR_SHOTS"] else { return }
        try FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)
        let hand = cs("2C 3C 3C 4C 7C TC AC 2D 2D 5D 6D KD 3S 4S 4S 9S QS AS 3H 5H 5H TH QH KH AH AH JS JH JH XB XB XR XR")
        let state = TractorState(raw: .object([
            "stage": "play", "hand": 12, "level": 11, "trump": "H", "levels": .array([11, 5]), "declarerTeam": 0, "starter": 2, "attackerPoints": 135,
            "trickPlays": .array([.object(["player": 0, "cards": codes(["7C", "7C", "8C", "8C"])]), .object(["player": 1, "cards": codes(["2C", "3C", "3C", "TC"])]),
                                  .object(["player": 2, "cards": codes(["XR", "XR", "XB", "XB"])]), .object(["player": 3, "cards": codes(["5C", "6C", "9C", "KC"])])]),
            "lastHand": .object(handResult),
        ]))!
        for (name, width) in [("se", 375.0), ("iphone", 430.0), ("ipad", 820.0)] {
            let center = CGSize(width: width * 0.6, height: 190)
            let l = TractorLayout.hand(count: hand.count, available: width - 24)
            let v = VStack(spacing: 8) {
                TractorPanel(state: state) { ["Tero", "Botti Aino", "Jari", "Botti Eino"][$0] }
                TractorCenterView(plays: state.trickPlays, kitty: [], order: [0, 1, 2, 3], size: center).background(Color(hex: 0x14602F))
                TractorCenterView(plays: [], kitty: cs("5H 5H TC KS 2D 3D XB XR"), order: [0, 1, 2, 3], size: center).background(Color(hex: 0x14602F))
                TractorHandView(hand: hand, selected: [2, 20], hidden: [], playable: nil, layout: l, toggle: { _ in }, quickPlay: { _ in })
            }
            .padding(12).frame(width: width).background(Color.white)
            let r = ImageRenderer(content: v)
            r.scale = 2
            guard let img = r.nsImage, let tiff = img.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff),
                  let png = rep.representation(using: .png, properties: [:]) else { Issue.record("render failed \(name)"); continue }
            try png.write(to: URL(fileURLWithPath: "\(dir)/\(name).png"))
        }
    }
}
#endif
