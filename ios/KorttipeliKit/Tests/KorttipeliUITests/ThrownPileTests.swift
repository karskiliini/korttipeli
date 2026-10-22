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
private func card(_ c: String) -> Card { Card(c)! }

// MARK: Kaato / nosto vasta lyönnin laskeuduttua

@Suite("Kaato ja pinon nosto alkavat vasta lyönnin laskeuduttua")
struct BurnAfterLandingTests {
    private func ctx(me: Int?, known: [String: [Card]] = [:]) -> FlightContext {
        FlightContext(game: "paskahousu", mySeat: me, numPlayers: 3, pileIDs: ["deck", "pile", "removed"], knownPiles: known)
    }

    /// Lyönnin viimeisen lennon (myös muiden käännä-suurenna-tauko-vaihe) loppu.
    private func playEnd(_ fs: [CardFlight]) -> Double {
        fs.filter { f in
            if case .seatShow = f.to { return true }
            return f.to.pileID == "pile"
        }.map { $0.delay + $0.duration + $0.linger }.max() ?? 0
    }

    private func check(_ code: String, player: Int, me: Int?) {
        let events = [ev(["type": "play", "player": .int(player), "cards": cards(code)]), ev(["type": "burn", "count": 4])]
        let fs = FlightPlanner.flights(for: events, context: ctx(me: me), reduceMotion: false)
        let burn = fs.filter { $0.to.pileID == "removed" }
        let landed = playEnd(fs)
        #expect(!burn.isEmpty && landed > 0, "\(code) pelaaja \(player)")
        // Kaatolento (ja siten pidätys + "Kaato!") alkaa vasta lyönnin laskeuduttua + pidätys.
        #expect(burn.allSatisfy { $0.delay >= landed + BurnLogic.flightDelay - 1e-9 }, "\(code) pelaaja \(player): kaato ennen laskeutumista")
        // Pidätyksen alku (BurnLogic: delay - flightDelay) on lyönnin laskeutumisen jälkeen.
        #expect((burn.map(\.delay).min() ?? 0) - BurnLogic.flightDelay >= landed - 1e-9)
    }

    @Test func aceAndTenBurnOnlyAfterOwnPlayLanded() {
        check("AS", player: 0, me: 0)
        check("TH", player: 0, me: 0)
    }

    @Test func aceAndTenBurnOnlyAfterOthersShowcaseLanded() {
        // Muiden lyönnissä kortti kääntyy, suurenee ja pysähtyy ennen pinoon liukumista: kaato odottaa senkin.
        check("AS", player: 1, me: 0)
        check("TH", player: 2, me: 0)
        let fs = FlightPlanner.flights(for: [ev(["type": "play", "player": 1, "cards": cards("AS")]), ev(["type": "burn", "count": 2])],
                                       context: ctx(me: 0), reduceMotion: false)
        let show = fs.first { if case .seatShow = $0.to { true } else { false } }!
        let toPile = fs.first { $0.to.pileID == "pile" }!
        #expect(toPile.delay >= show.delay + show.duration + show.linger - 1e-9)
    }

    @Test func drawAfterBurnWaitsForBurnToFinish() {
        let events = [ev(["type": "play", "player": 0, "cards": cards("AS")]), ev(["type": "burn", "count": 3]),
                      ev(["type": "drawn", "player": 0, "cards": cards("5C")])]
        let fs = FlightPlanner.flights(for: events, context: ctx(me: 0), reduceMotion: false)
        let burnEnd = fs.filter { $0.to.pileID == "removed" }.map { $0.delay + $0.duration }.max() ?? 0
        let draw = fs.filter { $0.from.pileID == "deck" }
        #expect(!draw.isEmpty && draw.allSatisfy { $0.delay >= burnEnd - 1e-9 })
    }

    @Test func pickUpWaitsForPrecedingPlayToLand() {
        let events = [ev(["type": "play", "player": 1, "cards": cards("9H")]), ev(["type": "pickUp", "player": 0, "count": 2])]
        let c = ctx(me: 0, known: ["pile": [card("4C")]])
        let fs = FlightPlanner.flights(for: events, context: c, reduceMotion: false)
        let land = fs.filter { $0.to.pileID == "pile" }.map { $0.delay + $0.duration }.max() ?? 0
        let pick = fs.filter { $0.from.pileID == "pile" }
        #expect(!pick.isEmpty && pick.allSatisfy { $0.delay >= land - 1e-9 })
    }

    @Test func pickUpKeepsPileVisibleUntilItsFlightStarts() {
        // Nosto pidättää pinon: lyöty kortti laskeutuu pinoon, ja pino näkyy kokonaan kunnes kortit lähtevät kädelle.
        let events = [ev(["type": "play", "player": 1, "cards": cards("9H")]), ev(["type": "pickUp", "player": 0, "count": 2])]
        let c = ctx(me: 0, known: ["pile": [card("4C")]])
        let batch = FlightBatch(id: 1, flights: FlightPlanner.flights(for: events, context: c, reduceMotion: false))
        let holds = TrickHold.holds(batch: batch, known: c.knownPiles)
        let hold = holds.first { $0.pileID == "pile" }
        #expect(hold != nil)
        #expect(hold?.cards.contains(card("4C")) == true && hold?.cards.contains(card("9H")) == true)
        let land = batch.flights.filter { $0.to.pileID == "pile" }.map { $0.delay + $0.duration }.max() ?? 0
        #expect((hold?.release ?? 0) >= land - 1e-9)
    }

    @Test func burnStateRemembersRemovedCountBeforeTheEvents() {
        let memory = PileMemory()
        memory.record([PileView(id: "removed", label: "Poistetut", count: 5)], eventCount: 10)
        // Kaatotapahtumat (10 -> 12) ja niiden jälkeinen näkymä (poistettuja 9) tallentuvat uudella tapahtumalaskurilla.
        memory.record([PileView(id: "removed", label: "Poistetut", count: 9)], eventCount: 12)
        #expect(memory.count(of: "removed", before: 10) == 5)
        #expect(memory.count(of: "removed", before: 12) == 9)
        #expect(memory.count(of: "puuttuu", before: 10) == nil)
    }
}

// MARK: Lyödyt kortit heitetään selvästi hajalleen

@Suite("Pelipakan kortit heitetään hajalleen")
struct PileHeapTests {
    private let deck = (["2", "3", "4", "5", "6", "7", "8", "9", "T", "J", "Q", "K", "A"]).flatMap { r in ["S", "H", "D", "C"].map { r + $0 } }.map(card)

    private func dir(_ seat: Int, of n: Int) -> (x: Double, y: Double) { CardThrow.direction(slot: seat, count: n) }

    @Test func poseIsDeterministic() {
        let a = PileHeap.pose(card: card("9H"), move: 7, toward: dir(1, of: 4), cardWidth: 60)
        #expect(a == PileHeap.pose(card: card("9H"), move: 7, toward: dir(1, of: 4), cardWidth: 60))
        #expect(a != PileHeap.pose(card: card("9H"), move: 8, toward: dir(1, of: 4), cardWidth: 60))
    }

    @Test func everyCardIsClearlyTiltedWithinLimits() {
        for k in 0..<80 {
            let p = PileHeap.pose(card: deck[k % deck.count], move: k, toward: nil, cardWidth: 60)
            #expect(abs(p.degrees) >= PileHeap.minDegrees - 1e-9 && abs(p.degrees) <= PileHeap.maxDegrees + 1e-9, "kortti \(k): \(p.degrees)")
        }
        // Sekä myötä- että vastapäivään.
        let signs = Set((0..<40).map { PileHeap.pose(card: deck[$0], move: $0, toward: nil, cardWidth: 60).degrees > 0 })
        #expect(signs == [true, false])
    }

    @Test func visibleCardsAreSpreadApartForAnyThrowers() {
        // Mikä tahansa 5 peräkkäistä korttia (mitkä tahansa lyöjät 2–4 pelaajan pöydässä): keskipisteet erillään, jotta
        // jokaisen kortin erottaa (ei siististi toisensa päällä).
        let w: CGFloat = 60
        var worst = Double.infinity
        for players in 2...4 {
            for start in 0..<30 {
                for pattern in 0..<(players * players * players) {
                    let poses = (0..<PileHeap.shownCount).map { j -> ThrowPose in
                        let seat = (pattern / Int(pow(Double(players), Double(j % 3)))) % players
                        let k = start + j
                        return PileHeap.pose(card: deck[k % deck.count], move: k, toward: dir(seat, of: players), cardWidth: w)
                    }
                    for i in 0..<poses.count { for j in (i + 1)..<poses.count {
                        worst = min(worst, hypot(poses[i].dx - poses[j].dx, poses[i].dy - poses[j].dy))
                    } }
                }
            }
        }
        #expect(worst >= 0.2 * Double(w), "pienin kahden kortin keskipisteiden etäisyys \(worst) pt")
    }

    @Test func throwerSideShiftsTheCard() {
        // Lyöjän puolelle: sama kortti ja siirto, eri lyöjä -> eri paikka; suunta painottaa lyöjää kohti.
        let bottom = PileHeap.pose(card: card("9H"), move: 3, toward: (0, 1), cardWidth: 60)
        let top = PileHeap.pose(card: card("9H"), move: 3, toward: (0, -1), cardWidth: 60)
        #expect(bottom.dy > top.dy)
        let right = PileHeap.pose(card: card("9H"), move: 3, toward: (1, 0), cardWidth: 60)
        let left = PileHeap.pose(card: card("9H"), move: 3, toward: (-1, 0), cardWidth: 60)
        #expect(right.dx > left.dx)
    }

    @Test func allPosesFitInTheHeapFrame() {
        let w: CGFloat = 70
        let size = PileHeap.size(cardWidth: w)
        for k in 0..<120 {
            for seat in 0..<4 {
                let p = PileHeap.pose(card: deck[k % deck.count], move: k, toward: dir(seat, of: 4), cardWidth: w)
                // Kortin keskipiste kehyksen keskellä; kierretty kortti ei ylitä kehystä merkittävästi (kierron varaus).
                #expect(abs(p.dx) + Double(w) / 2 <= Double(size.width) / 2 + 0.2 * Double(w))
                #expect(abs(p.dy) + Double(w) * 0.7 <= Double(size.height) / 2 + 0.4 * Double(w))
            }
        }
    }

    @Test func showsTopFiveOfLargerPile() {
        let pile = Array(deck.prefix(12))
        #expect(PileHeap.shown(pile) == Array(pile.suffix(5)))
        #expect(PileHeap.shown(Array(pile.prefix(3))) == Array(pile.prefix(3)))
        #expect(PileHeap.shownCount == 5)
    }

    @Test func throwPilesIncludeDiscardPileOfSevensGame() {
        for id in ["pile", "discard", "trick"] { #expect(CardThrow.isThrownPile(id)) }
        for id in ["table", "row-S-hi", "removed", "deck"] { #expect(!CardThrow.isThrownPile(id)) }
    }
}

// MARK: Seiskanvaihdon lyöntipakka: aiemmat kortit pysyvät näkyvissä

@Suite("Seiskanvaihdon lyöntipakka näyttää aiemmat kortit")
struct SevensDiscardTrailTests {
    private let c = FlightContext(game: "seiskanvaihto", mySeat: 0, numPlayers: 3, pileIDs: ["stock", "discard"])

    /// Palvelin kertoo lyöntipakasta vain päällimmäisen kortin (cards = [top]) ja koko määrän.
    private func serverPile(top: String, count: Int) -> PileView { PileView(id: "discard", label: "Pöytä", cards: [top], count: count) }

    @Test func playsAccumulateIntoVisibleTrail() {
        var ledger = PlayLedger()
        ledger.observe(piles: [serverPile(top: "8S", count: 1)])
        ledger.record(events: [ev(["type": "play", "player": 1, "cards": cards("9S")])], context: c)
        ledger.record(events: [ev(["type": "play", "player": 2, "cards": cards("JS")])], context: c)
        let resolved = ledger.resolved(serverPile(top: "JS", count: 3))
        #expect(resolved.visibleCards.map(\.code) == ["8S", "9S", "JS"])
        #expect(resolved.count == 3)
    }

    @Test func notShownWhileServerStillShowsOlderTop() {
        // Tapahtuma ehtii ennen näkymää: vanha päällimmäinen ei vastaa viimeistä lyötyä -> palvelimen kortit sellaisenaan.
        var ledger = PlayLedger()
        ledger.observe(piles: [serverPile(top: "8S", count: 1)])
        ledger.record(events: [ev(["type": "play", "player": 1, "cards": cards("9S")])], context: c)
        #expect(ledger.resolved(serverPile(top: "8S", count: 1)).visibleCards.map(\.code) == ["8S"])
    }

    @Test func trailFollowsPileSizeAfterReshuffle() {
        var ledger = PlayLedger()
        ledger.observe(piles: [serverPile(top: "8S", count: 1)])
        for (p, code) in [(1, "9S"), (2, "JS"), (0, "QS")] {
            ledger.record(events: [ev(["type": "play", "player": .int(p), "cards": cards(code)])], context: c)
        }
        // Sekoitus: pinoon jää vain päällimmäinen.
        #expect(ledger.resolved(serverPile(top: "QS", count: 1)).visibleCards.map(\.code) == ["QS"])
        ledger.record(events: [ev(["type": "play", "player": 1, "cards": cards("KS")])], context: c)
        #expect(ledger.resolved(serverPile(top: "KS", count: 2)).visibleCards.map(\.code) == ["QS", "KS"])
    }

    @Test func fullServerPileIsUsedAsIs() {
        // Paskahousun pino: palvelin kertoo kaikki kortit -> historiaa ei tarvita.
        let p = PileView(id: "pile", label: "Pino", cards: ["4H", "6H", "9C"], count: 3)
        #expect(PlayLedger().resolved(p) == p)
        // Kasinon pöytä ei ole heitettävä pino.
        let t = PileView(id: "table", label: "Pöytä", cards: ["4H"], count: 5)
        #expect(PlayLedger().resolved(t) == t)
    }

    @Test func latePlayersWithoutHistoryFallBackToTopOnly() {
        #expect(PlayLedger().resolved(serverPile(top: "JS", count: 9)).visibleCards.map(\.code) == ["JS"])
    }

    @Test func discardHeapShowsAtMostFiveRecent() {
        var ledger = PlayLedger()
        ledger.observe(piles: [serverPile(top: "2S", count: 1)])
        let codes = ["3S", "4S", "5S", "6S", "7S", "8S", "9S"]
        for (i, code) in codes.enumerated() {
            ledger.record(events: [ev(["type": "play", "player": .int(i % 3), "cards": cards(code)])], context: c)
        }
        let shown = PileHeap.shown(ledger.resolved(serverPile(top: "9S", count: 8)).visibleCards)
        #expect(shown.map(\.code) == ["5S", "6S", "7S", "8S", "9S"])
    }
}
