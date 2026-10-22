import Testing
import Foundation
import CoreGraphics
import KorttipeliCore
@testable import KorttipeliUI

private func ev(_ pairs: KeyValuePairs<String, JSONValue>) -> JSONValue {
    var o: [String: JSONValue] = [:]
    for (k, v) in pairs { o[k] = v }
    return .object(o)
}
private func cards(_ cs: String...) -> JSONValue { .array(cs.map { .string($0) }) }
private func ctx(_ game: String, me: Int? = 0, n: Int = 4, piles: [String]) -> FlightContext {
    FlightContext(game: game, mySeat: me, numPlayers: n, pileIDs: Set(piles))
}

// MARK: Jakoanimaatio: kortit ilmestyvät vasta saapuessaan

@Suite("Jakoanimaatio: kortit näkyvät vasta saapuessaan")
struct DealVisibilityTests {
    private func view(me: Int = 0, hands: [[String]]) -> BaseView {
        BaseView(game: "ristikontra", viewer: .seat(me), numPlayers: hands.count, players: hands.enumerated().map { i, h in
            PlayerView(handCount: h.count, hand: i == me ? h : nil)
        }, piles: [PileView(id: "deck", label: "Pakka", cards: [], count: 30)])
    }

    @Test func gateHidesWholeInitialDealBeforeAnyFlightExists() {
        let v = view(hands: [["7H", "8C", "9D"], ["2S", "3S", "4S"], ["5S", "6S", "7S"]])
        let g = DealGate.hidden(prev: nil, next: v, mySeat: 0, initial: true)
        let counts = DealGate.visibleHandCounts(view: v, mySeat: 0, hidden: g)
        #expect(counts[0] == 0)
        #expect(counts[1] == 0 && counts[2] == 0)
    }

    @Test func visibleCountGrowsOnlyAsFlightsLand() {
        let v = BaseView(game: "ristikontra", viewer: .seat(0), numPlayers: 4, players: [
            PlayerView(handCount: 3, hand: ["7H", "8C", "9D"]), PlayerView(handCount: 3), PlayerView(handCount: 3), PlayerView(handCount: 3),
        ], piles: [PileView(id: "deck", label: "Pakka", cards: [], count: 40)])
        let batch = FlightPlanner.initialDealBatch(id: 1, view: v, game: "ristikontra", reduceMotion: false)!
        // Lennot saapumisjärjestyksessä (viive + kesto); jokaisen saapuessa näkyvä korttimäärä kasvaa tasan yhdellä.
        let order = batch.flights.sorted { ($0.delay + $0.duration) < ($1.delay + $1.duration) }
        var landed = Set<String>()
        func total() -> Int {
            let h = HiddenArrivals.make(batches: [batch], landed: landed, mySeat: 0)
            return DealGate.visibleHandCounts(view: v, mySeat: 0, hidden: h).values.reduce(0, +)
        }
        #expect(total() == 0) // jaon alussa mikään kortti ei vielä näy
        var previous = 0
        for f in order {
            landed.insert(HiddenArrivals.landedKey(batch.id, f.id))
            let now = total()
            #expect(now == previous + 1)
            previous = now
        }
        #expect(previous == 12)
    }

    @Test func eventDealFlightsHideNewCardsUntilLanding() {
        // Uusi jako tapahtumana (kasino dealHand): kortti ei näy ennen kuin sen lento on perillä.
        let v = BaseView(game: "kasino", viewer: .seat(0), numPlayers: 2, players: [
            PlayerView(handCount: 4, hand: ["7H", "8C", "9D", "TS"]), PlayerView(handCount: 4),
        ], piles: [PileView(id: "deck", label: "Pakka", count: 30), PileView(id: "table", label: "Pöytä")])
        let c = FlightContext(game: "kasino", mySeat: 0, numPlayers: 2, pileIDs: ["deck", "table"])
        let fs = FlightPlanner.flights(for: [ev(["type": "dealHand", "player": 0, "cards": cards("7H", "8C", "9D", "TS")])], context: c, reduceMotion: false)
        let batch = FlightBatch(id: 1, flights: fs)
        var landed = Set<String>()
        func visible() -> Int { DealGate.visibleHandCounts(view: v, mySeat: 0, hidden: HiddenArrivals.make(batches: [batch], landed: landed, mySeat: 0))[0] ?? -1 }
        #expect(visible() == 0)
        for (n, f) in fs.sorted(by: { $0.delay < $1.delay }).enumerated() {
            landed.insert(HiddenArrivals.landedKey(1, f.id))
            #expect(visible() == n + 1)
        }
    }

    @Test func gateHidesOnlyNewCardsWhenHandGrows() {
        let prev = view(hands: [["7H", "8C"], [], []])
        let next = view(hands: [["7H", "8C", "9D"], [], []])
        let g = DealGate.hidden(prev: prev, next: next, mySeat: 0, initial: false)
        #expect(g.cards["hand"] == [Card("9D")!])
    }

    @Test func largeHandsAreDealtCardByCard() {
        // Yli 13 kortin käsi (Risti-seiska): jokaisella kortilla on lento, ei näy ennen saapumista.
        let hand = ["AH", "2H", "3H", "4H", "5H", "6H", "7H", "8H", "9H", "TH", "JH", "QH", "KH", "AC", "2C", "3C"]
        let v = BaseView(game: "risti-seiska", viewer: .seat(0), numPlayers: 2, players: [
            PlayerView(handCount: 16, hand: hand), PlayerView(handCount: 16),
        ], piles: [PileView(id: "stock", label: "Pakka", count: 10)])
        let batch = FlightPlanner.initialDealBatch(id: 1, view: v, game: "risti-seiska", reduceMotion: false)!
        #expect(batch.flights.count == 32)
        let hidden = HiddenArrivals.make(batches: [batch], landed: [], mySeat: 0)
        #expect(DealGate.visibleHandCounts(view: v, mySeat: 0, hidden: hidden).values.reduce(0, +) == 0)
    }
}

// MARK: Oma lyönti: vain yksi kortti

@Suite("Lyönnin suurennos vain muiden lyönneissä")
struct OwnPlayShowcaseTests {
    let c = ctx("ristikontra", me: 0, piles: ["trick", "deck"])

    @Test func ownPlayFliesDirectlyWithoutEnlargedCopy() {
        let fs = FlightPlanner.flights(for: [ev(["type": "play", "player": 0, "cards": cards("9H")])], context: c, reduceMotion: false)
        #expect(fs.count == 1)
        #expect(fs[0].to.pileID == "trick")
        #expect(!fs.contains { if case .seatShow = $0.to { true } else { false } })
        #expect(fs[0].endScale == nil)
    }

    @Test func otherPlayerShowsEnlargedCopyAtTheirSeat() {
        let fs = FlightPlanner.flights(for: [ev(["type": "play", "player": 2, "cards": cards("9H")])], context: c, reduceMotion: false)
        #expect(fs.contains { $0.to == .seatShow(2) && $0.endScale == FlightPlanner.showcaseScale })
    }

    @Test func otherPlayersCardFlipsFaceUpAndIsTheSameCardThroughout() {
        let fs = FlightPlanner.flights(for: [ev(["type": "play", "player": 2, "cards": cards("9H")])], context: c, reduceMotion: false)
        #expect(fs.count == 2)
        #expect(fs[0].flip && fs[0].card == Card("9H"))
        #expect(!fs[1].flip && fs[1].card == fs[0].card)
        #expect(fs[0].endScale == FlightPlanner.showcaseScale && fs[1].startScale == FlightPlanner.showcaseScale)
        #expect((fs[1].endScale ?? 0.8) < FlightPlanner.showcaseScale)
    }

    @Test func reduceMotionStillShowsOthersCardEnlargedWithHold() {
        let fs = FlightPlanner.flights(for: [ev(["type": "play", "player": 2, "cards": cards("9H")])], context: c, reduceMotion: true)
        #expect(!fs.isEmpty)
        #expect(fs.allSatisfy { $0.duration <= FlightPlanner.reducedFlightTime + 1e-9 })
        let show = fs.first { $0.to == .seatShow(2) }
        #expect(show != nil && show!.linger >= FlightPlanner.showcaseHold)
        #expect(fs.contains { $0.to.pileID == "trick" })
    }

    @Test func reduceMotionKeepsTrickPause() {
        let e = [ev(["type": "trickWon", "winner": 1, "team": 1, "cards": cards("9H", "8H")])]
        let fs = FlightPlanner.flights(for: e, context: ctx("ristikontra", piles: ["trick", "won0", "won1"]), reduceMotion: true)
        #expect(!fs.isEmpty && fs.allSatisfy { $0.delay >= FlightPlanner.trickPause && $0.duration <= FlightPlanner.reducedFlightTime + 1e-9 && !$0.flipToBack })
    }
}

// MARK: Tikkipinot

@Suite("Tikkipinot: kiinteä paikka syrjässä")
struct TrickPileLayoutTests {
    static let sizes: [CGSize] = [CGSize(width: 374, height: 430), CGSize(width: 1000, height: 700), CGSize(width: 700, height: 520)]

    private func setup(_ table: CGSize, players n: Int) -> (seatBox: CGSize, center: CGSize) {
        let scale = TableLayout.seatScale(forTable: table, count: n)
        let box = CGSize(width: TableSeatView.size.width * scale, height: TableSeatView.size.height * scale)
        return (box, TableLayout.centerSize(table: table, seatBox: box, seatCount: n))
    }

    @Test func idsAndTeams() {
        #expect(TrickPileLayout.teamIndex("won0") == 0 && TrickPileLayout.teamIndex("won1") == 1)
        #expect(TrickPileLayout.teamIndex("taken2") == 2)
        #expect(TrickPileLayout.teamIndex("taken-1") == nil && TrickPileLayout.teamIndex("won") == nil && TrickPileLayout.teamIndex("trick") == nil)
        #expect(TrickPileLayout.memberSeats(pileID: "won1", numPlayers: 4) == [1, 3])
        #expect(TrickPileLayout.memberSeats(pileID: "taken2", numPlayers: 3) == [2])
    }

    @Test func pilesAreSmallerThanPlayingCards() {
        #expect(TrickPileLayout.cardWidth < 44)
        #expect(TrickPileLayout.cardWidth < TableLayout.cardWidth(forTable: CGSize(width: 200, height: 200)))
    }

    @Test func placementsAvoidCenterSeatsAndStayInsideTable() {
        for table in Self.sizes {
            for n in [2, 3, 4] {
                for me in 0..<n {
                    let (box, center) = setup(table, players: n)
                    let ids = n == 4 ? ["won0", "won1"] : (0..<n).map { "taken\($0)" }
                    let spots = TrickPileLayout.placements(piles: ids, numPlayers: n, mySeat: me, recorded: [:], table: table, seatBox: box, center: center)
                    #expect(spots.count == ids.count)
                    let order = TableLayout.displayOrder(count: n, mySeat: me)
                    let centreRect = CGRect(x: (table.width - center.width) / 2, y: (table.height - center.height) / 2, width: center.width, height: center.height)
                    for (id, p) in spots {
                        let r = CGRect(x: p.x - TrickPileLayout.size.width / 2, y: p.y - TrickPileLayout.size.height / 2,
                                       width: TrickPileLayout.size.width, height: TrickPileLayout.size.height)
                        #expect(CGRect(origin: .zero, size: table).contains(r), "\(id) pöydän sisällä \(table) n=\(n) me=\(me)")
                        #expect(!r.intersects(centreRect), "\(id) ei leikkaa keskialuetta \(table) n=\(n) me=\(me)")
                        for (slot, _) in order.enumerated() {
                            let sp = TableLayout.position(slot: slot, count: n, in: table, seatSize: box)
                            let sr = CGRect(x: sp.x - box.width / 2, y: sp.y - box.height / 2, width: box.width, height: box.height)
                            #expect(!r.intersects(sr), "\(id) ei peitä paikkoja \(table) n=\(n) me=\(me)")
                        }
                    }
                }
            }
        }
    }

    @Test func positionDoesNotDependOnPileContentsOrCenterCards() {
        // Paikka johdetaan vain asettelusta: sama syöte, sama paikka (pöydän korttimäärä ei ole parametri).
        let table = Self.sizes[0]
        let (box, center) = setup(table, players: 4)
        let a = TrickPileLayout.placements(piles: ["won0", "won1"], numPlayers: 4, mySeat: 0, recorded: [:], table: table, seatBox: box, center: center)
        let b = TrickPileLayout.placements(piles: ["won0", "won1"], numPlayers: 4, mySeat: 0, recorded: [:], table: table, seatBox: box, center: center)
        #expect(a == b)
    }

    @Test func onePilePerTeamAtATeamMembersSeat() {
        let order = [0, 1, 2, 3]
        let mine = TrickPileLayout.ownerSeat(pileID: "won0", numPlayers: 4, mySeat: 0, order: order, recorded: [:])
        let theirs = TrickPileLayout.ownerSeat(pileID: "won1", numPlayers: 4, mySeat: 0, order: order, recorded: [:])
        #expect(mine == 0 && theirs == 1)
    }

    @Test func ownerIsFirstTakerAndStaysFixed() {
        var owners = TeamPileOwners()
        let c = ctx("ristikontra", me: 0, piles: ["trick", "won0", "won1"])
        owners.record(events: [ev(["type": "trickWon", "winner": 2, "team": 0, "cards": cards("9H")])], context: c)
        #expect(owners.recorded["won0"] == 2)
        // Myöhempi tikki toisen joukkueen jäsenelle ei siirrä pinoa.
        owners.record(events: [ev(["type": "trickWon", "winner": 0, "team": 0, "cards": cards("9C")])], context: c)
        #expect(owners.recorded["won0"] == 2)
        let seat = TrickPileLayout.ownerSeat(pileID: "won0", numPlayers: 4, mySeat: 0, order: [0, 1, 2, 3], recorded: owners.recorded)
        #expect(seat == 2)
        // Tyhjä pino unohdetaan (uusi jako).
        owners.prune(piles: [PileView(id: "won0", label: "", count: 0)])
        #expect(owners.recorded["won0"] == nil)
    }

    @Test func pairCasinoPileFollowsFirstTaker() {
        var owners = TeamPileOwners()
        let c = ctx("kasino", me: 0, piles: ["table", "taken-0", "taken-1"])
        owners.record(events: [ev(["type": "capture", "player": 3, "card": "7H", "take": cards("7S")])], context: c)
        #expect(owners.recorded["taken-1"] == 3)
        #expect(TrickPileLayout.capturedOwner(unit: 1, pileID: "taken-1", numPlayers: 4, mySeat: 0, order: [0, 1, 2, 3], recorded: owners.recorded) == 3)
        // Yksilökasino: yksikkö = paikka.
        #expect(TrickPileLayout.capturedOwner(unit: 1, pileID: "taken-1", numPlayers: 2, mySeat: 0, order: [0, 1], recorded: [:]) == 1)
    }
}

// MARK: Heitetyt kortit

@Suite("Heitetyt kortit")
struct CardThrowTests {
    @Test func poseIsDeterministic() {
        let a = CardThrow.pose(card: Card("9H")!, move: 3, toward: (0, 1), cardWidth: 60)
        let b = CardThrow.pose(card: Card("9H")!, move: 3, toward: (0, 1), cardWidth: 60)
        #expect(a == b)
        #expect(a != CardThrow.pose(card: Card("9H")!, move: 4, toward: (0, 1), cardWidth: 60))
    }

    @Test func rotationAndOffsetStayWithinBounds() {
        for card in ["2C", "9H", "QS", "AD", "TH"].compactMap(Card.init) {
            for move in 0..<40 {
                let p = CardThrow.pose(card: card, move: move, toward: (-1, 0), cardWidth: 60)
                #expect(abs(p.degrees) <= CardThrow.maxDegrees)
                let m = CardThrow.maxOffset(cardWidth: 60)
                #expect(abs(p.dx) <= m.x + 0.001)
                #expect(abs(p.dy) <= 0.04 * 60 + 0.001) // suunta (-1, 0): pystysuunnassa vain hajonta
            }
        }
    }

    @Test func offsetLeansTowardThePlayersSeat() {
        let order = [0, 1, 2, 3]
        let dirs = ThrowContext.directions(order: order)
        for seat in order {
            let d = dirs[seat]!
            for card in ["2C", "9H", "QS", "AD", "TH", "5S"].compactMap(Card.init) {
                for move in 0..<30 {
                    let p = CardThrow.pose(card: card, move: move, toward: (d.x, d.y), cardWidth: 60)
                    #expect(p.dx * d.x + p.dy * d.y > 0, "seat \(seat) \(card.code)#\(move)")
                }
            }
        }
        // Oma paikka alhaalla (y+), vastapäinen ylhäällä (y-), sivupaikat vasemmalla/oikealla.
        #expect(dirs[0]!.y > 0.9 && dirs[2]!.y < -0.9)
        #expect(dirs[1]!.x < -0.9 && dirs[3]!.x > 0.9)
    }

    @Test func ledgerRecordsWhoPlayedAndPoseUsesIt() {
        var ledger = PlayLedger()
        let c = ctx("ristikontra", piles: ["trick", "deck"])
        ledger.record(events: [ev(["type": "play", "player": 2, "cards": cards("9H")]),
                               ev(["type": "play", "player": 1, "cards": cards("8H")])], context: c)
        #expect(ledger.seat(of: Card("9H")!, in: "trick") == 2)
        let tc = ThrowContext(ledger: ledger, directions: ThrowContext.directions(order: [0, 1, 2, 3]))
        let top = tc.pose(pileID: "trick", card: Card("9H")!, index: 0, cardWidth: 60)!
        #expect(top.dy < 0) // vastapäinen pelaaja ylhäällä
        #expect(tc.pose(pileID: "table", card: Card("9H")!, index: 0, cardWidth: 60) == nil) // kasinon pöytä ei heitetä
        #expect(CardThrow.isThrownPile("pile") && CardThrow.isThrownPile("discard") && !CardThrow.isThrownPile("table") && !CardThrow.isThrownPile("row-H"))
    }

    @Test func playOrderStaysVisibleBecauseCardsOverlap() {
        // Peräkkäiset kortit ovat aina päällekkäin (myöhempi päällä), pahimmillakin vastakkaisiin suuntiin heitettyinä.
        for cw in [44.0, 65.0, 104.0] {
            let step = TableLayout.pileStep(count: 4, cardWidth: CGFloat(cw), available: 300)
            let dirs = ThrowContext.directions(order: [0, 1, 2, 3])
            for card in ["2C", "9H", "QS"].compactMap(Card.init) {
                for seatA in 0..<4 {
                    for seatB in 0..<4 {
                        let a = CardThrow.pose(card: card, move: 0, toward: (dirs[seatA]!.x, dirs[seatA]!.y), cardWidth: CGFloat(cw))
                        let b = CardThrow.pose(card: card, move: 1, toward: (dirs[seatB]!.x, dirs[seatB]!.y), cardWidth: CGFloat(cw))
                        let ra = CGRect(x: a.dx, y: a.dy, width: cw, height: cw * 1.4)
                        let rb = CGRect(x: Double(step) + b.dx, y: b.dy, width: cw, height: cw * 1.4)
                        #expect(ra.intersects(rb))
                    }
                }
            }
        }
    }
}

// MARK: Ristikontra: nosto heti oman lyönnin jälkeen

@Suite("Ristikontra: nosto heti lyönnin jälkeen")
struct RistikontraImmediateDrawTests {
    let piles = ["trick", "deck", "won0", "won1"]

    private func plan(me: Int, _ events: [JSONValue]) -> [CardFlight] {
        FlightPlanner.flights(for: events, context: ctx("ristikontra", me: me, piles: piles), reduceMotion: false)
    }

    @Test func opponentDrawsFromDeckRightAfterOwnPlayBeforeTrickIsWon() {
        let events = [
            ev(["type": "play", "player": 1, "cards": cards("9H")]),
            ev(["type": "drawCount", "player": 1, "count": 1]),
            ev(["type": "play", "player": 2, "cards": cards("8H")]),
            ev(["type": "drawCount", "player": 2, "count": 1]),
            ev(["type": "trickWon", "winner": 1, "team": 1, "cards": cards("9H", "8H")]),
        ]
        let fs = plan(me: 0, events)
        let draws = fs.filter { $0.from == .pile("deck") && $0.to == .seat(1) }
        let firstPlay = fs.first { $0.to == .seatShow(1) }!
        let firstLanding = fs.first { $0.to.pileID == "trick" && $0.card == Card("9H") }!
        #expect(draws.count == 1)
        // Nosto alkaa vasta lyönnin laskeuduttua pöytään ja ennen seuraavan pelaajan lyöntiä.
        #expect(draws[0].delay >= firstLanding.delay + firstLanding.duration - 0.001)
        #expect(draws[0].delay > firstPlay.delay)
        let nextPlay = fs.first { $0.to == .seatShow(2) }!
        #expect(draws[0].delay < nextPlay.delay)
        // Tikin keräys vasta kaiken jälkeen.
        let collect = fs.filter { $0.flipToBack }
        #expect(!collect.isEmpty && collect.allSatisfy { $0.delay > nextPlay.delay })
    }

    @Test func drawerSeesOwnCardFlyFromDeckToHand() {
        let events = [
            ev(["type": "play", "player": 0, "cards": cards("9H")]),
            ev(["type": "draw", "player": 0, "cards": cards("KS"), "visibleTo": .array([.int(0)])]),
            ev(["type": "drawCount", "player": 0, "count": 1]),
        ]
        let fs = plan(me: 0, events)
        let draws = fs.filter { $0.from == .pile("deck") }
        #expect(draws.count == 1) // yksityinen + julkinen tapahtuma animoidaan kerran
        #expect(draws[0].to == .seat(0) && draws[0].card == Card("KS"))
    }

    @Test func drawHidesCardInHandUntilLandingViaGate() {
        // Uusi kortti kädessä ei näy ennen saapumista (kädessä jo uusi kortti, lento kesken).
        let v = BaseView(game: "ristikontra", viewer: .seat(0), numPlayers: 4, players: [
            PlayerView(handCount: 3, hand: ["2C", "3C", "KS"]), PlayerView(handCount: 3), PlayerView(handCount: 3), PlayerView(handCount: 3),
        ], piles: [])
        let fs = plan(me: 0, [ev(["type": "draw", "player": 0, "cards": cards("KS"), "visibleTo": .array([.int(0)])])])
        let batch = FlightBatch(id: 1, flights: fs)
        let before = HiddenArrivals.make(batches: [batch], landed: [], mySeat: 0)
        #expect(DealGate.visibleHandCounts(view: v, mySeat: 0, hidden: before)[0] == 2)
        let after = HiddenArrivals.make(batches: [batch], landed: [HiddenArrivals.landedKey(1, fs[0].id)], mySeat: 0)
        #expect(DealGate.visibleHandCounts(view: v, mySeat: 0, hidden: after)[0] == 3)
    }
}
