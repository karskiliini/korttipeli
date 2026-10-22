import Testing
import Foundation
import CoreGraphics
import KorttipeliCore
@testable import KorttipeliUI

/// Pöydän koot (huovan koko): iPhone 390 pt pysty/vaaka, iPad, macOS.
private let feltSizes: [(String, CGSize)] = [
    ("iPhone pysty", CGSize(width: 390, height: 420)),
    ("iPhone pysty matala", CGSize(width: 390, height: 300)),
    ("iPhone vaaka", CGSize(width: 844, height: 240)),
    ("iPad", CGSize(width: 1024, height: 620)),
    ("macOS", CGSize(width: 1200, height: 760)),
]

private func seatRects(count: Int, table: CGSize) -> [CGRect] {
    let scale = TableLayout.seatScale(forTable: table, count: count)
    let box = CGSize(width: TableSeatView.size.width * scale, height: TableSeatView.size.height * scale)
    return (0..<count).map { slot in
        let p = TableLayout.position(slot: slot, count: count, in: table, seatSize: box)
        return CGRect(x: p.x - box.width / 2, y: p.y - box.height / 2, width: box.width, height: box.height)
    }
}

@Suite("Pinojen asettelu: ei peitä paikkoja")
struct PileLayoutTests {
    @Test func centerAreaNeverOverlapsAnySeat() {
        for (name, size) in feltSizes {
            for count in 2...8 {
                let scale = TableLayout.seatScale(forTable: size, count: count)
                let box = CGSize(width: TableSeatView.size.width * scale, height: TableSeatView.size.height * scale)
                let c = TableLayout.centerSize(table: size, seatBox: box, seatCount: count)
                let centre = CGRect(x: (size.width - c.width) / 2, y: (size.height - c.height) / 2, width: c.width, height: c.height)
                for (i, r) in seatRects(count: count, table: size).enumerated() {
                    #expect(!centre.intersects(r), "\(name), \(count) pelaajaa: keskialue \(centre) leikkaa paikan \(i) \(r)")
                }
            }
        }
    }
}

extension PileLayoutTests {
    /// Poistopinoa ei näytetä pöydällä lainkaan (käyttäjän päätös 22.10.): se ei ole keskialueen pinoissa.
    @Test func removedPileIsNotOnTable() {
        let piles = [PileView(id: "deck", label: "Pakka", count: 30), PileView(id: "pile", label: "Pino", cards: ["4H"], count: 1),
                     PileView(id: "removed", label: "Poistetut", count: 5)]
        #expect(TableLayout.centerPiles(piles, game: "paskahousu").map(\.id) == ["deck", "pile"])
        #expect(TableLayout.centerPiles(piles, game: "seiskanvaihto").count == piles.count)
    }

    /// Kaatopakan ankkuri on kanvaksen ulkopuolella (oikealla), keskialueen keskikorkeudella.
    @Test func discardAnchorIsOffCanvas() {
        let canvas = CGSize(width: 400, height: 300)
        let p = FlightAnchors.discardPile(center: CGRect(x: 80, y: 100, width: 200, height: 120), canvas: canvas, cardWidth: 50)
        #expect(p.x == 450)
        #expect(p.y == 160)
        #expect(p.x > canvas.width)
        #expect(FlightAnchors.offTable(center: nil, canvas: canvas, cardWidth: 50) == CGPoint(x: 450, y: 150))
    }

    /// Liukusuunta lasketaan vektorina pino -> kaatopakka; sama pino antaa saman vektorin kaatajasta riippumatta
    /// (BurnPlan ei tunne kaatajaa) ja suunta seuraa pinon sijaintia (ei kovakoodattu oikealle).
    @Test func burnSlideVectorPointsToDiscard() {
        let discard = CGPoint(x: 450, y: 160)
        let pile = CGRect(x: 100, y: 100, width: 40, height: 56)
        let v = BurnPlan.slideVector(pile: pile, discard: discard)
        #expect(v.dx == 450 - 120 && v.dy == 160 - 128)
        // Pino oikeammalla tai vasemmalla / ylempänä: vektori osoittaa aina ankkuriin.
        for r in [CGRect(x: 380, y: 20, width: 40, height: 56), CGRect(x: 500, y: 300, width: 40, height: 56)] {
            let w = BurnPlan.slideVector(pile: r, discard: discard)
            #expect(r.midX + w.dx == discard.x && r.midY + w.dy == discard.y)
        }
    }

    @Test func centerStaysUsableOnPhones() {
        // Kutistus ei saa tehdä keskialueesta käyttökelvotonta tavallisimmilla pelaajamäärillä.
        for (name, size) in feltSizes where size.width <= 400 {
            for count in 2...6 {
                let scale = TableLayout.seatScale(forTable: size, count: count)
                let box = CGSize(width: TableSeatView.size.width * scale, height: TableSeatView.size.height * scale)
                let c = TableLayout.centerSize(table: size, seatBox: box, seatCount: count)
                #expect(c.width >= 140 && c.height >= 85, "\(name), \(count) pelaajaa: \(c)")
            }
        }
    }

    @Test func capturedAndTrickPilesNeverCoverASeat() {
        for (name, size) in feltSizes {
            for n in 2...4 {
                let scale = TableLayout.seatScale(forTable: size, count: n)
                let box = CGSize(width: TableSeatView.size.width * scale, height: TableSeatView.size.height * scale)
                let seats = seatRects(count: n, table: size)
                let pileSize = CGSize(width: 44, height: 58)
                for slot in 0..<n {
                    let pos = TableLayout.position(slot: slot, count: n, in: size, seatSize: box)
                    let at = TableLayout.capturedPilePosition(seat: pos, seatSize: box, pileSize: pileSize, tableWidth: size.width)
                    let r = CGRect(x: at.x - pileSize.width / 2, y: at.y - pileSize.height / 2, width: pileSize.width, height: pileSize.height)
                    for (i, s) in seats.enumerated() {
                        #expect(!r.intersects(s), "\(name), \(n) pelaajaa: ottopino paikan \(slot) vieressä leikkaa paikan \(i)")
                    }
                }
            }
        }
    }
}
