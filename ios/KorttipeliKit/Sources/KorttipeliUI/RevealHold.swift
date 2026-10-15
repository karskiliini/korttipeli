import Foundation
import KorttipeliCore

/// Paskahousun "kokeile pakasta" / piilokortti, kun kortti ei käy: uusi näkymä tulee tapahtumien mukana ja pino on jo tyhjä.
/// Pidetään edellinen pino näkyvissä, jotta paljastettu kortti ehtii kääntyä ja laskeutua pinon päälle, ja pino (kortti
/// mukana, kasvot ylöspäin) lähtee käteen vasta sen jälkeen. Puhdas logiikka; ajastus ja piirto TableView:ssä.
struct RevealHold: Equatable, Sendable {
    /// Pino ennen paljastusta.
    var cards: [Card]
    /// Paljastettu kortti (lisätään pinon päälle; piilotettu laskeutumiseen asti `HiddenArrivals`illa).
    var revealed: Card
    /// Pidätys päättyy: pinon noston lennon alku (sekuntia lentoerän alusta).
    var release: Double

    /// Tuoreiden tapahtumien viimeisin paljastus, jota seuraa saman pelaajan pinon nosto. Pidätyksen kesto saadaan
    /// lentoerästä (paljastetun kortin lento pinosta pelaajalle).
    static func make(events: [JSONValue], knownPile: [Card], batch: FlightBatch) -> RevealHold? {
        guard let i = events.lastIndex(where: { e in
            e["type"]?.stringValue == "reveal" && (e["fromDeck"]?.boolValue == true || e["hidden"]?.boolValue == true)
        }), i + 1 < events.count, events[i + 1]["type"]?.stringValue == "pickUp",
              let p = events[i]["player"]?.intValue, events[i + 1]["player"]?.intValue == p,
              let card = events[i]["card"]?.stringValue.flatMap(Card.init),
              !knownPile.contains(card),
              let pick = batch.flights.first(where: { $0.card == card && $0.to == .seat(p) && !$0.flip })
        else { return nil }
        return RevealHold(cards: knownPile, revealed: card, release: pick.delay)
    }

    /// Pidätyksen aikana pääpinon tilalle näytettävä pino: edellinen pino + paljastettu kortti.
    static func displayed(_ pile: PileView, hold: RevealHold?) -> PileView {
        guard let hold, pile.id == "pile" else { return pile }
        var p = pile
        let all = hold.cards + [hold.revealed]
        p.cards = all.map(\.code)
        p.count = all.count
        return p
    }
}
