import Foundation
import KorttipeliCore

/// Pelikohtaiset tapahtumatekstit (game.event). Jokainen lause on kokonainen lokalisoitu
/// muotomerkkijono (String Catalog, avaimena suomenkielinen teksti), jotta sanajärjestys
/// voi olla eri kielissä erilainen.
///
/// Tyyppi tulkitaan aina pelin id:n mukaan, koska sama tyyppinimi voi tarkoittaa eri asiaa
/// eri peleissä (esim. "burn" paskahousussa = pino kaatuu, ramina-pelissä = palaminen).
/// Tuntemattomat pelit tai tyypit muotoillaan yleisessä muodossa (`EventLog.line`).
enum EventText {
    /// Yksi rivi tapahtumasta. `name` antaa paikkaindeksin pelaajan nimen.
    static func line(game: String, event: JSONValue, loc: EventLoc = .current, name: @escaping (Int) -> String) -> String? {
        guard let type = event["type"]?.stringValue else { return nil }
        let c = Ctx(event: event, resolve: name, loc: loc)
        let specific: String?
        switch game {
        case "paskahousu": specific = paskahousu(type, c)
        case "ristikontra": specific = ristikontra(type, c)
        case "ristiseiska": specific = ristiseiska(type, c)
        case "seiskanvaihto": specific = seiskanvaihto(type, c)
        case "marjapussi": specific = marjapussi(type, c)
        case "ramina": specific = ramina(type, c)
        case "kasino", "laistokasino": specific = cardTable(type, c)
        case "tractor": specific = tractor(type, c)
        default: specific = nil
        }
        return specific ?? EventLog.line(event, loc: loc, name: name)
    }

    static func lines(game: String, events: [JSONValue], limit: Int = 5, loc: EventLoc = .current, name: @escaping (Int) -> String) -> [String] {
        Array(events.compactMap { line(game: game, event: $0, loc: loc, name: name) }.suffix(limit))
    }


    // MARK: - Pelit

    private static func paskahousu(_ type: String, _ c: Ctx) -> String? {
        let a = c.actor
        switch type {
        case "play":
            if c.bool("faceDown"), let n = c.count {
                return c.L("\(a) löi \(n) korttia kuvapuoli alas: \(c.claim)")
            }
            return c.withCard({ "\(a) pelasi \($0)" }, else: "\(a) pelasi")
        case "challenge":
            let outOfTurn = c.bool("outOfTurn")
            if let t = c.int("target") {
                return outOfTurn ? c.L("\(a) epäili vuoron ulkopuolelta pelaajan \(c.resolve(t)) ilmoitusta: Valetta!")
                                 : c.L("\(a) epäili pelaajan \(c.resolve(t)) ilmoitusta: Valetta!")
            }
            return outOfTurn ? c.L("\(a) epäili vuoron ulkopuolelta: Valetta!") : c.L("\(a) epäili: Valetta!")
        case "accept": return c.L("\(a) ei epäillyt")
        case "draw": return c.drew()
        case "drawn": return c.L("\(a) nosti kortteja")          // yksityinen: kortit eivät näy muille
        case "burn": return c.L("Pino kaatui!")
        case "pickUp": return c.L("\(a) nosti pinon")
        case "deadPile": return c.L("\(a) pelasi kuolleen pinon")
        case "out": return c.L("\(a) pääsi pois")
        case "reveal":
            if let lie = c.event["lie"]?.boolValue, let shown = c.card {
                return lie ? c.L("\(a) jäi kiinni valheesta: \(shown)") : c.L("\(a) puhui totta: \(shown)")
            }
            return c.withCard({ "\(a) paljasti \($0)" }, else: "\(a) paljasti")
        case "swap":
            if let pair = c.cardPair { return c.L("\(a) vaihtoi \(pair.0) ↔ \(pair.1)") }
            return c.L("\(a) vaihtoi pöytäkortin")
        case "ready": return c.L("\(a) on valmis")
        case "starter": return c.withCard({ "\(a) aloittaa (pienin punainen kortti): \($0)" }, else: "\(a) aloittaa")
        default: return nil
        }
    }

    private static func ristikontra(_ type: String, _ c: Ctx) -> String? {
        let a = c.actor
        switch type {
        case "play":
            if c.bool("fromDeck") { return c.withCard({ "\(a) pelasi pakasta \($0)" }, else: "\(a) pelasi pakasta") }
            return c.withCard({ "\(a) pelasi \($0)" }, else: "\(a) pelasi")
        case "trickWon":
            let points = c.int("points") ?? 0
            if let cards = c.cards { return c.L("\(a) voitti tikin: \(cards) (\(points) p)") }
            return c.L("\(a) voitti tikin (\(points) p)")
        case "drawCount":
            guard c.count != nil else { return c.L("\(a) nosti kortteja") }
            return c.drew()
        case "draw": return c.L("\(a) nosti kortteja")
        case "redKingRejected":
            guard let tried = EventLog.cardsText(c.event["card"]) else { return c.L("\(a) yritti pelata punaisen kurkon – ei sallittu") }
            guard let first = EventLog.cardsText(c.event["revealed"]?["card"]) else { return c.L("\(a) yritti pelata \(tried) – ei sallittu") }
            return c.L("\(a) yritti pelata \(tried) – ei sallittu: \(first) on jo pelattu")
        case "gameOver":
            if let summary = c.str("summary") {
                return c.L("Peli päättyi: \(EngineText.text(Msg(json: c.event["summaryMsg"]), fallback: summary, name: c.resolve, loc: c.loc))")
            }
            return c.L("Peli päättyi")
        default: return nil
        }
    }

    private static func ristiseiska(_ type: String, _ c: Ctx) -> String? {
        let a = c.actor
        switch type {
        case "play": return c.withCard({ "\(a) pelasi \($0)" }, else: "\(a) pelasi")
        case "aceEnd":
            // A = 1 (end low) tai A = 14 (end high); `value` tulee moottorilta.
            let v = c.int("value") ?? (c.str("end") == "low" ? 1 : 14)
            return c.L("\(a) valitsi ässän arvoksi \(v)")
        case "close":
            let side = c.str("side") == "low" ? c.L("alapuoli") : c.L("yläpuoli")
            return c.L("Maan \(c.suit ?? "?") \(side) sulkeutui")
        case "ask": return c.L("\(a) pyytää kortin edelliseltä pelaajalta")
        case "give": return c.L("\(a) antoi kortin pelaajalle \(c.int("to").map(c.resolve) ?? c.someone)")
        case "take": return c.L("\(a) otti kortin pelaajalta \(c.int("from").map(c.resolve) ?? c.someone)")
        case "win": return c.L("\(a) voitti kierroksen")
        case "continue": return c.L("\(a) jatkaa")
        default: return nil
        }
    }

    private static func seiskanvaihto(_ type: String, _ c: Ctx) -> String? {
        let a = c.actor
        switch type {
        case "play": return c.withCard({ "\(a) pelasi \($0)" }, else: "\(a) pelasi")
        case "seven":
            guard let suit = c.suit else { return c.L("\(a) pelasi seiskan") }
            return c.L("\(a) vaihtoi maaksi \(suit)")
        case "draw": return c.drew()
        case "drawn": return c.L("\(a) nosti kortteja")
        case "pass": return c.L("\(a) ohitti")
        case "lappu": return c.L("\(a) otti lapun")
        case "lappuPenalty":
            guard let n = c.count else { return c.L("\(a) sai lapun rangaistuksen") }
            return c.L("\(a) sai \(n) korttia lapun rangaistuksena")
        case "reverse": return c.L("\(a) vaihtoi kierroksen suunnan")
        case "reshuffle":
            guard let n = c.count else { return c.L("Pakka sekoitettiin uudelleen") }
            return c.L("Pakka sekoitettiin uudelleen (\(n) korttia)")
        case "finish":
            let who = c.names("winners").joined(separator: ", ")
            return who.isEmpty ? c.L("Kierros päättyi") : c.L("Pääsi pois: \(who)")
        default: return nil
        }
    }

    private static func marjapussi(_ type: String, _ c: Ctx) -> String? {
        let a = c.actor
        switch type {
        case "deal":
            guard let leader = c.int("leader") else { return c.L("Uusi jako") }
            return c.L("Uusi jako, aloittaja: \(c.resolve(leader))")
        case "hand": return c.L("\(a) sai kätensä")
        case "play": return c.withCard({ "\(a) pelasi \($0)" }, else: "\(a) pelasi")
        case "declare":
            let suit = c.suit ?? "?"
            return c.str("kind") == "small" ? c.L("\(a) ilmoitti pikkuvaltin: \(suit)") : c.L("\(a) ilmoitti valtin: \(suit)")
        case "ask":
            if c.str("kind") == "half" { return c.L("\(a) kysyi maan \(c.suit ?? "?") toista puolta") }
            return c.L("\(a) kysyi, onko parilla K ja Q samasta maasta")
        case "answer":
            guard let suit = c.suit else { return c.L("\(a) vastasi: ei") }
            return c.L("\(a) vastasi: kyllä (\(suit))")
        case "trick":
            let winner = c.int("winner").map(c.resolve) ?? c.someone
            if let cards = c.cards { return c.L("\(winner) voitti tikin: \(cards)") }
            return c.L("\(winner) voitti tikin")
        case "deal_end": return c.L("Jako päättyi")
        default: return nil
        }
    }

    private static func ramina(_ type: String, _ c: Ctx) -> String? {
        let a = c.actor
        switch type {
        case "deal":
            guard let dealer = c.int("dealer") else { return c.L("Uusi jako") }
            return c.L("Uusi jako, jakaja: \(c.resolve(dealer))")
        case "trump": return c.L("Valtti: \(c.suit ?? "?")")
        case "decision":
            return c.str("decision") == "rest" ? c.L("\(a) huilaa") : c.L("\(a) osallistuu kierrokseen")
        case "takeTrump": return c.withCard({ "\(a) otti valtin \($0)" }, else: "\(a) otti valtin")
        case "exchange":
            guard let n = c.count else { return c.L("\(a) vaihtoi kortteja") }
            return c.L("\(a) vaihtoi \(n) korttia")
        case "draw": return c.L("\(a) nosti kortteja")
        case "play": return c.withCard({ "\(a) pelasi \($0)" }, else: "\(a) pelasi")
        case "trickWon":
            guard let score = c.int("score") else { return c.L("\(a) voitti tikin") }
            return c.L("\(a) voitti tikin, pisteet: \(score)")
        case "burn":
            guard let lost = c.int("lostScore") else { return c.L("\(a) paloi") }
            return c.L("\(a) paloi ja menetti \(lost) pistettä")
        case "chip":
            let reason = c.str("reason").map { EngineText.text(json: c.event["reasonMsg"], fallback: $0, loc: c.loc) }
            switch (reason, c.int("pot")) {
            case (let reason?, let pot?): return c.L("\(a) maksoi potiin (\(reason)), potti \(pot)")
            case (let reason?, nil): return c.L("\(a) maksoi potiin (\(reason))")
            case (nil, let pot?): return c.L("\(a) maksoi potiin, potti \(pot)")
            case (nil, nil): return c.L("\(a) maksoi potiin")
            }
        case "win":
            if c.bool("capped") { return c.L("Peli päättyi, voittaja: \(c.player ?? "?")") }
            let pot = c.int("pot") ?? 0
            return pot > 0 ? c.L("\(a) voitti pelin, potti \(pot)") : c.L("\(a) voitti pelin")
        case "voidDeal": return c.L("Jako mitätöitiin, kukaan ei osallistunut")
        case "lonePlayer":
            guard let total = c.int("score") else { return c.L("\(a) oli ainoa osallistuja ja sai pisteen") }
            return c.L("\(a) oli ainoa osallistuja ja sai pisteen (yhteensä \(total))")
        default: return nil
        }
    }

    private static func tractor(_ type: String, _ c: Ctx) -> String? {
        let a = c.actor
        switch type {
        case "declare":
            let trump = TractorText.trump(c.str("trump"), loc: c.loc)
            return c.withCard({ "\(a) näytti \($0), valtti: \(trump)" }, else: "\(a) ilmoitti valtin: \(trump)")
        case "pass": return c.L("\(a) passasi")
        case "redeal": return c.L("Kukaan ei ilmoittanut valttia, kortit jaettiin uudelleen")
        case "kittyReveal":
            return c.L("Pohjasta käännettiin \(c.cards ?? "–"), valtti: \(TractorText.trump(c.str("trump"), loc: c.loc))")
        case "kittyTaken": return c.L("\(a) otti pohjan (\(c.count ?? 8) korttia)")
        case "kittyCards": return c.L("\(a) sai pohjakortit")       // yksityinen: kortteja ei kirjoiteta lokiin
        case "bury": return c.L("\(a) hautasi \(c.count ?? 8) korttia")
        case "throwFailed":
            return c.L("\(a) yritti yhdistelmää \(c.cardList("attempted") ?? "–"), mutta joutui lyömään \(c.cardList("forced") ?? "–") (rangaistus \(c.int("penalty") ?? 0) p)")
        case "play": return c.withCard({ "\(a) pelasi \($0)" }, else: "\(a) pelasi")
        case "trickWon": return c.L("\(a) voitti tikin (\(c.int("points") ?? 0) p)")
        case "handResult":
            return TractorHandResult(json: c.event).map { TractorText.result($0, name: c.resolve, loc: c.loc) }
        case "newHand":
            return c.L("Jako \(c.int("hand") ?? 0) alkaa, tasoarvo \(TractorText.level(c.int("level") ?? 2))")
        case "gameOver":
            guard let summary = c.str("summary") else { return c.L("Peli päättyi") }
            return c.L("Peli päättyi: \(EngineText.text(Msg(json: c.event["summaryMsg"]), fallback: summary, name: c.resolve, loc: c.loc))")
        default: return nil
        }
    }

    /// Kasino ja laistokasino: sama pöytäpelin tapahtumasto.
    private static func cardTable(_ type: String, _ c: Ctx) -> String? {
        let a = c.actor
        switch type {
        case "capture":
            let take = EventLog.cardsText(c.event["take"])
            let shown = c.card.map { card in take.map { "\(card) (\($0))" } ?? card }
            guard let shown else { return c.L("\(a) otti") }
            return c.L("\(a) otti \(shown)")
        case "trail": return c.withCard({ "\(a) jätti pöytään \($0)" }, else: "\(a) jätti pöytään")
        case "build":
            // Kortti liitetään lopuksi; se on lauseen viimeinen osa kaikilla kielillä.
            let multi = c.bool("multi")
            let base: String
            if let v = c.int("value") {
                base = multi ? c.L("\(a) teki monirakennuksen \(v)") : c.L("\(a) teki rakennuksen \(v)")
            } else {
                base = multi ? c.L("\(a) teki monirakennuksen") : c.L("\(a) teki rakennuksen")
            }
            return c.card.map { "\(base) \($0)" } ?? base
        case "buildIncrease":
            let base = c.int("value").map { c.L("\(a) korotti rakennuksen arvoon \($0)") } ?? c.L("\(a) korotti rakennuksen")
            return c.card.map { "\(base) \($0)" } ?? base
        case "mokki": return c.L("\(a) teki mökin")
        case "sweepRest": return c.L("\(a) korjasi pöydän")
        case "draw": return c.L("\(a) nosti kortteja")
        case "dealHand": return c.L("\(a) sai kortit")
        case "newDeal":
            guard let n = c.int("deckCount") else { return c.L("Uusi jako") }
            return c.L("Uusi jako (pakassa \(n) korttia)")
        case "newRound":
            guard let n = c.int("deckCount") else { return c.L("Uusi kierros") }
            return c.L("Uusi kierros (pakassa \(n) korttia)")
        case "dealMore":
            guard let n = c.int("deckCount") else { return c.L("Jaettiin lisää kortteja") }
            return c.L("Jaettiin lisää kortteja (pakassa \(n) korttia)")
        case "dealScore":
            guard let p = c.int("points") else { return c.L("Jako päättyi") }
            return c.L("Jakopisteet: \(p)")
        case "roundScore": return c.L("Kierros päättyi")
        case "gameEnd": return c.L("Peli päättyi")
        default: return nil
        }
    }
}

/// Lokalisoinnin lähde: bundle (josta käännökset haetaan) ja muotoilulokaali.
/// Oletus seuraa laitteen kieltä; testit voivat pakottaa kielen `forLanguage`-tehtaalla.
struct EventLoc: @unchecked Sendable {
    let bundle: Bundle
    let locale: Locale
    /// Kielikoodi moottorin tekstejä varten ("fi" tai "en"; muut kielet käyttävät suomea).
    var lang: String = "fi"
    var isEnglish: Bool { lang == "en" }

    static var current: EventLoc {
        EventLoc(bundle: .module, locale: .current, lang: Bundle.module.preferredLocalizations.first == "en" ? "en" : "fi")
    }
    static let finnish = forLanguage("fi")
    static let english = forLanguage("en")

    /// Pakottaa tietyn kielen käännökset (esim. "en"); puuttuvalla kielellä palataan oletukseen.
    static func forLanguage(_ code: String) -> EventLoc {
        let b = Bundle.module.path(forResource: code, ofType: "lproj").flatMap(Bundle.init(path:)) ?? .module
        return EventLoc(bundle: b, locale: Locale(identifier: code), lang: code == "en" ? "en" : "fi")
    }

    func string(_ v: String.LocalizationValue) -> String {
        String(localized: v, bundle: bundle, locale: locale)
    }

    /// Kortin koko nimi ruudunlukijalle: fi "hertta-rouva", en "queen of hearts".
    func cardName(_ c: Card) -> String {
        if c.isJoker { return c.isRed ? string("punainen jokeri") : string("musta jokeri") }
        let suit = suitName(c.suit)
        let rank: String
        switch c.rank {
        case 1: rank = string("ässä")
        case 11: rank = string("jätkä")
        case 12: rank = string("rouva")
        case 13: rank = string("kuningas")
        default: rank = c.rankLabel
        }
        return string("\(suit)-\(rank)")
    }

    func suitName(_ s: Suit) -> String {
        switch s {
        case .clubs: return string("risti")
        case .diamonds: return string("ruutu")
        case .hearts: return string("hertta")
        case .spades: return string("pata")
        }
    }
}

/// Tapahtuman kenttien apufunktiot. Yksityisiä kortteja (visibleTo) ei koskaan näytetä.
private struct Ctx {
    let event: JSONValue
    let resolve: (Int) -> String
    let loc: EventLoc

    func L(_ v: String.LocalizationValue) -> String { loc.string(v) }

    var player: String? { int("player").map(resolve) }

    var someone: String { L("Joku") }

    /// Tekijä, tai yleinen "Joku" jos tapahtumasta puuttuu paikka.
    var actor: String { player ?? someone }

    /// Lause korttiversiona, jos julkinen kortti on tiedossa, muuten ilman korttia.
    func withCard(_ f: (String) -> String.LocalizationValue, else g: String.LocalizationValue) -> String {
        L(card.map(f) ?? g)
    }

    /// "<tekijä> nosti N korttia" (monikko katalogissa) tai ilman määrää.
    func drew() -> String {
        let a = actor
        guard let n = count else { return L("\(a) nosti kortin") }
        return L("\(a) nosti \(n) korttia")
    }

    /// Kortit näytetään vain, jos tapahtuma on julkinen (ei visibleTo-rajoitusta).
    var card: String? { isPrivate ? nil : cards }
    var cards: String? { EventLog.cardsText(event["card"], loc: loc) ?? EventLog.cardsText(event["cards"], loc: loc) }
    /// Muun kentän kortit (esim. epäonnistuneen heiton `forced`).
    func cardList(_ key: String) -> String? { isPrivate ? nil : EventLog.cardsText(event[key], loc: loc) }

    /// Kaksi korttia (esim. vaihto: käsikortti ja pöytäkortti) erillisinä; vain julkisissa tapahtumissa.
    var cardPair: (String, String)? {
        guard !isPrivate, let arr = event["cards"]?.arrayValue, arr.count == 2,
              let a = EventLog.cardsText(arr[0]), let b = EventLog.cardsText(arr[1]) else { return nil }
        return (a, b)
    }

    var count: Int? { int("count") }

    /// Valepaskan ilmoitettu arvo (rank-merkki A,2..9,T,J,Q,K) näytettäväksi.
    var claim: String { str("claim").map { $0 == "T" ? "10" : $0 } ?? "?" }
    var suit: String? { str("suit").map { Suit(rawValue: $0).map(loc.suitName) ?? $0 } }

    private var isPrivate: Bool { event["visibleTo"] != nil }

    func int(_ key: String) -> Int? { event[key]?.intValue }
    func str(_ key: String) -> String? { event[key]?.stringValue }
    func bool(_ key: String) -> Bool { event[key]?.boolValue ?? false }
    func names(_ key: String) -> [String] {
        (event[key]?.arrayValue ?? []).compactMap { $0.intValue.map(resolve) }
    }
}
