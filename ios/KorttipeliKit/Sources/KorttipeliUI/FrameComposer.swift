import Foundation
import KorttipeliCore

/// Vaiheen aikajana (docs/animaatiojono.md 3.3): kaikki vaiheen alivaiheet absoluuttisina hetkinä vaiheen alusta (sekunteja).
/// Lennot (`CardFlight.delay`) ja kaatosarjat (`BurnPlan`) ovat samalla akselilla, ja jonon nopeuskerroin (kiritila) on jo
/// sovellettu. Puhdasta logiikkaa: `TableView` ajaa aikajanaa ja `FrameComposer` muodostaa siitä näytetyn kehyksen.
struct StepTimeline: Equatable, Sendable {
    var seq: Int
    /// Jonon `startToken` vaiheen alkaessa (erottaa saman `seq`:n eri ajot, esim. uusinnan jako).
    var token = 0
    var flights: [CardFlight]
    var burns: [BurnPlan]
    /// Nopeuskerroin: 1 = normaali, `AnimTiming.catchUpFactor` = kiritila.
    var speed: Double

    /// Viimeisen alivaiheen loppu (viimeinen lento laskeutunut tai kaato valmis).
    var contentEnd: Double {
        max(flights.map { $0.delay + $0.duration + $0.linger }.max() ?? 0, burns.map(\.endAt).max() ?? 0)
    }
    /// Vaiheen loppu: viimeisen alivaiheen loppu + vaiheen loppuväli. Vuoro vaihtuu vasta tässä.
    var duration: Double { contentEnd + FlightPlanner.stepGap * speed }

    /// Hetket, joissa kehys muuttuu (lentojen lähdöt, kaadon vaiheet).
    var boundaries: [Double] {
        var b: Set<Double> = []
        for f in flights { b.insert(f.delay) }
        for p in burns {
            b.formUnion([p.showAt, p.gatherAt, p.flipAt, p.slideAt, p.endAt])
            b.formUnion(p.pulseTicks)
        }
        return b.filter { $0 > 0 }.sorted()
    }

    /// Rakentaa vaiheen aikajanan. `prev` = edellinen näytetty näkymä (nil = pöydän ensimmäinen näkymä), `known` = pinojen
    /// sisältö ennen vaihetta (kaatoa ja tikin pidätystä varten).
    static func make(step: Step, prev: BaseView?, mySeat: Int?, reduceMotion: Bool, speed: Double = 1,
                     known: [String: [Card]] = [:]) -> StepTimeline {
        let next = step.view.base
        let ctx = FlightContext(game: next.game, mySeat: mySeat, numPlayers: next.numPlayers, pileIDs: Set(next.piles.map(\.id)),
                                knownPiles: known, aceHigh: next.aceEnd == "high")
        var flights: [CardFlight] = []
        var burns: [BurnPlan] = []
        if step.kind == .initialDeal || prev.map({ FlightPlanner.startsNewGame(prev: $0, next: next) }) == true {
            flights = FlightPlanner.initialDealBatch(id: 0, view: next, game: next.game, reduceMotion: reduceMotion)?.flights ?? []
        } else {
            (flights, burns) = FlightPlanner.plan(events: step.events, context: ctx, reduceMotion: reduceMotion)
            if !reduceMotion, let prev {
                let explained = FlightPlanner.seatDelta(events: step.events, context: ctx)
                let growth = FlightPlanner.handGrowthBatch(id: 0, prev: prev, next: next, mySeat: mySeat, explained: explained, context: ctx)
                flights += growth?.flights ?? []
            }
        }
        var t = StepTimeline(seq: step.seq, flights: flights, burns: burns, speed: 1)
        for i in t.flights.indices { t.flights[i].id = i }
        t = t.scaled(by: speed)
        // Yläraja `maxStepMs` (kuten palvelimen arviossa): pitkä vaihe kutistetaan, järjestys säilyy.
        let cap = Double(AnimTiming.maxStepMs) / 1000
        if t.duration > cap, t.duration > 0 { return t.scaled(by: cap / t.duration) }
        return t
    }

    /// Kiritila (3.8): kestot kerrotaan; lennon alaraja 120 ms ja showcasen pysähdyksen alaraja 200 ms. Järjestys säilyy.
    func scaled(by f: Double) -> StepTimeline {
        guard f != 1 else { return self }
        var t = self
        t.speed *= f
        let minFlight = Double(AnimTiming.catchUpMinFlightMs) / 1000
        for i in t.flights.indices {
            t.flights[i].delay *= f
            t.flights[i].duration = t.flights[i].duration > minFlight ? max(minFlight, t.flights[i].duration * f) : t.flights[i].duration
            if t.flights[i].linger > 0 { t.flights[i].linger = max(0.2, t.flights[i].linger * f) }
        }
        t.burns = burns.map { $0.scaled(by: f) }
        return t
    }
}

/// Näytetyn kehyksen muodostus (3.3): `next`-näkymän päälle lisätään vielä lähtemättömät kortit ja kaatosarjan aikainen pino.
/// Saapuvat kortit piilotetaan `HiddenArrivals`illa (varaavat tilaa piilossa) ja pinojen tikki-/ottopidätykset hoitaa `TrickHold`.
enum FrameComposer {
    /// Pino hetkellä `t`: kaatosarjan aikana kaadettavat kortit näkyvät pinossa heitettyinä kokoamiseen asti, sen jälkeen pino on
    /// tyhjä (kortit ovat `BurnStackView`ssä) kaadon loppuun; pakka näyttää lähtemättömät kortit (nostokortti ei näy ennen kaatoa).
    static func pile(_ pile: PileView, timeline: StepTimeline, t: Double) -> PileView {
        var p = pile
        if let plan = timeline.burns.first(where: { $0.pileID == pile.id && t < $0.endAt }) {
            if plan.pileShowsCards(at: t) {
                p.cards = plan.cards.compactMap { $0.map(\.code) }
                p.count = plan.count
            } else {
                p.cards = []
                p.count = 0
            }
            return p
        }
        if DeckStack.isDeck(pile) {
            let waiting = timeline.flights.filter { $0.from == .pile(pile.id) && t < $0.delay }.count
            p.count += waiting
        }
        return p
    }

    /// Oman käden kortit, jotka ovat vielä lähtemättä (lento ei ole alkanut): kortti pysyy kädessä lentoonsa asti.
    static func handDeparting(timeline: StepTimeline, mySeat: Int?, t: Double) -> [Card] {
        guard let mySeat else { return [] }
        return timeline.flights.compactMap { f -> Card? in
            guard t < f.delay, let card = f.card, f.from.seatIndex == mySeat else { return nil }
            if case .seatAvatar = f.from { return nil }
            return card
        }
    }

    /// Vastustajien käsien lähtemättömät kortit paikoittain (viuhka pienenee vasta lennon alkaessa).
    static func seatDeparting(timeline: StepTimeline, mySeat: Int?, t: Double) -> [Int: Int] {
        var out: [Int: Int] = [:]
        for f in timeline.flights where t < f.delay {
            guard let s = f.from.seatIndex, s != mySeat else { continue }
            if case .seatAvatar = f.from { continue }
            out[s, default: 0] += 1
        }
        return out
    }

    /// B: korostettavat kortit (kultainen kehys) hetkellä `t`.
    static func highlight(timeline: StepTimeline, t: Double) -> BurnHighlight? {
        guard let plan = timeline.burns.first(where: { $0.highlighting(at: t) }), !plan.highlight.isEmpty else { return nil }
        return BurnHighlight(pileID: plan.pileID, cards: Set(plan.highlight), ordered: plan.highlight,
                             scale: plan.pulseScale(at: t), spread: plan.spreadProgress(at: t))
    }

    /// "Kaato!"-banneri näkyy B:stä kääntöön.
    static func bannerPlan(timeline: StepTimeline, t: Double) -> BurnPlan? {
        timeline.burns.first { t >= $0.showAt && t < $0.slideAt }
    }

    /// C-E: kaatonippu on lentokerroksessa.
    static func spritePlan(timeline: StepTimeline, t: Double) -> BurnPlan? {
        timeline.burns.first { $0.spriteActive(at: t) }
    }
}
