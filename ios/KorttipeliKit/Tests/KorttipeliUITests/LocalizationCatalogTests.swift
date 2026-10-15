import Testing
import Foundation
import KorttipeliCore
@testable import KorttipeliUI
@testable import KorttipeliNet

/// Varmistaa, että käyttäjälle näkyvät kiinteät tekstit löytyvät sekä suomeksi (lähdekieli) että englanniksi.
@Suite("Lokalisointi: kiinteät tekstit")
struct LocalizationCatalogTests {
    private static let uiKeys: [String] = [
        "Ei rajaa", "30 sekuntia", "1 minuutti", "2 minuuttia", "5 minuuttia", "15 minuuttia", "1 tunti", "24 tuntia",
        "Julkinen pöytä", "Yksityinen pöytä", "Palvelinvirhe.", "Botin lisäys epäonnistui.", "Eston poisto epäonnistui.",
        "Estäminen epäonnistui.", "Ilmiannon lähetys epäonnistui.", "Kirjautuminen epäonnistui.", "Koodin lähetys epäonnistui.",
        "Liittyminen epäonnistui.", "Pelin aloitus epäonnistui.", "Poistuminen epäonnistui.", "Uuden pelin aloitus epäonnistui.", "Uusi peli", "Poistu", "Poistutaanko pöydästä?", "Pöydän perustaminen epäonnistui.",
        "Seuraaminen epäonnistui.", "Siirto epäonnistui.", "Tilin poisto epäonnistui.", "Viestin lähetys epäonnistui.",
        "Katsojat", "Hiljennä", "Poista hiljennys", "Bannaa", "Bannaa katsoja", "Bannataanko katsoja?", "Hiljennys epäonnistui.",
        "Bannaus epäonnistui.", "Sinut on poistettu pöydästä, etkä voi liittyä siihen uudelleen.",
        "Säännöt", "Pöytä", "Palvelin", "Botti", "Botti %lld", "Napauta valitaksesi", "Pelaa kortti", "Ei sallittu",
        "Ota kortit", "Ota %@", "Kaato!", "Äänet", "Nosta pino", "Napauta uudelleen vahvistaaksesi",
        "Vuoroaikaraja: %@", "Paikka %lld",
        "kyllä", "ei", "sinä", "botti", "autopilotilla", "ei yhteyttä", "%@ pistettä", "vuorossa",
        "ässä", "jätkä", "rouva", "kuningas", "%@, pöytä %lld",
        "Eniten kortteja", "Eniten patoja", "Ruutukymppi", "Patakakkonen", "Mökit", "Jaon pisteet", "Pienin pistemäärä voittaa", "Valitse jako", "Pistekortti",
        "Syrjään pantu (%lld korttia)", "Kukaan ei saanut (%lld korttia)",
        "%@ voitti %lld pisteellä", "%@ hävisi %lld pisteellä",
        "%@ voittivat %lld pisteellä", "%@ hävisivät %lld pisteellä",
    ]
    private static let netKeys: [String] = [
        "Palvelimen osoite on virheellinen.", "Ei yhteyttä palvelimeen.", "Yhteys katkesi.", "Palvelin ei vastannut ajoissa.",
        "Palvelin hylkäsi pyynnön.", "Palvelinvirhe.", "Palvelimen vastaus oli odottamaton.",
        "Liian monta yritystä, yritä hetken kuluttua.", "Koodin lähetys epäonnistui, tarkista osoite.",
        "Koodi on virheellinen tai vanhentunut.",
    ]

    @Test func uiKeysTranslated() {
        for key in Self.uiKeys {
            let fi = EventLoc.finnish.string(String.LocalizationValue(key))
            let en = EventLoc.english.string(String.LocalizationValue(key))
            #expect(!fi.isEmpty && !en.isEmpty, "tyhjä käännös: \(key)")
            #expect(en != key, "puuttuva en-käännös: \(key)")
        }
    }

    @Test func netKeysTranslated() {
        for key in Self.netKeys {
            let fi = NetText.string(String.LocalizationValue(key), language: "fi")
            let en = NetText.string(String.LocalizationValue(key), language: "en")
            #expect(fi == key, "suomenkielinen lähdeteksti muuttunut: \(key)")
            #expect(en != key && !en.isEmpty, "puuttuva en-käännös: \(key)")
        }
    }

    @Test func cardNamesBothLanguages() {
        #expect(EventLoc.finnish.cardName(Card("QH")!) == "hertta-rouva")
        #expect(EventLoc.english.cardName(Card("QH")!) == "queen of hearts")
        #expect(EventLoc.finnish.cardName(Card("7S")!) == "pata-7")
        #expect(EventLoc.english.cardName(Card("TC")!) == "10 of clubs")
        #expect(EventLoc.english.cardName(Card("AD")!) == "ace of diamonds")
    }

    @Test func cardCountPlural() {
        let one = EventLoc.english.string("\(1) korttia")
        let many = EventLoc.english.string("\(5) korttia")
        #expect(one == "1 card" && many == "5 cards")
    }
}
