import Foundation
import KorttipeliCore

/// Pinon "pidätys": uusi näkymä tulee tapahtumien mukana ja lähdepino (tikki, kasinon pöytä) on jo tyhjentynyt, vaikka
/// sen kortit ovat vielä lähdössä jonossa olevassa lennossa. Pidetään edellinen pino näkyvissä ja piilotetaan kukin
/// kortti vasta sen lennon alkaessa: täysi tikki näkyy ennen keräystä eikä lento hyppää tyhjästä (SPEC 22.10.).
/// Puhdas logiikka; ajastus ja piirto TableView:ssä.
struct TrickHold: Equatable, Sendable {
    /// Pino, jonka sisältö pidetään.
    var pileID: String
    /// Näytettävät kortit pinossa (edellinen pino + lähtevät kortit), pinojärjestyksessä.
    var cards: [Card]
    /// Kortti -> lennon alku (sekuntia lentoerän alusta); sitä ennen kortti näkyy pinossa.
    var releases: [Card: Double]

    /// Ensimmäisen kortin lähtö.
    var release: Double { releases.values.min() ?? 0 }
    /// Viimeisen kortin lähtö: pidätys päättyy tämän jälkeen.
    var end: Double { releases.values.max() ?? 0 }

    /// Erän lennoista: jokaiselle pinolle, josta kortteja lähtee tarkasta paikastaan (`.card(_, .pile(id))`), pidätys.
    /// `known` = pinojen sisältö ennen tapahtumia. Pinon näytettävät kortit = tunnettu pino + lähtevät kortit, jotka
    /// eivät siinä vielä ole (esim. tikin viimeinen kortti, joka lyödään samassa erässä).
    static func holds(batch: FlightBatch, known: [String: [Card]]) -> [TrickHold] {
        var order: [String] = []
        var departures: [String: [(card: Card, delay: Double)]] = [:]
        for f in batch.flights.sorted(by: { $0.delay < $1.delay }) {
            guard case .card(let card, .pile(let id)) = f.from, f.card == card else { continue }
            if departures[id] == nil { order.append(id) }
            departures[id, default: []].append((card, f.delay))
        }
        return order.compactMap { id in
            guard let deps = departures[id] else { return nil }
            var cards = known[id] ?? []
            var releases: [Card: Double] = [:]
            for d in deps {
                if !cards.contains(d.card) { cards.append(d.card) }
                releases[d.card] = min(releases[d.card] ?? .infinity, d.delay)
            }
            return TrickHold(pileID: id, cards: cards, releases: releases)
        }
    }

    /// Tikin keräys (tapahtumat `trickWon`/`trick`): tikkipinon pidätys. `knownTrick` = tikin kortit ennen tapahtumia.
    static func make(events: [JSONValue], knownTrick: [Card], batch: FlightBatch) -> TrickHold? {
        guard events.contains(where: { ["trickWon", "trick"].contains($0["type"]?.stringValue ?? "") }) else { return nil }
        let id = batch.flights.compactMap { f -> String? in
            if f.flipToBack, case .card(_, .pile(let id)) = f.from { return id }
            return nil
        }.first
        guard let id else { return nil }
        return holds(batch: batch, known: [id: knownTrick]).first { $0.pileID == id }
    }

    /// Pidätyksen aikana pinon tilalle näytettävä pino: edellinen pino + lähtevät kortit (lähteneet piilotetaan erikseen).
    static func displayed(_ pile: PileView, held: [Card]?) -> PileView {
        guard let held else { return pile }
        var p = pile
        p.cards = held.map(\.code)
        p.count = held.count
        return p
    }
}

/// Pinojen sisällön muisti: jokaisen pelinäkymän pinot talletetaan tapahtumalaskurin kanssa, jotta tapahtumien jälkeen
/// tiedetään, mitä pinoissa oli ennen niitä (näkymä tulee tapahtumien perässä, joten nykyinen pino on jo uusi).
final class PileMemory {
    private var snapshots: [(events: Int, piles: [String: [Card]])] = []

    func record(_ piles: [PileView], eventCount: Int) {
        var d: [String: [Card]] = [:]
        for p in piles { d[p.id] = p.visibleCards }
        snapshots.append((eventCount, d))
        if snapshots.count > 12 { snapshots.removeFirst(snapshots.count - 12) }
    }

    /// Uusi peli: vanhat tilat unohdetaan ja uuden pelin alkunäkymä on ainoa tunnettu tila.
    func reset(to piles: [PileView], eventCount: Int) {
        snapshots = []
        record(piles, eventCount: eventCount)
    }

    /// Viimeisin talletettu tila, jonka tapahtumalaskuri on enintään `eventCount` (= tila ennen sen jälkeisiä tapahtumia).
    func before(eventCount: Int) -> [String: [Card]] {
        snapshots.last { $0.events <= eventCount }?.piles ?? snapshots.first?.piles ?? [:]
    }
}
