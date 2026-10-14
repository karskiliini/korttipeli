import SwiftUI
import KorttipeliCore

/// Ristikontra: `redKingRejected`-tapahtuma (kielletyn toisen punaisen kurkon yritys) animaation lähtötietona.
struct RedKingRejection: Equatable {
    var player: Int?
    var card: Card
    /// Ottopakassa piilossa oleva ensimmäinen punainen kurko; `seat`/`team` nil, jos se on vielä käynnissä olevassa tikissä.
    var revealed: Card?
    var revealedSeat: Int?
    var revealedTeam: Int?
    var start: Date

    static func parse(_ event: JSONValue, start: Date = Date()) -> RedKingRejection? {
        guard event["type"]?.stringValue == "redKingRejected",
              let card = event["card"]?.stringValue.flatMap(Card.init) else { return nil }
        let rev = event["revealed"]
        return RedKingRejection(player: event["player"]?.intValue, card: card,
                                revealed: rev?["card"]?.stringValue.flatMap(Card.init),
                                revealedSeat: rev?["seat"]?.intValue, revealedTeam: rev?["team"]?.intValue, start: start)
    }

    /// Viimeisin hylkäys tapahtumajoukosta (uusimmat viimeisenä).
    static func latest(in events: [JSONValue], start: Date = Date()) -> RedKingRejection? {
        events.reversed().lazy.compactMap { parse($0, start: start) }.first
    }

    /// Ottopakan (voitettujen tikkien pino), jonka kohdalla paljastus näytetään; nil, jos kurko on vielä tikissä.
    var revealPileID: String? { revealedTeam.map { "won\($0)" } }
}

/// Animaation ajoitus (sekunteina animaation alusta). Puhdas, jotta ajoitus on testattavissa.
enum RedKingTimeline {
    static let riseEnd = 0.4
    static let shakeEnd = 1.0
    static let flipOpenStart = 0.6
    static let flipOpenEnd = 1.0
    /// Paljastettu kurko pysyy näkyvissä 1,8 s.
    static let holdEnd = 2.8
    static let flipCloseEnd = 3.2
    static let returnEnd = 3.5
    static let total = returnEnd
    /// Reduce Motion: staattinen näyttö ilman liikettä, mutta yhtä pitkään näkyvissä kuin paljastus.
    static let reducedTotal = 2.6

    static func duration(reduceMotion: Bool) -> Double { reduceMotion ? reducedTotal : total }
    static func isFinished(_ t: Double, reduceMotion: Bool) -> Bool { t >= duration(reduceMotion: reduceMotion) }

    private static func clamp(_ x: Double) -> Double { min(1, max(0, x)) }
    private static func ease(_ x: Double) -> Double { let c = clamp(x); return c * c * (3 - 2 * c) }

    /// Yritetyn kortin nosto 0…1 (nousee, pysyy ylhäällä, palaa käteen lopussa).
    static func lift(_ t: Double, reduceMotion: Bool) -> Double {
        if reduceMotion { return t < reducedTotal ? 1 : 0 }
        if t < holdEnd { return ease(t / riseEnd) }
        return 1 - ease((t - holdEnd) / (returnEnd - holdEnd))
    }

    /// Ravistus (pisteinä, vaakasuunta): vaimeneva sini nousun jälkeen.
    static func shake(_ t: Double, reduceMotion: Bool) -> Double {
        guard !reduceMotion, t > riseEnd, t < shakeEnd else { return 0 }
        let p = (t - riseEnd) / (shakeEnd - riseEnd)
        return sin(p * .pi * 6) * 7 * (1 - p)
    }

    /// Ottopakan kortin käännös asteina: 0 = selkä, 180 = kuvapuoli.
    static func flipAngle(_ t: Double, reduceMotion: Bool) -> Double {
        if reduceMotion { return t < reducedTotal ? 180 : 0 }
        if t < flipOpenStart { return 0 }
        if t < holdEnd { return 180 * ease((t - flipOpenStart) / (flipOpenEnd - flipOpenStart)) }
        return 180 * (1 - ease((t - holdEnd) / (flipCloseEnd - holdEnd)))
    }

    /// Näkyykö kuvapuoli (kulma yli 90°).
    static func showsFace(_ t: Double, reduceMotion: Bool) -> Bool { flipAngle(t, reduceMotion: reduceMotion) > 90 }

    /// "Ei sallittu" -teksti näkyvissä koko animaation ajan (Reduce Motionissa myös).
    static func showsLabel(_ t: Double, reduceMotion: Bool) -> Bool { t >= 0 && !isFinished(t, reduceMotion: reduceMotion) }
}

/// Ottopakan kohdalle piirrettävä paljastus (ympäristön kautta pinonäkymälle).
struct RedKingReveal: Equatable {
    var pileID: String
    var card: Card
    var start: Date
    var reduceMotion: Bool
}

private struct RedKingRevealKey: EnvironmentKey { static let defaultValue: RedKingReveal? = nil }
extension EnvironmentValues {
    var redKingReveal: RedKingReveal? {
        get { self[RedKingRevealKey.self] }
        set { self[RedKingRevealKey.self] = newValue }
    }
}

/// Ottopakan päälle: korttiselkä kääntyy 3D-flipillä näyttämään kurkon ja takaisin.
struct RedKingFlipCard: View {
    let reveal: RedKingReveal
    let width: CGFloat
    var finnishIndex = false

    var body: some View {
        TimelineView(.animation(paused: reveal.reduceMotion)) { ctx in
            let t = ctx.date.timeIntervalSince(reveal.start)
            let angle = RedKingTimeline.flipAngle(t, reduceMotion: reveal.reduceMotion)
            let face = RedKingTimeline.showsFace(t, reduceMotion: reveal.reduceMotion)
            let visible = t >= 0 && !RedKingTimeline.isFinished(t, reduceMotion: reveal.reduceMotion)
            ZStack {
                if face {
                    CardFaceView(card: reveal.card, width: width, finnishIndex: finnishIndex)
                        .rotation3DEffect(.degrees(180), axis: (0, 1, 0))
                } else {
                    CardBackView(width: width)
                }
            }
            .rotation3DEffect(.degrees(angle), axis: (0, 1, 0), perspective: 0.5)
            .shadow(color: .yellow.opacity(face ? 0.7 : 0), radius: 6)
            .opacity(visible ? 1 : 0)
            .accessibilityHidden(true)
        }
        .allowsHitTesting(false)
    }
}

/// Yrittäjän paikalla: hylätty kortti nousee, ravistuu ja palaa käteen; "Ei sallittu" -teksti.
struct RedKingAttemptView: View {
    let rejection: RedKingRejection
    let width: CGFloat
    let reduceMotion: Bool
    var finnishIndex = false

    var body: some View {
        TimelineView(.animation(paused: reduceMotion)) { ctx in
            let t = ctx.date.timeIntervalSince(rejection.start)
            let lift = RedKingTimeline.lift(t, reduceMotion: reduceMotion)
            let visible = RedKingTimeline.showsLabel(t, reduceMotion: reduceMotion)
            VStack(spacing: 4) {
                CardFaceView(card: rejection.card, width: width, finnishIndex: finnishIndex)
                    .scaleEffect(1 + 0.25 * lift)
                    .offset(x: RedKingTimeline.shake(t, reduceMotion: reduceMotion))
                Text("Ei sallittu", bundle: .module)
                    .font(.caption.bold()).foregroundStyle(.white)
                    .padding(.horizontal, 8).padding(.vertical, 3)
                    .background(Color.red.opacity(0.9), in: Capsule())
                    .opacity(lift)
            }
            .offset(y: -22 * lift)
            .opacity(visible ? 1 : 0)
            .allowsHitTesting(false)
        }
    }
}
