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
        // Yhdistää lapsinäkymien ankkurit (esim. "center"-alueen sisällä olevat pinot); pelkkä anchorPreference korvaisi ne.
        transformAnchorPreference(key: FlightAnchorKey.self, value: .bounds) { $0[key] = $1 }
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

/// Edellisen asettelun muisti: lennon lähtöpaikka on se, missä kohde oli juuri ennen pelinäkymän päivitystä.
final class FlightRects {
    private var cur: [String: CGRect] = [:]
    private var prev: [String: CGRect] = [:]
    private var changedAt: [String: Date] = [:]
    /// Edellinen paikka kelpaa lähteeksi näin kauan muutoksen jälkeen.
    static let memory: TimeInterval = 0.4

    func update(_ rects: [String: CGRect], now: Date = Date()) {
        for (k, v) in rects where cur[k] != v {
            prev[k] = cur[k] ?? v
            cur[k] = v
            changedAt[k] = now
        }
    }

    func source(_ k: String, now: Date = Date()) -> CGRect? {
        if let p = prev[k], let t = changedAt[k], now.timeIntervalSince(t) < Self.memory { return p }
        return cur[k]
    }

    func target(_ k: String) -> CGRect? { cur[k] }
}

/// Pöydän päälle piirrettävä kerros: kaikki aktiiviset lentoerät. Ei estä syötettä.
struct FlightOverlay: View {
    let batches: [FlightBatch]
    let anchors: [String: Anchor<CGRect>]
    let mySeat: Int?
    var finnishIndex = false
    var onLand: (_ batch: Int, _ flight: Int) -> Void = { _, _ in }
    @State private var rects = FlightRects()

    var body: some View {
        GeometryReader { geo in
            let resolved = anchors.mapValues { geo[$0] }
            let _ = rects.update(resolved)
            ZStack {
                ForEach(batches) { batch in
                    ForEach(batch.flights) { flight in
                        if let a = point(flight.from, source: true), let b = point(flight.to, source: false) {
                            FlyingCardView(
                                flight: flight,
                                from: shifted(a, flight.fromOffset),
                                to: shifted(b, flight.toOffset),
                                finnishIndex: finnishIndex
                            ) { onLand(batch.id, flight.id) }
                        }
                    }
                }
            }
            .frame(width: geo.size.width, height: geo.size.height)
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }

    private func point(_ e: FlightEndpoint, source: Bool) -> CGPoint? {
        for k in FlightAnchors.key(e, mySeat: mySeat) {
            if let r = source ? rects.source(k) : rects.target(k) { return CGPoint(x: r.midX, y: r.midY) }
        }
        return nil
    }

    private func shifted(_ point: CGPoint, _ offset: FlightOffset) -> CGPoint {
        CGPoint(x: point.x + offset.x, y: point.y + offset.y)
    }
}

struct FlyingCardView: View {
    let flight: CardFlight
    let from: CGPoint
    let to: CGPoint
    var finnishIndex = false
    var onLand: () -> Void = {}
    /// 0 = odottaa, 1 = lähdössä (näkyy lähteellä), 2 = perillä, 3 = valmis.
    @State private var phase = 0
    /// Lähtöpaikka lukitaan lennon alussa (asettelun muutos ei saa siirtää korttia kesken lennon).
    @State private var frozenFrom: CGPoint?
    /// Käännön kulma: 0 = selkäpuoli, 180 = kasvot (vain `flight.flip`).
    @State private var flipAngle: Double = 0
    private let width: CGFloat = 34

    var body: some View {
        Group {
            ZStack(alignment: .top) {
                Group {
                    if let card = flight.card {
                        if flight.flip {
                            // Käännös: alussa selkäpuoli, puolivälistä kasvot (kasvopuoli peilattu takaisin 180 asteen kierron jäljiltä).
                            ZStack {
                                CardBackView(width: width).opacity(flipAngle < 90 ? 1 : 0)
                                CardFaceView(card: card, width: width, finnishIndex: finnishIndex)
                                    .rotation3DEffect(.degrees(180), axis: (x: 0, y: 1, z: 0))
                                    .opacity(flipAngle < 90 ? 0 : 1)
                            }
                            .rotation3DEffect(.degrees(flipAngle), axis: (x: 0, y: 1, z: 0))
                        } else {
                            CardFaceView(card: card, width: width, finnishIndex: finnishIndex)
                        }
                    } else {
                        CardBackView(width: width)
                    }
                }
                .shadow(color: flight.emphasis ? .yellow.opacity(0.9) : .clear, radius: 7)
                if let cue = flight.cue {
                    Text(cue)
                        .font(.caption.bold())
                        .foregroundStyle(.white)
                        .padding(.horizontal, 7).padding(.vertical, 3)
                        .background(.black.opacity(0.88), in: Capsule())
                        .overlay(Capsule().stroke(.yellow, lineWidth: 1))
                        .offset(y: width * 1.42 + 4)
                        .opacity(phase == 1 || phase == 2 ? 1 : 0)
                }
            }
        }
        .scaleEffect(phase == 2 ? (flight.emphasis ? 1.0 : 0.8) : 1.1)
        .position(phase >= 2 ? to : (frozenFrom ?? from))
        .opacity(phase == 1 || phase == 2 ? 1 : 0)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
        .task {
            try? await Task.sleep(for: .seconds(flight.delay))
            guard !Task.isCancelled else { return }
            frozenFrom = from
            phase = 1
            try? await Task.sleep(for: .milliseconds(30))
            withAnimation(.easeInOut(duration: flight.duration)) {
                phase = 2
                if flight.flip { flipAngle = 180 }
            }
            try? await Task.sleep(for: .seconds(flight.duration + flight.linger))
            phase = 3
            onLand()
        }
    }
}

/// Kortit, jotka ovat vielä lentämässä kohteeseensa: kohdepino/käsi piilottaa ne (opacity 0) kunnes lento laskeutuu.
struct HiddenArrivals: Equatable, Sendable {
    /// Pinon tunniste (tai "hand") -> piilotettavat kortit.
    var cards: [String: Set<Card>] = [:]

    func isHidden(_ card: Card, in key: String) -> Bool { cards[key]?.contains(card) == true }

    static func make(batches: [FlightBatch], landed: Set<String>, mySeat: Int?) -> HiddenArrivals {
        var d: [String: Set<Card>] = [:]
        for b in batches {
            for f in b.flights where !landed.contains(landedKey(b.id, f.id)) {
                guard let card = f.card else { continue }
                switch f.to {
                case .pile(let id): d[id, default: []].insert(card)
                case .seat(let s) where s == mySeat: d["hand", default: []].insert(card)
                default: break
                }
            }
        }
        return HiddenArrivals(cards: d)
    }

    static func landedKey(_ batch: Int, _ flight: Int) -> String { "\(batch)-\(flight)" }
}

private struct HiddenArrivalsKey: EnvironmentKey { static let defaultValue = HiddenArrivals() }
extension EnvironmentValues {
    var hiddenArrivals: HiddenArrivals {
        get { self[HiddenArrivalsKey.self] }
        set { self[HiddenArrivalsKey.self] = newValue }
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
    /// Valitsimen likimääräinen korkeus (otsikko/vihje + napit); asettelu varaa tämän oman paikan yläpuolelta.
    static let height: CGFloat = 66
    let options: [CaptureOption]
    @Binding var preview: Int?
    var finnishIndex = false
    var onHoverChange: (Bool) -> Void = { _ in }
    let confirm: (CaptureOption) -> Void

    var body: some View {
        VStack(spacing: 4) {
            #if os(iOS)
            if preview != nil {
                Text("Napauta uudelleen vahvistaaksesi", bundle: .module)
                    .font(.caption2.weight(.semibold)).foregroundStyle(.yellow).lineLimit(1).minimumScaleFactor(0.7)
            } else {
                Text("Ota kortit", bundle: .module).font(.caption2.weight(.semibold)).foregroundStyle(.white)
            }
            #else
            Text("Ota kortit", bundle: .module).font(.caption2.weight(.semibold)).foregroundStyle(.white)
            #endif
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    ForEach(Array(options.enumerated()), id: \.offset) { i, opt in button(i, opt) }
                }
                .padding(.horizontal, 6)
            }
        }
        .padding(.vertical, 5)
        .background(Color.black.opacity(0.6), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
        .onHover { onHoverChange($0) }
        .accessibilityElement(children: .contain)
    }

    private func button(_ i: Int, _ opt: CaptureOption) -> some View {
        let on = preview == i
        let names = opt.take.map { EventLoc.current.cardName($0) }.joined(separator: ", ")
        return HStack(spacing: 5) {
            Text(opt.groupLabel(finnish: finnishIndex)).font(.caption.bold()).foregroundStyle(.white).lineLimit(1)
            if opt.mokki {
                Text("Mökki!", bundle: .module)
                    .font(.caption2.bold()).foregroundStyle(Color(hex: 0x2B2100))
                    .padding(.horizontal, 5).padding(.vertical, 2)
                    .background(Color(hex: 0xFFD54F), in: Capsule())
            }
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
        .accessibilityLabel(String(localized: "Ota \(names)", bundle: .module) + (opt.mokki ? " · " + String(localized: "Mökki!", bundle: .module) : ""))
        .accessibilityIdentifier("capture-option-\(i)")
        .accessibilityAddTraits(on ? [.isButton, .isSelected] : .isButton)
        .accessibilityAction { confirm(opt) }
    }
}
