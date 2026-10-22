import SwiftUI
import AVFoundation
import KorttipeliCore

/// Paskahousun kaatosarja (docs/kaatoanimaatiot.md luvut 2-5): yksi kaato on yhden vaiheen aikajanan peräkkäiset alivaiheet.
/// A lyönti (muut lennot) -> B yhdistelmän näyttö -> C kokoaminen -> D kääntö -> E liuku pöydän ulkopuolelle -> (F nosto,
/// joka alkaa aikaisintaan `endAt`). Puhdas logiikka; ajastus ja piirto `TableView`ssä ja `BurnStackView`ssä.
/// Kaikki ajat sekunteina vaiheen alusta.
struct BurnPlan: Equatable, Sendable {
    /// Pino, josta kortit kaadetaan (tavallisesti "pile").
    var pileID: String
    /// B alkaa (banneri ja ääni): edellisen lyönnin viimeinen kortti on laskeutunut.
    var showAt: Double
    var gatherAt: Double
    var flipAt: Double
    var slideAt: Double
    var endAt: Double
    /// Kaadettavat kortit alimmaisesta päällimmäiseen; nil = selkäpuoli (ei tiedossa).
    var cards: [Card?]
    /// B:ssä korostettavat kortit (kultainen kehys; muut himmenevät).
    var highlight: [Card]
    /// Valepaskan hyväksytty kaato: kortit ovat jo nurin, eikä kääntöä (D) ole.
    var faceDownAtStart: Bool
    /// Valepaska: ilmoitettu arvo bannerin alla.
    var claimLabel: String?
    var reducedMotion: Bool

    /// Liuku pinon keskikohdasta kaatopakan ankkuriin (vektori pino -> ankkuri). Ei riipu kaatajasta.
    static func slideVector(pile: CGRect, discard: CGPoint) -> CGVector {
        CGVector(dx: discard.x - pile.midX, dy: discard.y - pile.midY)
    }

    /// Nostolennot alkavat aikaisintaan tästä.
    var drawNotBefore: Double { endAt }
    var count: Int { cards.count }
    /// Kokoamisessa animoitavat kortit (päältä alaspäin, enintään 12); loput ovat pinon alla siistinä nippuna.
    static let maxAnimated = 12

    /// Korostus (B) on näkyvissä.
    func highlighting(at t: Double) -> Bool { t >= showAt && t < gatherAt }
    /// Kaato-sprite on lentokerroksessa (C-E).
    func spriteActive(at t: Double) -> Bool { t >= gatherAt && t < endAt }
    /// Pino näyttää kaadettavat kortit heitettyinä vielä B:n loppuun asti.
    func pileShowsCards(at t: Double) -> Bool { t < gatherAt }

    /// B:n pulssin kesto (kaatava kortti korostuu 1,08-kertaiseksi ja palaa).
    static let pulseSeconds = 0.3
    /// Neljän samanarvoisen liu'utus ulospäin B:n alussa.
    static let spreadSeconds = 0.25

    /// Kaatava yhdistelmä on neljä samanarvoista (liu'utetaan rinnakkain).
    var isFourSpread: Bool { highlight.count >= 4 && !faceDownAtStart }

    /// Kympin/ässän pulssi: 1 -> 1,08 -> 1 B:n alussa. Reduce Motion: ei skaalausta (vain kehys).
    func pulseScale(at t: Double) -> Double {
        guard !reducedMotion, !isFourSpread, t >= showAt else { return 1 }
        let p = (t - showAt) / Self.pulseSeconds
        return p >= 1 ? 1 : 1 + 0.08 * sin(p * .pi)
    }

    /// Neljän liuku ulospäin 0...1 (B:ssä; Reduce Motion: heti perillä, järjestys säilyy).
    func spreadProgress(at t: Double) -> Double {
        guard isFourSpread, highlighting(at: t) else { return 0 }
        if reducedMotion { return 1 }
        let p = min(1, max(0, (t - showAt) / Self.spreadSeconds))
        return p * p * (3 - 2 * p)
    }

    /// B:n alun animaation (pulssi, neljän liuku) välikehykset 20 ms:n välein; Reduce Motionissa ei animaatiota.
    var pulseTicks: [Double] {
        guard !reducedMotion, !highlight.isEmpty else { return [] }
        let span = min(Self.pulseSeconds, gatherAt - showAt)
        return stride(from: 0.02, to: span, by: 0.02).map { showAt + $0 }
    }

    /// Kokoamisen eteneminen kortille `k` (0 = päällimmäinen): 0...1, porrastus `gatherGapMs`.
    func gatherProgress(at t: Double, card k: Int) -> Double {
        let span = flipAt - gatherAt
        guard span > 0 else { return t >= gatherAt ? 1 : 0 }
        let m = min(cards.count, Self.maxAnimated)
        let gap = min(Double(AnimTiming.Burn.gatherGapMs) / 1000, m > 1 ? span / Double(m) / 2 : 0)
        let each = max(0.001, span - gap * Double(max(0, m - 1)))
        return min(1, max(0, (t - gatherAt - gap * Double(k)) / each))
    }

    /// Kääntö (D): 0 = kuvapuoli, 1 = selkäpuoli. Valepaskassa kortit ovat nurin alusta asti.
    func flipProgress(at t: Double) -> Double {
        if faceDownAtStart { return 1 }
        let span = slideAt - flipAt
        guard span > 0 else { return t >= flipAt ? 1 : 0 }
        return min(1, max(0, (t - flipAt) / span))
    }

    /// Liuku pois (E): 0...1.
    func slideProgress(at t: Double) -> Double {
        let span = endAt - slideAt
        guard span > 0 else { return t >= slideAt ? 1 : 0 }
        return min(1, max(0, (t - slideAt) / span))
    }

    /// Nipun peittävyys: 1 kunnes liuun 40 % on kulunut, sitten häipyy nollaan (kaatoanimaatiot.md 2, E).
    func opacity(at t: Double) -> Double {
        let p = slideProgress(at: t)
        return p <= 0.4 ? 1 : max(0, 1 - (p - 0.4) / 0.6)
    }

    /// Aikajanan skaalaus (kiritila): kaikki hetket kerrotaan; B:n pysähdys vähintään 200 ms.
    func scaled(by f: Double) -> BurnPlan {
        guard f != 1 else { return self }
        var p = self
        let show = max(0.2, (gatherAt - showAt) * f)
        p.showAt = showAt * f
        p.gatherAt = p.showAt + show
        p.flipAt = p.gatherAt + (flipAt - gatherAt) * f
        p.slideAt = p.flipAt + (slideAt - flipAt) * f
        p.endAt = p.slideAt + (endAt - slideAt) * f
        return p
    }

    /// Yhden kaadon suunnitelma. `events` = tapahtumat edellisen kaadon/noston jälkeen kaatoon asti (kaato viimeisenä); `prevPile` =
    /// pinon tunnetut kortit ennen niitä; `playEnd` = viimeisen lyöntilennon luovutus (A:n loppu). nil = vaiheessa ei kaatoa.
    static func make(events: [JSONValue], prevPile: [Card], playEnd: Double, reduceMotion: Bool, game: String,
                     pileID: String = "pile") -> BurnPlan? {
        guard game != "ramina", let bi = events.lastIndex(where: { $0["type"]?.stringValue == "burn" }) else { return nil }
        let count = max(0, events[bi]["count"]?.intValue ?? 0)
        let before = events[..<bi]
        let faceDown = before.contains { $0["type"]?.stringValue == "accept" }
        var played: [Card] = []
        var revealed: Set<Card> = []
        var lastPlayCount = 1
        for e in before {
            let type = e["type"]?.stringValue
            if type == "reveal", e["fromDeck"]?.boolValue == true || e["hidden"]?.boolValue == true,
               let c = e["card"]?.stringValue.flatMap(Card.init) {
                played.append(c)
                revealed.insert(c)
            } else if type == "play" || type == "seven" || type == "playFromDeck" {
                var cs = cards(e["cards"]) + cards(e["card"])
                cs.removeAll { revealed.contains($0) }
                if !cs.isEmpty { lastPlayCount = cs.count }
                played.append(contentsOf: cs)
            }
        }
        let known = prevPile + played
        var burning: [Card?]
        if faceDown {
            burning = Array(repeating: nil, count: count)
        } else if count > 0 {
            let tail = Array(known.suffix(count)).map { Optional($0) }
            burning = Array(repeating: nil, count: max(0, count - tail.count)) + tail
        } else {
            burning = known.map { Optional($0) }
        }
        var highlight: [Card] = []
        if !faceDown, let top = burning.last ?? nil {
            let run = burning.reversed().prefix { $0?.rank == top.rank }.compactMap { $0 }
            highlight = run.count >= 4 ? Array(run.prefix(4).reversed())
                : Array(run.prefix(max(1, min(run.count, lastPlayCount))).reversed())
        }
        var claim: String?
        if faceDown, let c = before.reversed().compactMap({ $0["claim"]?.intValue ?? $0["rank"]?.intValue }).first {
            claim = String(c)
        }
        let show = reduceMotion ? Double(AnimTiming.Reduced.burnShowMs) / 1000 : Double(AnimTiming.Burn.showMs) / 1000
        let gather = reduceMotion ? 0 : Double(AnimTiming.Burn.gatherMs) / 1000
        let flip = faceDown ? 0 : (reduceMotion ? 0.15 : Double(AnimTiming.Burn.flipMs) / 1000)
        let slide = reduceMotion ? Double(AnimTiming.Reduced.burnFadeMs) / 1000 : Double(AnimTiming.Burn.slideMs) / 1000
        let g = playEnd + show
        return BurnPlan(pileID: pileID, showAt: playEnd, gatherAt: g, flipAt: g + gather, slideAt: g + gather + flip,
                        endAt: g + gather + flip + slide, cards: burning, highlight: highlight, faceDownAtStart: faceDown,
                        claimLabel: claim, reducedMotion: reduceMotion)
    }

    private static func cards(_ v: JSONValue?) -> [Card] {
        guard let v else { return [] }
        if let s = v.stringValue { return Card(s).map { [$0] } ?? [] }
        return (v.arrayValue ?? []).compactMap { $0.stringValue.flatMap(Card.init) }
    }
}

/// "Kaato!" -teksti pinon päällä.
struct BurnBanner: View {
    /// Valepaska: ilmoitettu arvo bannerin alla.
    var subtitle: String?
    @Environment(\.kpReduceMotion) private var reduceMotion
    @State private var shown = false

    var body: some View {
        VStack(spacing: 3) {
            Text("Kaato!", bundle: .module)
                .font(.system(size: 30, weight: .heavy, design: .rounded))
                .foregroundStyle(Color(hex: 0xFFD54F))
            if let subtitle {
                Text(subtitle).font(.callout.bold()).foregroundStyle(.white)
            }
        }
            .padding(.horizontal, 14).padding(.vertical, 4)
            .background(Color.black.opacity(0.65), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            .shadow(color: .orange.opacity(0.8), radius: 8)
            .scaleEffect(shown || reduceMotion ? 1 : 0.4)
            .opacity(shown || reduceMotion ? 1 : 0)
            .onAppear { withAnimation(.spring(duration: 0.35, bounce: 0.4)) { shown = true } }
            .allowsHitTesting(false)
            .accessibilityAddTraits(.isStaticText)
    }
}

/// Kasinon/laiston pöydän tyhjennyksen näkyvä erikoismaininta.
struct SweepBanner: View {
    @Environment(\.kpReduceMotion) private var reduceMotion
    @State private var shown = false

    var body: some View {
        Text("Mökki!", bundle: .module)
            .font(.system(size: 32, weight: .heavy, design: .rounded))
            .foregroundStyle(Color(hex: 0xFFD54F))
            .padding(.horizontal, 16).padding(.vertical, 5)
            .background(Color.black.opacity(0.68), in: Capsule())
            .shadow(color: .yellow.opacity(0.8), radius: 9)
            .scaleEffect(shown || reduceMotion ? 1 : 0.35)
            .opacity(shown || reduceMotion ? 1 : 0)
            .onAppear { withAnimation(.spring(duration: 0.35, bounce: 0.45)) { shown = true } }
            .allowsHitTesting(false)
            .accessibilityAddTraits(.isStaticText)
    }
}

enum SweepLogic {
    static func hasSweep(_ events: [JSONValue]) -> Bool {
        MokkiMarks.hasMade(events)
    }
}

/// Kaadon ääni: lyhyt synteettinen "whoosh" + laskeva sävel (ei ulkoisia tiedostoja). Asetus tallentuu AppStorageen.
@MainActor
enum BurnSound {
    static let storageKey = "soundsEnabled"
    private static var player: AVAudioPlayer?

    static var enabled: Bool {
        UserDefaults.standard.object(forKey: storageKey) as? Bool ?? true
    }

    static func play() {
        guard enabled, let data = wav() else { return }
        player = try? AVAudioPlayer(data: data)
        player?.volume = 0.6
        player?.play()
    }

    /// 16-bittinen mono-WAV (22,05 kHz, 0,8 s): suodatettu kohina + laskeva siniaalto.
    static func wav() -> Data? {
        let rate = 22050, n = Int(Double(rate) * 0.8)
        var samples = [Int16](repeating: 0, count: n)
        var phase = 0.0, low = 0.0
        var rng = SystemRandomNumberGenerator()
        for i in 0..<n {
            let t = Double(i) / Double(rate), env = min(1, t / 0.03) * pow(max(0, 1 - t / 0.8), 2)
            let noise = Double.random(in: -1...1, using: &rng)
            low += (noise - low) * (0.5 - 0.4 * t / 0.8)
            phase += 2 * .pi * (520 * pow(70.0 / 520, t / 0.7)) / Double(rate)
            let v = (0.6 * low + 0.35 * sin(phase)) * env
            samples[i] = Int16(max(-1, min(1, v)) * 30000)
        }
        var d = Data()
        func u32(_ v: Int) { var x = UInt32(v).littleEndian; d.append(Data(bytes: &x, count: 4)) }
        func u16(_ v: Int) { var x = UInt16(v).littleEndian; d.append(Data(bytes: &x, count: 2)) }
        d.append("RIFF".data(using: .ascii)!); u32(36 + n * 2); d.append("WAVEfmt ".data(using: .ascii)!)
        u32(16); u16(1); u16(1); u32(rate); u32(rate * 2); u16(2); u16(16)
        d.append("data".data(using: .ascii)!); u32(n * 2)
        samples.withUnsafeBufferPointer { d.append(Data(buffer: $0)) }
        return d
    }
}
