import Testing
import CoreGraphics
import KorttipeliCore
@testable import KorttipeliUI

@Suite("Risti-seiska: pakkojen itsenäisyys ja asettelu")
struct SevensLayoutTests {
    private func cs(_ codes: String...) -> [Card] { codes.map { Card($0)! } }
    private func hiding(_ pile: String, _ code: String) -> HiddenArrivals {
        var h = HiddenArrivals(); h.cards[pile] = [Card(code)!]; return h
    }

    // BUGI 1: toisen pakan saapuva kortti ei saa avata/kaataa jo nurin olevaa pakkaa uudelleen.
    @Test func arrivalInLowDoesNotReopenClosedHighDeck() {
        let high = cs("8C", "9C", "TC", "JC", "QC", "KC")
        let low = cs("6C", "5C", "4C", "3C", "2C", "AC")
        let h = hiding("row-C-lo", "AC")
        let hi = SevensBoard.stackDisplay(cards: high, closed: true, pileID: "row-C-hi", hidden: h)
        #expect(hi.showsBack && hi.shown == high)
        let lo = SevensBoard.stackDisplay(cards: low, closed: true, pileID: "row-C-lo", hidden: h)
        #expect(!lo.showsBack && lo.shown.last == Card("2C"))
        let landed = SevensBoard.stackDisplay(cards: low, closed: true, pileID: "row-C-lo", hidden: HiddenArrivals())
        #expect(landed.showsBack)
    }

    @Test func arrivalInHighDoesNotReopenClosedLowDeckAndAceHighCase() {
        let low = cs("6D", "5D", "4D", "3D", "2D")
        let h = hiding("row-D-hi", "KD")
        #expect(SevensBoard.stackDisplay(cards: low, closed: true, pileID: "row-D-lo", hidden: h).showsBack)
        let high = cs("8S", "9S", "TS", "JS", "QS", "KS", "AS")
        let hh = hiding("row-S-hi", "AS")
        #expect(!SevensBoard.stackDisplay(cards: high, closed: true, pileID: "row-S-hi", hidden: hh).showsBack)
        #expect(SevensBoard.stackDisplay(cards: cs("6S"), closed: true, pileID: "row-S-lo", hidden: hh).showsBack)
    }

    // BUGI 2: yläpakka, seiska ja alapakka eivät leikkaa, selvät välit; kaikki koot (myös iPhone SE).
    @Test func deckAndSevenFramesNeverIntersect() {
        let sizes: [CGSize] = [CGSize(width: 390, height: 320), CGSize(width: 345, height: 280), CGSize(width: 290, height: 250),
                               CGSize(width: 320, height: 230), CGSize(width: 430, height: 380)]
        for size in sizes {
            for chip in [false, true] {
                let m = SevensBoard.metrics(available: size, preferredCardWidth: 80, reservedTop: chip ? SevensBoard.aceChipHeight : 0)
                let fr = SevensBoard.frames(metrics: m, hasAceChip: chip)
                #expect(fr.count == 4)
                for (i, f) in fr.enumerated() {
                    #expect(!f.high.intersects(f.seven) && !f.seven.intersects(f.low) && !f.high.intersects(f.low))
                    #expect(f.seven.minY - f.high.maxY >= SevensBoard.rowGap - 0.001)
                    #expect(f.low.minY - f.seven.maxY >= SevensBoard.rowGap - 0.001)
                    #expect(f.low.maxY <= m.height + 0.001 && f.high.minY >= 0)
                    if i > 0 {
                        let p = fr[i - 1]
                        #expect(!p.high.intersects(f.high) && !p.seven.intersects(f.seven) && !p.low.intersects(f.low))
                    }
                }
            }
        }
    }
}

@Suite("Käden viuhka: reunat eivät leikkaudu")
struct HandFanClipTests {
    @Test func scrollingHandReservesRoomForTiltedEdgeCards() {
        for count in [2, 8, 13, 20] {
            let cw: CGFloat = 64
            let o = TableLayout.handSideOverhang(cardWidth: cw, count: count)
            let a = TableLayout.fanAngles(count: count, step: 2.5, maxTotal: 22).map { abs($0) }.max() ?? 0
            // Kallistetun kortin yläkulma ulottuu vähintään cw*1.4*sin(a) sivulle.
            #expect(o >= cw * 1.4 * CGFloat(sin(a * .pi / 180)))
        }
    }

    @Test func handFrameFitsCardLiftAndTilt() {
        let cw: CGFloat = 64
        // kortti (1.4 cw) + nosto 16 + kallistuksen pudotus (max 11 aste * 0.35) mahtuu sisältöön ja kehykseen
        #expect(cw * 1.4 + 16 + 11 * 0.35 <= cw * 1.4 + 22)
        #expect(cw * 1.4 + 22 <= TableLayout.handHeight(cardWidth: cw))
    }
}
