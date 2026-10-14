import Foundation
import KorttipeliCore

/// Pelikohtaiset tapahtumatekstit (game.event) suomeksi.
///
/// Tyyppi tulkitaan aina pelin id:n mukaan, koska sama tyyppinimi voi tarkoittaa eri asiaa
/// eri peleissä (esim. "burn" paskahousussa = pino kaatuu, ramina-pelissä = palaminen).
/// Tuntemattomat pelit tai tyypit muotoillaan yleisessä muodossa (`EventLog.line`).
enum EventText {
    /// Yksi rivi tapahtumasta. `name` antaa paikkaindeksin pelaajan nimen.
    static func line(game: String, event: JSONValue, name: @escaping (Int) -> String) -> String? {
        guard let type = event["type"]?.stringValue else { return nil }
        let c = Ctx(event: event, resolve: name)
        let specific: String?
        switch game {
        case "paskahousu": specific = paskahousu(type, c)
        case "ristikontra": specific = ristikontra(type, c)
        case "ristiseiska": specific = ristiseiska(type, c)
        case "seiskanvaihto": specific = seiskanvaihto(type, c)
        case "marjapussi": specific = marjapussi(type, c)
        case "ramina": specific = ramina(type, c)
        case "kasino", "laistokasino": specific = cardTable(type, c)
        default: specific = nil
        }
        return specific ?? EventLog.line(event, name: name)
    }

    static func lines(game: String, events: [JSONValue], limit: Int = 5, name: @escaping (Int) -> String) -> [String] {
        Array(events.compactMap { line(game: game, event: $0, name: name) }.suffix(limit))
    }

    // MARK: - Pelit

    private static func paskahousu(_ type: String, _ c: Ctx) -> String? {
        switch type {
        case "play": return c.said("pelasi", c.card)
        case "draw":
            guard let n = c.count else { return c.said("nosti kortin") }
            return c.said("nosti \(n) korttia")
        case "drawn": return c.said("nosti kortteja")          // yksityinen: kortit eivät näy muille
        case "burn": return "Pino kaatui!"
        case "pickUp": return c.said("nosti pinon")
        case "deadPile": return c.said("pelasi kuolleen pinon")
        case "out": return c.said("pääsi pois")
        case "reveal": return c.said("paljasti", c.card)
        default: return nil
        }
    }

    private static func ristikontra(_ type: String, _ c: Ctx) -> String? {
        switch type {
        case "play":
            if c.bool("fromDeck") { return c.said("pelasi pakasta", c.card) }
            return c.said("pelasi", c.card)
        case "trickWon":
            let cardText = c.cards.map { ": \($0)" } ?? ""
            return c.said("voitti tikin\(cardText) (\(c.int("points") ?? 0) p)")
        case "drawCount":
            guard let n = c.count else { return c.said("nosti kortteja") }
            return c.said("nosti \(n) korttia")
        case "draw": return c.said("nosti kortteja")
        case "gameOver":
            return c.str("summary").map { "Peli päättyi: \($0)" } ?? "Peli päättyi"
        default: return nil
        }
    }

    private static func ristiseiska(_ type: String, _ c: Ctx) -> String? {
        switch type {
        case "play": return c.said("pelasi", c.card)
        case "aceEnd":
            let end = c.str("end") == "low" ? "pieneksi" : "suureksi"
            return c.said("asetti ässän \(end)")
        case "win": return c.said("voitti kierroksen")
        case "continue": return c.said("jatkaa")
        default: return nil
        }
    }

    private static func seiskanvaihto(_ type: String, _ c: Ctx) -> String? {
        switch type {
        case "play": return c.said("pelasi", c.card)
        case "seven":
            guard let suit = c.suit else { return c.said("pelasi seiskan") }
            return c.said("vaihtoi maaksi \(suit)")
        case "draw":
            guard let n = c.count else { return c.said("nosti kortin") }
            return c.said("nosti \(n) korttia")
        case "drawn": return c.said("nosti kortteja")
        case "pass": return c.said("ohitti")
        case "lappu": return c.said("otti lapun")
        case "lappuPenalty":
            guard let n = c.count else { return c.said("sai lapun rangaistuksen") }
            return c.said("sai \(n) korttia lapun rangaistuksena")
        case "reverse": return c.said("vaihtoi kierroksen suunnan")
        case "reshuffle":
            guard let n = c.count else { return "Pakka sekoitettiin uudelleen" }
            return "Pakka sekoitettiin uudelleen (\(n) korttia)"
        case "finish":
            let who = c.names("winners").joined(separator: ", ")
            return who.isEmpty ? "Kierros päättyi" : "Pääsi pois: \(who)"
        default: return nil
        }
    }

    private static func marjapussi(_ type: String, _ c: Ctx) -> String? {
        switch type {
        case "deal":
            guard let leader = c.int("leader") else { return "Uusi jako" }
            return "Uusi jako, aloittaja: \(c.resolve(leader))"
        case "hand": return c.said("sai kätensä")
        case "play": return c.said("pelasi", c.card)
        case "declare":
            let label = c.str("kind") == "small" ? "pikkuvaltin" : "valtin"
            return c.said("ilmoitti \(label): \(c.suit ?? "?")")
        case "ask":
            if c.str("kind") == "half" { return c.said("kysyi maan \(c.suit ?? "?") toista puolta") }
            return c.said("kysyi, onko parilla K ja Q samasta maasta")
        case "answer":
            guard let suit = c.suit else { return c.said("vastasi: ei") }
            return c.said("vastasi: kyllä (\(suit))")
        case "trick":
            let winner = c.int("winner").map(c.resolve) ?? "Joku"
            return c.cards.map { "\(winner) voitti tikin: \($0)" } ?? "\(winner) voitti tikin"
        case "deal_end": return "Jako päättyi"
        default: return nil
        }
    }

    private static func ramina(_ type: String, _ c: Ctx) -> String? {
        switch type {
        case "deal":
            guard let dealer = c.int("dealer") else { return "Uusi jako" }
            return "Uusi jako, jakaja: \(c.resolve(dealer))"
        case "trump": return "Valtti: \(c.suit ?? "?")"
        case "decision":
            return c.str("decision") == "rest" ? c.said("huilaa") : c.said("osallistuu kierrokseen")
        case "takeTrump": return c.said("otti valtin", c.card)
        case "exchange":
            guard let n = c.count else { return c.said("vaihtoi kortteja") }
            return c.said("vaihtoi \(n) korttia")
        case "draw": return c.said("nosti kortteja")
        case "play": return c.said("pelasi", c.card)
        case "trickWon":
            let score = c.int("score").map { ", pisteet: \($0)" } ?? ""
            return c.said("voitti tikin\(score)")
        case "burn":
            guard let lost = c.int("lostScore") else { return c.said("paloi") }
            return c.said("paloi ja menetti \(lost) pistettä")
        case "chip":
            let reason = c.str("reason").map { " (\($0))" } ?? ""
            let pot = c.int("pot").map { ", potti \($0)" } ?? ""
            return c.said("maksoi potiin\(reason)\(pot)")
        case "win":
            if c.bool("capped") { return "Peli päättyi, voittaja: \(c.player ?? "?")" }
            let pot = (c.int("pot") ?? 0) > 0 ? ", potti \(c.int("pot") ?? 0)" : ""
            return c.said("voitti pelin\(pot)")
        case "voidDeal": return "Jako mitätöitiin, kukaan ei osallistunut"
        case "lonePlayer":
            let total = c.int("score").map { " (yhteensä \($0))" } ?? ""
            return c.said("oli ainoa osallistuja ja sai pisteen\(total)")
        default: return nil
        }
    }

    /// Kasino ja laistokasino: sama pöytäpelin tapahtumasto.
    private static func cardTable(_ type: String, _ c: Ctx) -> String? {
        switch type {
        case "capture":
            let take = EventLog.cardsText(c.event["take"]).map { " (\($0))" } ?? ""
            return c.said("otti", c.card.map { $0 + take })
        case "trail": return c.said("jätti pöytään", c.card)
        case "build":
            let what = c.bool("multi") ? "monirakennuksen" : "rakennuksen"
            let value = c.int("value").map { " \($0)" } ?? ""
            return c.said("teki \(what)\(value)", c.card)
        case "buildIncrease":
            let value = c.int("value").map { " arvoon \($0)" } ?? ""
            return c.said("korotti rakennuksen\(value)", c.card)
        case "mokki": return c.said("teki mökin")
        case "sweepRest": return c.said("korjasi pöydän")
        case "draw": return c.said("nosti kortteja")
        case "dealHand": return c.said("sai kortit")
        case "newDeal", "newRound":
            let deck = c.int("deckCount").map { " (pakassa \($0) korttia)" } ?? ""
            return (type == "newDeal" ? "Uusi jako" : "Uusi kierros") + deck
        case "dealMore":
            let deck = c.int("deckCount").map { " (pakassa \($0) korttia)" } ?? ""
            return "Jaettiin lisää kortteja" + deck
        case "dealScore":
            return c.int("points").map { "Jakopisteet: \($0)" } ?? "Jako päättyi"
        case "roundScore": return "Kierros päättyi"
        case "gameEnd": return "Peli päättyi"
        default: return nil
        }
    }
}

/// Tapahtuman kenttien apufunktiot. Yksityisiä kortteja (visibleTo) ei koskaan näytetä.
private struct Ctx {
    let event: JSONValue
    let resolve: (Int) -> String

    var player: String? { int("player").map(resolve) }

    /// Tekijä, tai yleinen "Joku" jos tapahtumasta puuttuu paikka.
    private var actor: String { player ?? "Joku" }

    /// "<tekijä> <teksti> [kortti]"
    func said(_ text: String, _ card: String? = nil) -> String {
        guard let card else { return "\(actor) \(text)" }
        return "\(actor) \(text) \(card)"
    }

    /// Kortit näytetään vain, jos tapahtuma on julkinen (ei visibleTo-rajoitusta).
    var card: String? { isPrivate ? nil : cards }
    var cards: String? { EventLog.cardsText(event["card"]) ?? EventLog.cardsText(event["cards"]) }

    var count: Int? { int("count") }
    var suit: String? { str("suit").map { Suit(rawValue: $0)?.name ?? $0 } }

    private var isPrivate: Bool { event["visibleTo"] != nil }

    func int(_ key: String) -> Int? { event[key]?.intValue }
    func str(_ key: String) -> String? { event[key]?.stringValue }
    func bool(_ key: String) -> Bool { event[key]?.boolValue ?? false }
    func names(_ key: String) -> [String] {
        (event[key]?.arrayValue ?? []).compactMap { $0.intValue.map(resolve) }
    }
}
