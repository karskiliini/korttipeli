import SwiftUI
import KorttipeliCore

/// Vastustajan käsiviuhka (selkäpuoli ylöspäin): leveys kertoo korttimäärän.
enum OpponentFanLayout {
    static let maxFan = 13
    /// Korttien väli kortin leveyksinä.
    static let stepRatio = 0.3

    /// Viuhkan kokonaisleveys kortin leveyksinä; yli `maxFan` korttia tiivistyy samaan leveyteen.
    static func widthRatio(count: Int) -> Double {
        count <= 0 ? 0 : 1 + Double(count - 1) * step(count: count)
    }

    static func step(count: Int) -> Double {
        count <= maxFan ? stepRatio : stepRatio * Double(maxFan - 1) / Double(count - 1)
    }
}

struct OpponentHandView: View {
    @Environment(\.kpReduceMotion) private var reduceMotion
    let count: Int
    var cardWidth: CGFloat = 12

    var body: some View {
        let step = CGFloat(OpponentFanLayout.step(count: count)) * cardWidth
        let angles = TableLayout.fanAngles(count: count, step: 4, maxTotal: 36)
        ZStack(alignment: .leading) {
            ForEach(0..<count, id: \.self) { i in
                CardBackView(width: cardWidth)
                    .rotationEffect(.degrees(angles[i]), anchor: .bottom)
                    .offset(x: CGFloat(i) * step)
                    .transition(.asymmetric(insertion: .scale.combined(with: .opacity), removal: .opacity))
            }
        }
        .frame(width: cardWidth * CGFloat(OpponentFanLayout.widthRatio(count: count)), height: cardWidth * 1.5, alignment: .leading)
        .animation(.snappy(duration: 0.3).unless(reduceMotion), value: count)
        .accessibilityHidden(true)
    }
}
