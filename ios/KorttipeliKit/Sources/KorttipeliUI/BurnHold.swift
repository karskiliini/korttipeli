import SwiftUI
import AVFoundation
import KorttipeliCore

/// Paskahousun kaadon esitys: kaatokortit pysyvät pinon päällä näkyvissä `BurnLogic.holdTime` sekuntia,
/// ennen kuin ne lentävät poistoon. Puhdas logiikka; ajastus ja piirto TableView:ssä.
struct BurnHold: Equatable, Sendable {
    /// Juokseva tunniste (uusi kaato käynnistää bannerin uudelleen).
    var n: Int
    /// Kaadettavat kortit kuvapuoli ylöspäin; tyhjä = ei tiedossa (näytetään selkäpuolina + määrä).
    var cards: [Card]
    var count: Int
}

enum BurnLogic {
    /// Kuinka kauan kaatokortti jää näkyviin.
    static let holdTime = 2.0
    /// Kaatolento (selkäpuolet pinosta poistoon) alkaa vasta pidätyksen jälkeen: pieni marginaali, ettei selkäpuoli
    /// koskaan ole näkyvissä samaan aikaan kuin kuvapuoli ylöspäin oleva kaatokortti ja "Kaato!"-teksti.
    static let flightDelay = holdTime + 0.15

    /// Tuoreiden tapahtumien viimeisestä kaadosta johdettu pidätys. `knownPile` = viimeksi nähty pino ennen kaatoa.
    static func hold(events: [JSONValue], knownPile: [Card], n: Int) -> BurnHold? {
        guard let burnAt = events.lastIndex(where: { $0["type"]?.stringValue == "burn" }) else { return nil }
        let count = events[burnAt]["count"]?.intValue ?? 0
        var start = 0
        if burnAt > 0, let prev = events[..<burnAt].lastIndex(where: { ["burn", "pickUp"].contains($0["type"]?.stringValue ?? "") }) {
            start = prev + 1
        }
        let played = events[start..<burnAt]
            .filter { $0["type"]?.stringValue == "play" }
            .flatMap { ($0["cards"]?.arrayValue ?? []).compactMap { $0.stringValue.flatMap(Card.init) } }
        let candidates = start == 0 ? [knownPile + played, played, knownPile] : [played]
        let cards = count > 0 ? (candidates.first { $0.count == count } ?? []) : []
        return BurnHold(n: n, cards: cards, count: count)
    }

    /// Pidätyksen aikana pinon tilalle näytettävä pino (muut pinot sellaisenaan). `removedBefore` = poistopakan
    /// kaatoa edeltävä määrä, kun kaatokortit eivät ole vielä laskeutuneet poistoon (pidätys + lento): näytetty määrä
    /// on tällöin enintään se (= nykyinen määrä - pidätetyt kortit, kun uusi näkymä on jo saapunut).
    static func displayed(_ pile: PileView, hold: BurnHold?, removedBefore: Int? = nil) -> PileView {
        if pile.id == "removed", let removedBefore {
            var p = pile
            p.count = min(pile.count, max(0, removedBefore))
            if p.cards.count > p.count { p.cards = Array(p.cards.prefix(p.count)) }
            return p
        }
        guard let hold, pile.id == "pile" else { return pile }
        var p = pile
        p.cards = hold.cards.map(\.code)
        p.count = hold.count
        return p
    }

    /// Kuinka kauan kaadetut kortit lasketaan vielä poistopakan ulkopuolelle: pidätys + lento (Reduce Motion: vain pidätys).
    static func removedHoldTime(count: Int, reduceMotion: Bool) -> Double {
        if reduceMotion { return holdTime }
        return flightDelay + FlightPlanner.flightTime + FlightPlanner.cardGap * Double(max(0, min(count, FlightPlanner.maxCardsPerEvent) - 1)) + 0.1
    }
}

/// "Kaato!" -teksti pinon päällä.
struct BurnBanner: View {
    @Environment(\.kpReduceMotion) private var reduceMotion
    @State private var shown = false

    var body: some View {
        Text("Kaato!", bundle: .module)
            .font(.system(size: 30, weight: .heavy, design: .rounded))
            .foregroundStyle(Color(hex: 0xFFD54F))
            .padding(.horizontal, 14).padding(.vertical, 4)
            .background(Color.black.opacity(0.65), in: Capsule())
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
        events.contains { $0["type"]?.stringValue == "mokki" }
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
