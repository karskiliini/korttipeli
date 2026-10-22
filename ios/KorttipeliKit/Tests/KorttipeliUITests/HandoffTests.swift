import Testing
import Foundation
import CoreGraphics
import KorttipeliCore
@testable import KorttipeliUI

/// Lentokopion luovutus pinon korttiin (docs/animaatiojono.md 3.4): ei välähdystä, sama koko ja kierto.
@Suite("Lentokopion luovutus pinon korttiin")
struct HandoffTests {
    @Test func copyStaysVisibleWhenTheTargetAppears() {
        // Vaihe 3 = laskeutunut: kohde tulee näkyviin (onLand), mutta kopio on yhä näkyvissä (opacity 1). Vasta vaihe 4 poistaa sen.
        for phase in [1, 2, 3] { #expect(Handoff.copyVisible(phase: phase, fade: false), "vaihe \(phase)") }
        #expect(!Handoff.copyVisible(phase: 0, fade: false))
        #expect(!Handoff.copyVisible(phase: 4, fade: false))
        #expect(Handoff.copyLinger > 0 && Handoff.copyLinger < 0.2)
    }

    @Test func reduceMotionFadeShowsCopyOnlyAtTheTarget() {
        #expect(!Handoff.copyVisible(phase: 1, fade: true))
        #expect(Handoff.copyVisible(phase: 2, fade: true) && Handoff.copyVisible(phase: 3, fade: true))
        #expect(!Handoff.copyVisible(phase: 4, fade: true))
    }

    @Test func endScaleMatchesTheTargetCardWidth() {
        #expect(Handoff.endScale(targetWidth: Handoff.flightCardWidth) == 1)
        #expect(Handoff.endScale(targetWidth: 51) == 1.5)
        #expect(abs(Handoff.endScale(targetWidth: 40) * Handoff.flightCardWidth - 40) < 1e-9)
    }

    @Test func landingRotationIsTheRotationOfThePileCard() {
        // Lentokopion loppukulma lasketaan samalla kortin järjestysnumerolla kuin pinon kortin asento (`first + j`).
        let heap = ThrowContext()
        for count in [1, 3, 5, 6, 9, 14] {
            let codes = (0..<count).map { ["2C", "3D", "4H", "5S", "6C", "7D", "8H", "9S", "TC", "JD", "QH", "KS", "AC", "2D"][$0] }
            let cards = codes.map { Card($0)! }
            let shown = PileHeap.shown(cards)
            let first = max(0, count - shown.count)
            for (j, card) in shown.enumerated() {
                let i = cards.lastIndex(of: card)!
                let landing = PileHeap.moveIndex(pileCount: count, visibleCount: cards.count, index: i)
                #expect(landing == first + j, "pino \(count), kortti \(j)")
                #expect(heap.heapPose(pileID: "pile", card: card, index: landing, cardWidth: 60)?.degrees
                        == heap.heapPose(pileID: "pile", card: card, index: first + j, cardWidth: 44)?.degrees)
            }
        }
    }
}
