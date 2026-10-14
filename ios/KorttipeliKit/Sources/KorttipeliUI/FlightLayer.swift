import SwiftUI
import KorttipeliCore

// MARK: Ankkurit

/// Paikkojen, pinojen ja käden kehykset ("seat:N", "pile:<id>", "hand", "center") lentävän kortin koordinaatteihin.
struct FlightAnchorKey: PreferenceKey {
    static let defaultValue: [String: Anchor<CGRect>] = [:]
    static func reduce(value: inout [String: Anchor<CGRect>], nextValue: () -> [String: Anchor<CGRect>]) {
        value.merge(nextValue()) { _, new in new }
    }
}

extension View {
    func flightAnchor(_ key: String) -> some View {
        anchorPreference(key: FlightAnchorKey.self, value: .bounds) { [key: $0] }
    }
}

enum FlightAnchors {
    static func key(_ e: FlightEndpoint, mySeat: Int?) -> [String] {
        switch e {
        case .seat(let i): return i == mySeat ? ["hand", "seat:\(i)", "center"] : ["seat:\(i)", "center"]
        case .pile(let id): return ["pile:\(id)", "center"]
        case .center: return ["center"]
        }
    }
}

// MARK: Näkymät

/// Pöydän päälle piirrettävä kerros: kaikki aktiiviset lentoerät. Ei estä syötettä.
struct FlightOverlay: View {
    let batches: [FlightBatch]
    let anchors: [String: Anchor<CGRect>]
    let mySeat: Int?
    var finnishIndex = false

    var body: some View {
        GeometryReader { geo in
            ZStack {
                ForEach(batches) { batch in
                    ForEach(batch.flights) { flight in
                        if let a = point(flight.from, geo), let b = point(flight.to, geo) {
                            FlyingCardView(flight: flight, from: a, to: b, finnishIndex: finnishIndex)
                        }
                    }
                }
            }
            .frame(width: geo.size.width, height: geo.size.height)
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }

    private func point(_ e: FlightEndpoint, _ geo: GeometryProxy) -> CGPoint? {
        for k in FlightAnchors.key(e, mySeat: mySeat) {
            if let anchor = anchors[k] {
                let r = geo[anchor]
                return CGPoint(x: r.midX, y: r.midY)
            }
        }
        return nil
    }
}

struct FlyingCardView: View {
    let flight: CardFlight
    let from: CGPoint
    let to: CGPoint
    var finnishIndex = false
    /// 0 = odottaa, 1 = lähdössä (näkyy lähteellä), 2 = perillä, 3 = valmis.
    @State private var phase = 0
    private let width: CGFloat = 34

    var body: some View {
        Group {
            if let card = flight.card {
                CardFaceView(card: card, width: width, finnishIndex: finnishIndex)
            } else {
                CardBackView(width: width)
            }
        }
        .scaleEffect(phase == 2 ? 0.8 : 1.1)
        .position(phase >= 2 ? to : from)
        .opacity(phase == 1 || phase == 2 ? 1 : 0)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
        .task {
            try? await Task.sleep(for: .seconds(flight.delay))
            guard !Task.isCancelled else { return }
            phase = 1
            try? await Task.sleep(for: .milliseconds(30))
            withAnimation(.easeInOut(duration: FlightPlanner.flightTime)) { phase = 2 }
            try? await Task.sleep(for: .seconds(FlightPlanner.flightTime))
            phase = 3
        }
    }
}

// MARK: Ottokombinaatioiden valinta

/// Korostus pöytäkorteille: otettavat korostuvat, pöytään jäävät himmenevät (vain esikatselun aikana).
struct CaptureHighlight: Equatable, Sendable {
    var preview: CaptureOption?
}

private struct CaptureHighlightKey: EnvironmentKey { static let defaultValue: CaptureHighlight? = nil }
extension EnvironmentValues {
    var captureHighlight: CaptureHighlight? {
        get { self[CaptureHighlightKey.self] }
        set { self[CaptureHighlightKey.self] = newValue }
    }
}

/// Pöydän päälle: jokainen ottokombinaatio omana valintanappinaan.
/// iOS: ensimmäinen napautus (tai pitkä painallus) esikatselee, toinen napautus vahvistaa. macOS: hover esikatselee, klikkaus vahvistaa.
struct CaptureChooserView: View {
    let options: [CaptureOption]
    @Binding var preview: Int?
    var finnishIndex = false
    let confirm: (CaptureOption) -> Void

    var body: some View {
        VStack(spacing: 4) {
            Text("Ota kortit", bundle: .module)
                .font(.caption2.weight(.semibold)).foregroundStyle(.white)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    ForEach(Array(options.enumerated()), id: \.offset) { i, opt in button(i, opt) }
                }
                .padding(.horizontal, 6)
            }
            #if os(iOS)
            if preview != nil {
                Text("Napauta uudelleen vahvistaaksesi", bundle: .module).font(.caption2).foregroundStyle(.white.opacity(0.85))
            }
            #endif
        }
        .padding(.vertical, 5)
        .background(Color.black.opacity(0.6), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
        .accessibilityElement(children: .contain)
    }

    private func button(_ i: Int, _ opt: CaptureOption) -> some View {
        let on = preview == i
        let names = opt.take.map { EventLoc.current.cardName($0) }.joined(separator: ", ")
        return HStack(spacing: -7) {
            ForEach(Array(opt.take.prefix(5).enumerated()), id: \.offset) { _, c in
                CardFaceView(card: c, width: 20, finnishIndex: finnishIndex)
            }
            if opt.take.count > 5 { Text("+\(opt.take.count - 5)").font(.caption2.bold()).foregroundStyle(.white).padding(.leading, 10) }
        }
        .padding(.horizontal, 7).padding(.vertical, 4)
        .background(on ? Color(hex: 0x1B6B3A) : Color.white.opacity(0.14), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 8, style: .continuous).strokeBorder(on ? Color.yellow : Color.white.opacity(0.35), lineWidth: on ? 2 : 1))
        .contentShape(Rectangle())
        .onHover { inside in if inside { preview = i } else if preview == i { preview = nil } }
        .onTapGesture {
            #if os(macOS)
            confirm(opt)
            #else
            if preview == i { confirm(opt) } else { preview = i }
            #endif
        }
        .onLongPressGesture(minimumDuration: 0.3) { preview = i }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(String(localized: "Ota \(names)", bundle: .module))
        .accessibilityIdentifier("capture-option-\(i)")
        .accessibilityAddTraits(on ? [.isButton, .isSelected] : .isButton)
        .accessibilityAction { confirm(opt) }
    }
}
