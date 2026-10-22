import SwiftUI
import KorttipeliCore

/// Lyöntipakan tutkiminen viuhkana (SPEC §10): pitkä painallus (iOS) tai hover (macOS/osoitin) levittää pakan siistiksi
/// viuhkaksi lyöntijärjestyksessä; vapautus palauttaa pinoksi. Ei muuta pelitilaa. Pöytäasetus `pileInspect`.
enum PileFanLayout {
    struct Result: Equatable {
        /// Korttien keskipisteet lyöntijärjestyksessä (vasemmalta oikealle, rivi riviltä alaspäin), alueen vasemmasta yläkulmasta.
        var centers: [CGPoint]
        var size: CGSize
        var columns: Int
        var rows: Int
    }

    /// Kortit yhdelle riville limittäin; jos ne eivät mahdu minimivälillä, rivitetään. Kokonaisuus pysyy `available`-alueessa.
    static func layout(count: Int, cardWidth: CGFloat, available: CGSize) -> Result {
        guard count > 0 else { return Result(centers: [], size: .zero, columns: 0, rows: 0) }
        let ch = cardWidth * 1.4
        let minStep = cardWidth * 0.34
        let prefStep = cardWidth * 0.62
        let fit = max(1, Int(((available.width - cardWidth) / minStep).rounded(.down)) + 1)
        let cols = max(1, min(count, fit))
        let rows = (count + cols - 1) / cols
        let step = cols > 1 ? min(prefStep, (available.width - cardWidth) / CGFloat(cols - 1)) : 0
        let rowStep = rows > 1 ? min(ch * 0.72, max(ch * 0.3, (available.height - ch) / CGFloat(rows - 1))) : 0
        let width = cardWidth + step * CGFloat(cols - 1)
        let height = ch + rowStep * CGFloat(rows - 1)
        let centers = (0..<count).map { i in
            let col = i % cols, row = i / cols
            // Viimeinen rivi keskitetään, jotta viuhka näyttää siistiltä.
            let inRow = row == rows - 1 ? count - row * cols : cols
            let rowWidth = cardWidth + step * CGFloat(inRow - 1)
            let x = (width - rowWidth) / 2 + cardWidth / 2 + step * CGFloat(col)
            return CGPoint(x: x, y: ch / 2 + rowStep * CGFloat(row))
        }
        return Result(centers: centers, size: CGSize(width: width, height: height), columns: cols, rows: rows)
    }

    /// Pinot, joiden viuhka avataan: pelipakka, tikki, hylkypakka (heitettävät pinot) – ei kasinon pöytää eikä seiskarivejä.
    static func isInspectable(pileID: String, cardCount: Int, enabled: Bool) -> Bool {
        enabled && cardCount > 0 && CardThrow.isThrownPile(pileID)
    }
}

/// Viuhkan avaus/sulku pöydältä: asetus, ja kutsu pinon hover/painalluksesta.
struct PileInspectControl: Sendable {
    var enabled = false
    var set: @MainActor @Sendable (_ pileID: String, _ open: Bool) -> Void = { _, _ in }
}

private struct PileInspectKey: EnvironmentKey { static let defaultValue = PileInspectControl() }
extension EnvironmentValues {
    var pileInspect: PileInspectControl {
        get { self[PileInspectKey.self] }
        set { self[PileInspectKey.self] = newValue }
    }
}

/// Pinon hover (osoitin) ja pitkä painallus (kosketus) avaavat viuhkan; asetus pois -> ei mitään.
struct PileInspectModifier: ViewModifier {
    let pileID: String
    let cardCount: Int
    @Environment(\.pileInspect) private var control
    @GestureState private var pressing = false

    func body(content: Content) -> some View {
        if PileFanLayout.isInspectable(pileID: pileID, cardCount: cardCount, enabled: control.enabled) {
            content
                .onHover { control.set(pileID, $0) }
                #if os(iOS)
                .gesture(
                    LongPressGesture(minimumDuration: 0.3, maximumDistance: 40)
                        .sequenced(before: DragGesture(minimumDistance: 0))
                        .updating($pressing) { value, state, _ in
                            if case .second(true, _) = value { state = true }
                        }
                )
                .onChange(of: pressing) { _, on in control.set(pileID, on) }
                #endif
        } else {
            content
        }
    }
}

/// Viuhka pöydän päällä: kortit liukuvat pinon paikalta riviin ja takaisin. Ei estä syötettä.
struct PileFanOverlay: View {
    let cards: [Card]
    /// Pinon keskipiste ja viuhkan alue (peittävän kerroksen koordinaatit).
    let origin: CGPoint
    let area: CGRect
    let cardWidth: CGFloat
    let open: Bool
    var finnishIndex = false
    @Environment(\.kpReduceMotion) private var reduceMotion
    @State private var expanded = false

    var body: some View {
        let result = PileFanLayout.layout(count: cards.count, cardWidth: cardWidth, available: area.size)
        let topLeft = CGPoint(x: area.midX - result.size.width / 2, y: area.midY - result.size.height / 2)
        let ids = TableLayout.uniqueIDs(cards)
        ZStack {
            RoundedRectangle(cornerRadius: 14, style: .continuous)
                .fill(Color.black.opacity(expanded ? 0.45 : 0))
                .frame(width: area.width, height: area.height)
                .position(x: area.midX, y: area.midY)
            ForEach(Array(zip(ids, cards).enumerated()), id: \.element.0) { i, pair in
                let target = CGPoint(x: topLeft.x + result.centers[i].x, y: topLeft.y + result.centers[i].y)
                CardFaceView(card: pair.1, width: cardWidth, finnishIndex: finnishIndex)
                    .position(expanded ? target : origin)
                    .zIndex(Double(i))
                    .animation(reduceMotion ? nil : .snappy(duration: 0.28).delay(Double(i) * 0.008), value: expanded)
            }
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
        .task {
            await Task.yield()
            if reduceMotion { expanded = open } else { withAnimation(.snappy(duration: 0.28)) { expanded = open } }
        }
        .onChange(of: open) { _, on in
            if reduceMotion { expanded = on } else { withAnimation(.snappy(duration: 0.28)) { expanded = on } }
        }
    }
}
