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
    /// Kortin tarkka ankkuri: käden kortti (`hand:`) ja pinon kortti (`card:`) ovat eri avaruuksissa, koska sama kortti on
    /// lyönnin aikana samaan aikaan kädessä (lähtö) ja pinossa (kohde); yhteinen avain veisi lyönnin takaisin käteen (26.10.).
    static func cardKey(_ card: Card, fallback: FlightEndpoint) -> String {
        if case .seat = fallback { return "hand:\(card.code)" }
        return "card:\(card.code)"
    }

    static func key(_ e: FlightEndpoint, mySeat: Int?) -> [String] {
        switch e {
        case .seat(let i): return i == mySeat ? ["hand", "seat:\(i)", "center"] : ["seat:\(i)", "center"]
        case .seatAvatar(let i), .seatShow(let i): return ["seat:\(i)", "center"]
        case .pile(let id): return ["pile:\(id)", "center"]
        case .card(let card, let fallback): return [cardKey(card, fallback: fallback)] + key(fallback, mySeat: mySeat)
        case .center, .offTable: return ["center"]
        }
    }

    /// Kaatopakan (discard pile) ainoa nimetty ankkuri (päätös 22.10.): oma sijaintinsa pöydän ulkopuolella, kanvaksen oikean
    /// reunan takana keskialueen keskikorkeudella. Riippuu vain asettelusta, ei kaatajan paikasta. Kaatonippu (`BurnPlan`,
    /// `BurnStackView`) liukuu pinosta tähän: suunta on vektori pino -> ankkuri.
    static func discardPile(center: CGRect?, canvas: CGSize, cardWidth: CGFloat) -> CGPoint {
        CGPoint(x: canvas.width + cardWidth, y: center?.midY ?? canvas.height / 2)
    }

    /// `FlightEndpoint.offTable` = kaatopakan ankkuri.
    static func offTable(center: CGRect?, canvas: CGSize, cardWidth: CGFloat) -> CGPoint {
        discardPile(center: center, canvas: canvas, cardWidth: cardWidth)
    }

    /// Lyöntinäytön paikka: lyöjän paikan ja pöydän keskustan välissä.
    static let showFraction: CGFloat = 0.4
}

// MARK: Näkymät

/// Edellisen asettelun muisti: lennon lähtöpaikka on se, missä kohde oli juuri ennen pelinäkymän päivitystä.
final class FlightRects {
    private var cur: [String: CGRect] = [:]
    private var prev: [String: CGRect] = [:]
    private var changedAt: [String: Date] = [:]
    /// Ankkurit, jotka ovat näkymässä juuri nyt (kadonneen ankkurin viimeinen paikka säilyy lähteeksi).
    private var present: Set<String> = []
    /// Edellinen paikka kelpaa lähteeksi näin kauan muutoksen jälkeen.
    static let memory: TimeInterval = 0.4

    func update(_ rects: [String: CGRect], now: Date = Date()) {
        present = Set(rects.keys)
        for (k, v) in rects where cur[k] != v {
            prev[k] = cur[k] ?? v
            cur[k] = v
            changedAt[k] = now
        }
    }

    /// Lähtöpaikka. Kortin ankkuri säilyy muistissa, vaikka kortti on jo poistunut näkymästä (uusi näkymä ehtii ennen lentoa).
    func source(_ k: String, now: Date = Date()) -> CGRect? {
        if let p = prev[k], let t = changedAt[k], now.timeIntervalSince(t) < Self.memory { return p }
        return cur[k]
    }

    /// Kohde. Kortin ankkuri kelpaa vain, kun kortti on näkymässä (muuten vanhentunut paikka veisi väärään kohtaan).
    func target(_ k: String) -> CGRect? {
        if k.hasPrefix("card:") || k.hasPrefix("hand:"), !present.contains(k) { return nil }
        return cur[k]
    }
}

/// Pöydän päälle piirrettävä kerros: kaikki aktiiviset lentoerät. Ei estä syötettä.
struct FlightOverlay: View {
    let batches: [FlightBatch]
    let anchors: [String: Anchor<CGRect>]
    let mySeat: Int?
    var finnishIndex = false
    /// Heitetyn kortin loppukiertymä (asteina) pinossa: lento päättyy samaan asentoon kuin kortti pinossa.
    var landingDegrees: (_ card: Card, _ pileID: String) -> Double = { _, _ in 0 }
    var onLand: (_ batch: Int, _ flight: Int) -> Void = { _, _ in }
    @State private var rects = FlightRects()

    var body: some View {
        GeometryReader { geo in
            let resolved = anchors.mapValues { geo[$0] }
            let _ = rects.update(resolved)
            ZStack {
                ForEach(batches) { batch in
                    ForEach(batch.flights) { flight in
                        if let a = point(flight.from, source: true, canvas: geo.size), let b = point(flight.to, source: false, canvas: geo.size) {
                            FlyingCardView(
                                flight: flight,
                                from: shifted(a, flight.fromOffset),
                                to: shifted(b, flight.toOffset),
                                finnishIndex: finnishIndex,
                                endRotation: endRotation(flight.to),
                                endWidth: endWidth(flight)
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

    private func point(_ e: FlightEndpoint, source: Bool, canvas: CGSize) -> CGPoint? {
        if case .seatShow(let i) = e {
            guard let seat = rect("seat:\(i)", source: source), let mid = rect("center", source: source) else {
                return point(.seatAvatar(i), source: source, canvas: canvas)
            }
            let f = FlightAnchors.showFraction
            return CGPoint(x: seat.midX + (mid.midX - seat.midX) * f, y: seat.midY + (mid.midY - seat.midY) * f)
        }
        if case .offTable = e {
            return FlightAnchors.offTable(center: rect("center", source: source), canvas: canvas, cardWidth: offTableCardWidth)
        }
        for k in FlightAnchors.key(e, mySeat: mySeat) {
            if let r = rect(k, source: source) { return CGPoint(x: r.midX, y: r.midY) }
        }
        return nil
    }

    /// Kortin leveys pöydän ulkopuolisen ankkurin laskentaan.
    private var offTableCardWidth: CGFloat {
        guard let c = rects.target("center") else { return 40 }
        return min(TableLayout.cardWidth(forTable: c.size), 64)
    }

    /// Lennon loppukoko = kohdekortin todellinen leveys (luovutus pinon korttiin saumattomasti, animaatiojono.md 3.4).
    private func endWidth(_ f: CardFlight) -> CGFloat? {
        guard f.endScale == nil, !f.emphasis, case .card(let card, let fb) = f.to, let r = rects.target(FlightAnchors.cardKey(card, fallback: fb)) else { return nil }
        return r.width
    }

    private func endRotation(_ e: FlightEndpoint) -> Double {
        if case .card(let card, let fallback) = e, let id = fallback.pileID { return landingDegrees(card, id) }
        return 0
    }

    private func rect(_ k: String, source: Bool) -> CGRect? { source ? rects.source(k) : rects.target(k) }

    private func shifted(_ point: CGPoint, _ offset: FlightOffset) -> CGPoint {
        CGPoint(x: point.x + offset.x, y: point.y + offset.y)
    }
}

/// Lentokopion luovutus pinon korttiin (animaatiojono.md 3.4): kopio ja kohdekortti ovat lopussa samassa koossa ja kierrossa;
/// kohde tulee näkyviin ensin ja kopio poistuu vasta sen jälkeen.
enum Handoff {
    /// Lentävän kortin perusleveys (pt).
    static let flightCardWidth: CGFloat = 34
    /// Kopio pysyy näkyvissä näin kauan laskeutumisen (kohteen näkyviin tulon) jälkeen.
    static let copyLinger: Double = 0.07

    /// Loppuskaala: kohdekortin todellinen leveys suhteessa lentokorttiin.
    static func endScale(targetWidth: CGFloat) -> CGFloat { targetWidth / flightCardWidth }

    /// Lennon vaihe (0 odottaa, 1 lähdössä, 2 matkalla/perillä, 3 laskeutunut, 4 valmis): onko kopio näkyvissä.
    /// Vaiheessa 3 kopio on yhä näkyvissä (opacity 1), vaikka kohde on jo tullut näkyviin. Reduce Motion (`fade`): vain perillä.
    static func copyVisible(phase: Int, fade: Bool) -> Bool {
        let arrived = phase == 2 || phase == 3
        return fade ? arrived : (phase >= 1 && phase <= 3)
    }
}

struct FlyingCardView: View {
    let flight: CardFlight
    let from: CGPoint
    let to: CGPoint
    var finnishIndex = false
    /// Kiertymä asteina lennon lopussa (heitetty kortti).
    var endRotation: Double = 0
    /// Kohdekortin todellinen leveys: loppuskaala = leveys / 34 (nil = oletusskaala).
    var endWidth: CGFloat?
    var onLand: () -> Void = {}
    /// 0 = odottaa, 1 = lähdössä (näkyy lähteellä), 2 = matkalla/perillä, 3 = laskeutunut (kopio näkyvissä, kohde tulee näkyviin),
    /// 4 = valmis (kopio poistuu vasta kohteen näkyviin tulon jälkeen).
    @State private var phase = 0
    /// Lähtöpaikka lukitaan lennon alussa (asettelun muutos ei saa siirtää korttia kesken lennon).
    @State private var frozenFrom: CGPoint?
    /// Käännön kulma: 0 = selkäpuoli, 180 = kasvot (vain `flight.flip`).
    @State private var flipAngle: Double = 0
    private let width = Handoff.flightCardWidth

    private var arrived: Bool { phase == 2 || phase == 3 }
    /// Reduce Motion: kortti ei liiku vaan häivytetään kohteeseen (3.9).
    private var visible: Bool { Handoff.copyVisible(phase: phase, fade: flight.fade) }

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
                        } else if flight.flipToBack {
                            // Tikin keräys: alussa kasvot, puolivälistä selkäpuoli (nurin kääntö kääntöpakkaan).
                            ZStack {
                                CardFaceView(card: card, width: width, finnishIndex: finnishIndex).opacity(flipAngle < 90 ? 1 : 0)
                                CardBackView(width: width)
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
        .scaleEffect(arrived ? (flight.endScale ?? endWidth.map { Handoff.endScale(targetWidth: $0) } ?? (flight.emphasis ? 1.0 : 0.8)) : flight.startScale)
        .rotationEffect(.degrees(arrived ? endRotation : 0))
        .position(arrived || flight.fade ? to : (frozenFrom ?? from))
        .opacity(visible ? 1 : 0)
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
                if flight.flip || flight.flipToBack { flipAngle = 180 }
            }
            try? await Task.sleep(for: .seconds(flight.duration + flight.linger))
            // Luovutus: kopio pysyy näkyvissä (opacity 1), kun kohdekortti tulee näkyviin; vasta sen jälkeen kopio poistuu.
            phase = 3
            onLand()
            try? await Task.sleep(for: .seconds(Handoff.copyLinger))
            var t = Transaction(animation: nil)
            t.disablesAnimations = true
            withTransaction(t) { phase = 4 }
        }
    }
}

/// Kortit, jotka ovat vielä lentämässä kohteeseensa: kohdepino/käsi piilottaa ne (opacity 0) kunnes lento laskeutuu.
/// Lisäksi saapumattomien korttien määrä pinoa ja paikkaa kohti, jotta pinon paksuus ja vastustajan viuhka eivät kasva
/// ennen kuin kortit ovat perillä.
struct HiddenArrivals: Equatable, Sendable {
    /// Pinon tunniste (tai "hand") -> piilotettavat kortit.
    var cards: [String: Set<Card>] = [:]
    /// Pinon tunniste -> vielä saapumatta olevien korttien määrä (myös selkäpuoliset).
    var pending: [String: Int] = [:]
    /// Piilotettavien kappaleiden määrä kortteittain: kahdessa pakassa toinen samanlainen kortti voi jo olla perillä.
    var copies: [String: [Card: Int]] = [:]
    /// Vastustajan paikka -> vielä saapumatta olevat kortit (viuhkan koko = käden koko - tämä).
    var pendingSeats: [Int: Int] = [:]

    func isHidden(_ card: Card, in key: String) -> Bool {
        if cards[key]?.contains(card) == true { return true }
        // Rakennelman omistaja vaihtuu korotuksessa: kortti voi saapua toisen nimiseen rakennelmapinoon.
        return key.hasPrefix("build-") && cards["build-*"]?.contains(card) == true
    }

    /// Pinon piilotettujen korttien määrä (pinon näkyvistä korteista).
    func hiddenCount(in key: String, among visible: [Card]) -> Int {
        visible.filter { isHidden($0, in: key) }.count
    }

    /// Piilotettavien korttien paikat näkyvien korttien listassa: jokaisesta kortista viimeiset saapumattomat kappaleet.
    func hiddenIndices(in key: String, among visible: [Card]) -> Set<Int> {
        var left = copies[key] ?? [:]
        guard !left.isEmpty else { return [] }
        var out: Set<Int> = []
        for i in visible.indices.reversed() {
            guard let n = left[visible[i]], n > 0 else { continue }
            left[visible[i]] = n - 1
            out.insert(i)
        }
        return out
    }

    /// Pinon korttimäärä otsikossa: vielä lentämässä olevat kortit eivät ole laskeutuneet, joten ne eivät kuulu lukuun.
    func landedCount(_ count: Int, in key: String) -> Int { max(0, count - (pending[key] ?? 0)) }

    /// Selkäpuolina saapuvat kortit: saapumattomat miinus ne, jotka näkyvät pinossa piilotettuina kuvina.
    func pendingBack(in key: String, among visible: [Card]) -> Int {
        max(0, (pending[key] ?? 0) - hiddenCount(in: key, among: visible))
    }

    /// Pitojen purkamat kortit (esim. tikistä lähteneet) piilotetaan pinosta lennon alkaessa.
    func merging(gone: [String: Set<Card>]) -> HiddenArrivals {
        var r = self
        for (k, v) in gone { r.cards[k, default: []].formUnion(v) }
        return r
    }

    static func make(batches: [FlightBatch], landed: Set<String>, mySeat: Int?) -> HiddenArrivals {
        var d = HiddenArrivals()
        for b in batches {
            for f in b.flights where !landed.contains(landedKey(b.id, f.id)) {
                if let id = f.to.pileID {
                    if let card = f.card {
                        d.cards[id, default: []].insert(card)
                        d.copies[id, default: [:]][card, default: 0] += 1
                        if id.hasPrefix("build-") { d.cards["build-*", default: []].insert(card) }
                    }
                    d.pending[id, default: 0] += 1
                } else if case .seat(let s) = f.to {
                    if s == mySeat {
                        if let card = f.card {
                            d.cards["hand", default: []].insert(card)
                            d.copies["hand", default: [:]][card, default: 0] += 1
                        }
                    } else {
                        d.pendingSeats[s, default: 0] += 1
                    }
                }
            }
        }
        return d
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
        return buttonFace(opt, on: on)
        .contentShape(Rectangle())
        .onHover { inside in hover(i, inside) }
        .onTapGesture {
            #if os(macOS)
            confirm(opt)
            #else
            if preview == i { confirm(opt) } else { preview = i }
            #endif
        }
        .onLongPressGesture(minimumDuration: 0.3) { preview = i }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(accessibilityText(opt))
        .accessibilityIdentifier("capture-option-\(i)")
        .accessibilityAddTraits(on ? [.isButton, .isSelected] : .isButton)
        .accessibilityAction { confirm(opt) }
    }

    private func hover(_ i: Int, _ inside: Bool) {
        if inside { preview = i } else if preview == i { preview = nil }
    }

    private func accessibilityText(_ opt: CaptureOption) -> String {
        let names = opt.take.map { EventLoc.current.cardName($0) }.joined(separator: ", ")
        let label = String(localized: "Ota \(names)", bundle: .module)
        return opt.mokki ? label + " · " + String(localized: "Mökki!", bundle: .module) : label
    }

    private func buttonFace(_ opt: CaptureOption, on: Bool) -> some View {
        let shape = RoundedRectangle(cornerRadius: 8, style: .continuous)
        let fill: Color = on ? Color(hex: 0x1B6B3A) : Color.white.opacity(0.14)
        let border: Color = on ? Color.yellow : Color.white.opacity(0.35)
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
        .background(fill, in: shape)
        .overlay(shape.strokeBorder(border, lineWidth: on ? 2 : 1))
    }
}
