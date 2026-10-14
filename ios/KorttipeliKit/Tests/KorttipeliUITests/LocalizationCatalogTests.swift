import Testing
import Foundation
@testable import KorttipeliUI
@testable import KorttipeliNet

/// Varmistaa, että käyttäjälle näkyvät kiinteät tekstit löytyvät sekä suomeksi (lähdekieli) että englanniksi.
@Suite("Lokalisointi: kiinteät tekstit")
struct LocalizationCatalogTests {
    private static let uiKeys: [String] = [
        "Ei rajaa", "30 sekuntia", "1 minuutti", "2 minuuttia", "5 minuuttia", "15 minuuttia", "1 tunti", "24 tuntia",
        "Julkinen pöytä", "Yksityinen pöytä", "Palvelinvirhe.", "Botin lisäys epäonnistui.", "Eston poisto epäonnistui.",
        "Estäminen epäonnistui.", "Ilmiannon lähetys epäonnistui.", "Kirjautuminen epäonnistui.", "Koodin lähetys epäonnistui.",
        "Liittyminen epäonnistui.", "Pelin aloitus epäonnistui.", "Poistuminen epäonnistui.", "Pöydän perustaminen epäonnistui.",
        "Seuraaminen epäonnistui.", "Siirto epäonnistui.", "Tilin poisto epäonnistui.", "Viestin lähetys epäonnistui.",
        "Säännöt", "Pöytä", "Palvelin", "Botti", "Napauta valitaksesi", "Pelaa kortti",
        "Vuoroaikaraja: %@", "Paikka %lld",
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
}
