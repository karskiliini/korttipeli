import SwiftUI
import KorttipeliCore

/// Kaatonipun piirto (docs/kaatoanimaatiot.md 2, C-E): pinon näkyvät kortit liukuvat pinon keskelle ja suoristuvat (C), nippu
/// kääntyy selkä ylöspäin (D) ja liukuu pöydän ulkopuolelle häipyen (E). Piirretään lentokerroksen päälle; pino on tyhjä koko ajan.
/// Aika lasketaan `start`ista (vaiheen aikajanan hetki, jolloin `plan.showAt == 0` vastaa vaiheen alkua).
struct BurnStackView: View {
    let plan: BurnPlan
    /// Vaiheen alkuhetki; `plan`in ajat ovat sekunteja siitä.
    let start: Date
    /// Pinon ankkuri lentokerroksen koordinaateissa.
    let pile: CGRect
    let cardWidth: CGFloat
    /// Liu'un päätepiste: kaatopakan ankkuri (`FlightAnchors.discardPile`).
    let exit: CGPoint
    var finnishIndex = false
    @Environment(\.throwContext) private var throwContext

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 60.0)) { ctx in
            let t = ctx.date.timeIntervalSince(start)
            if plan.spriteActive(at: t) {
                sprite(t: t)
            }
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }

    private func sprite(t: Double) -> some View {
        let shown = Array(plan.cards.suffix(PileHeap.shownCount))
        let first = max(0, plan.count - shown.count)
        let slide = plan.reducedMotion ? 0 : Self.ease(plan.slideProgress(at: t))
        let flip = plan.flipProgress(at: t)
        let v = BurnPlan.slideVector(pile: pile, discard: exit)
        let dx = v.dx * slide
        let dy = v.dy * slide
        let underCount = min(max(0, plan.count - shown.count), BurnPlan.maxAnimated - shown.count)
        return ZStack {
            // Pinon pohjalla olevat kortit: siisti nippu (ei poseeraa).
            ForEach(0..<underCount, id: \.self) { i in
                face(nil, flip: flip).offset(x: CGFloat(i) * 0.6, y: -CGFloat(i) * 0.6)
            }
            ForEach(Array(shown.enumerated()), id: \.offset) { i, card in
                // k = 0 on päällimmäinen kortti.
                let k = shown.count - 1 - i
                let g = Self.ease(plan.gatherProgress(at: t, card: k))
                let pose = card.flatMap { throwContext?.heapPose(pileID: plan.pileID, card: $0, index: first + i, cardWidth: cardWidth) }
                    ?? card.map { PileHeap.pose(card: $0, move: first + i, toward: nil, cardWidth: cardWidth) }
                face(card, flip: flip)
                    .rotationEffect(.degrees((pose?.degrees ?? 0) * (1 - g)))
                    .offset(x: CGFloat(pose?.dx ?? 0) * CGFloat(1 - g), y: CGFloat(pose?.dy ?? 0) * CGFloat(1 - g))
                    .zIndex(Double(i))
            }
        }
        .frame(width: cardWidth, height: cardWidth * 1.4)
        .offset(x: dx, y: dy)
        .opacity(plan.opacity(at: t))
        .position(x: pile.midX, y: pile.midY)
    }

    /// Kasvot -> selkä. Reduce Motion: ristihäivytys; muuten kääntö pystyakselin ympäri.
    @ViewBuilder
    private func face(_ card: Card?, flip: Double) -> some View {
        if plan.reducedMotion {
            ZStack {
                if let card { CardFaceView(card: card, width: cardWidth, finnishIndex: finnishIndex).opacity(1 - flip) }
                CardBackView(width: cardWidth).opacity(card == nil ? 1 : flip)
            }
        } else {
            ZStack {
                if let card {
                    CardFaceView(card: card, width: cardWidth, finnishIndex: finnishIndex).opacity(flip < 0.5 ? 1 : 0)
                    CardBackView(width: cardWidth).rotation3DEffect(.degrees(180), axis: (x: 0, y: 1, z: 0)).opacity(flip < 0.5 ? 0 : 1)
                } else {
                    CardBackView(width: cardWidth)
                }
            }
            .rotation3DEffect(.degrees(180 * flip), axis: (x: 0, y: 1, z: 0))
        }
    }

    static func ease(_ p: Double) -> Double { p * p * (3 - 2 * p) }
}

/// B: kaatavan yhdistelmän korostus pinossa (kultainen kehys; muut kortit himmenevät).
struct BurnHighlight: Equatable, Sendable {
    var pileID: String
    var cards: Set<Card>
    /// Korostettavat kortit alimmaisesta päällimmäiseen (neljän liu'utuksen järjestys).
    var ordered: [Card] = []
    /// Pulssin skaala (1 = ei pulssia).
    var scale: Double = 1
    /// Neljän liuku ulospäin 0...1.
    var spread: Double = 0

    /// Kortin vaakasiirtymä neljän liu'utuksessa: kortit asettuvat rinnakkain pinon keskeltä ulospäin.
    func spreadOffset(of card: Card, cardWidth: CGFloat) -> CGFloat {
        guard spread > 0, let i = ordered.firstIndex(of: card) else { return 0 }
        return (CGFloat(i) - CGFloat(ordered.count - 1) / 2) * cardWidth * 0.55 * CGFloat(spread)
    }
}

private struct BurnHighlightKey: EnvironmentKey { static let defaultValue: BurnHighlight? = nil }
extension EnvironmentValues {
    var burnHighlight: BurnHighlight? {
        get { self[BurnHighlightKey.self] }
        set { self[BurnHighlightKey.self] = newValue }
    }
}
