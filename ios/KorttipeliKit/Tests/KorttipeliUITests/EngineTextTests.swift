import Testing
import Foundation
import KorttipeliCore
@testable import KorttipeliUI

private func m(_ key: String, _ params: [String: JSONValue] = [:]) -> Msg { Msg(key: key, params: params) }
private func fi(_ x: Msg) -> String { EngineText.text(x, fallback: "FALLBACK", loc: .finnish) }
private func en(_ x: Msg) -> String { EngineText.text(x, fallback: "FALLBACK", loc: .english) }

@Suite("Moottorin Msg-viestien renderöinti")
struct EngineTextTests {
    private struct Row: Decodable {
        var msg: Msg
        var fi: String
        var en: String
    }

    /// Referenssi: enginen oma renderöijä (ios/tools/gen-msg-fixture.ts) tuottaa odotetut tekstit kaikille avaimille.
    @Test func matchesEngineRendererInBothLanguages() throws {
        let rows = try JSONDecoder().decode([Row].self, from: UIFixture.data("engine_msgs"))
        #expect(rows.count > 250)
        #expect(Set(rows.map(\.msg.key)).count > 100)
        for r in rows {
            #expect(EngineText.text(r.msg, fallback: "FALLBACK", loc: .finnish) == r.fi, "fi \(r.msg.key) \(r.msg.params)")
            #expect(EngineText.text(r.msg, fallback: "FALLBACK", loc: .english) == r.en, "en \(r.msg.key) \(r.msg.params)")
        }
    }

    @Test func englishHasNoFinnish() throws {
        let rows = try JSONDecoder().decode([Row].self, from: UIFixture.data("engine_msgs"))
        for r in rows {
            let t = EngineText.text(r.msg, fallback: "", loc: .english)
            #expect(t.rangeOfCharacter(from: CharacterSet(charactersIn: "äöÄÖ")) == nil, "\(r.msg.key): \(t)")
            #expect(!t.contains("{") && !t.contains("eng."), "\(r.msg.key): \(t)")
        }
    }

    @Test func parameterContract() {
        #expect(fi(m("eng.casino.pile.takenSeat", ["n": 1])) == "Kääntöpakka (paikka 1)")
        #expect(en(m("eng.casino.pile.takenSeat", ["n": 1])) == "Won pile (seat 1)")
        // Card, Cards, CardsSum, Suit, Rank, Key
        #expect(fi(m("eng.casino.move.trail", ["moveCard": "7H"])) == "Pöytää hertta-7")
        #expect(en(m("eng.casino.move.trail", ["moveCard": "7H"])) == "Trail 7 of hearts")
        #expect(fi(m("eng.kasino.move.build", ["value": 9, "partsCardsSum": "4S,5H"])) == "Rakentaa 9: pata-4 + hertta-5")
        #expect(fi(m("eng.paskahousu.move.playTableMany", ["tableCards": "7H,KS"])) == "Lyö pöytäkortit hertta-7, pata-kuningas")
        #expect(fi(m("eng.paskahousu.move.playClaim", ["playCards": "3C", "claimRank": "T"])) == "Lyö risti-3 kuvapuoli alas, ilmoita 10")
        #expect(en(m("eng.paskahousu.move.playClaim", ["playCards": "3C,4C", "claimRank": "K"])) == "Play 3 of clubs, 4 of clubs face down, claim king")
        #expect(fi(m("eng.marjapussi.move.declare", ["declareSuit": "H"])) == "Ilmoita avioliitto: hertta")
        #expect(fi(m("eng.ristiseiska.status.turn.ace", ["seat": 2, "aceKey": "eng.ristiseiska.ace.low"])) == "Vuorossa paikka 2. Ässä: alimmaisena")
        #expect(fi(m("eng.paskahousu.move.playTableMany", ["tableCards": "7H,,X"])) == "Lyö pöytäkortit hertta-7, , X")
        // Seats: "1,3" -> "paikka 1, paikka 3"
        #expect(fi(m("eng.seiskanvaihto.result.stalled", ["winnerSeats": "1,3", "fewest": 2])) == "Peli pysähtyi: paikka 1, paikka 3 voitti vähiten kortteja (2)")
        #expect(en(m("eng.seiskanvaihto.result.stalled", ["winnerSeats": "1,3", "fewest": 2])).contains("seat 1, seat 3"))
    }

    @Test func pluralByCount() {
        #expect(fi(m("eng.ramina.move.exchange", ["count": 1, "exchangeCards": "2C"])) == "Vaihda 1 korttia (risti-2)")
        let one = en(m("eng.ramina.move.exchange", ["count": 1, "exchangeCards": "2C"]))
        let many = en(m("eng.ramina.move.exchange", ["count": 3, "exchangeCards": "2C,3C,4C"]))
        #expect(one == "Exchange 1 card (2 of clubs)")
        #expect(many == "Exchange 3 cards (2 of clubs, 3 of clubs, 4 of clubs)")
    }

    @Test func turnParameterAndStatusFormatting() throws {
        let status = m("eng.seiskanvaihto.status", ["seat": 2, "currentSuit": "H", "turn": 2])
        // Ilman muotoilijaa moottorin oma "Paikan N vuoro: …"
        #expect(fi(status) == "Paikan 2 vuoro: Vuorossa paikka 2, maa: hertta")
        var base = BaseView(game: "seiskanvaihto", numPlayers: 3, status: "Paikan 2 vuoro: Vuorossa paikka 2, maa: hertta", statusMsg: status)
        #expect(EngineText.status(base, mySeat: 1, nameOf: { _ in "Ville" }, loc: .finnish) == "Sinun vuorosi: Vuorossa paikka 2, maa: hertta")
        #expect(EngineText.status(base, mySeat: 0, nameOf: { $0 == 1 ? "Ville" : nil }, loc: .finnish) == "Vuorossa Ville: Vuorossa paikka 2, maa: hertta")
        let e = EngineText.status(base, mySeat: 1, nameOf: { _ in nil }, loc: .english)
        #expect(e.hasPrefix("Your turn: "))
        #expect(EngineText.status(base, mySeat: 0, nameOf: { _ in "Ville" }, loc: .english).hasPrefix("Ville’s turn: "))
        // Nimetön vastustaja: moottorin oma muoto
        #expect(EngineText.status(base, mySeat: 0, nameOf: { _ in nil }, loc: .finnish).hasPrefix("Paikan 2 vuoro: "))
        base.statusMsg = nil
        #expect(EngineText.status(base, mySeat: 0, nameOf: { _ in nil }, loc: .english) == "Paikan 2 vuoro: Vuorossa paikka 2, maa: hertta")
    }

    @Test func unknownKeyFallsBackToServerText() {
        #expect(EngineText.text(m("eng.ei.olemassa"), fallback: "Palvelimen teksti", loc: .english) == "Palvelimen teksti")
        #expect(EngineText.text(nil, fallback: "Palvelimen teksti", loc: .english) == "Palvelimen teksti")
    }

    @Test func eventReasonAndSummary() {
        let chip: JSONValue = .object(["type": .string("chip"), "player": 1, "pot": 4, "reason": "palaminen",
                                       "reasonMsg": .object(["key": "eng.ramina.reason.burn"])])
        #expect(EventText.line(game: "ramina", event: chip, loc: .finnish, name: { "P\($0 + 1)" }) == "P2 maksoi potiin (palaminen), potti 4")
        #expect(EventText.line(game: "ramina", event: chip, loc: .english, name: { "P\($0 + 1)" }) == "P2 paid into the pot (burning), pot: 4")
        let over: JSONValue = .object(["type": .string("gameOver"), "summary": "Tasapeli 3–3.",
                                       "summaryMsg": .object(["key": "eng.ristikontra.result.draw", "params": .object(["p0": 3, "p1": 3])])])
        let line = EventText.line(game: "ristikontra", event: over, loc: .english, name: { "P\($0 + 1)" })
        #expect(line == "Game over: Draw 3–3.")
    }

    @Test func modelsDecodeNewFieldsAndOldServer() throws {
        let json = #"""
        {"game":"kasino","numPlayers":2,"status":"Jako 1","statusMsg":{"key":"eng.kasino.status","params":{"deal":1,"seat":1,"scores":"0 – 0","target":16}},
         "piles":[{"id":"table","label":"Pöytä","labelMsg":{"key":"eng.common.pile.table"},"cards":[],"count":4},{"id":"deck","label":"Pakka","cards":[],"count":40}],
         "players":[{"handCount":4,"info":{"Mökit":0},"infoMsg":{"Mökit":{"key":"eng.casino.info.sweeps"}}}],
         "legalMoves":[{"move":{"type":"trail"},"label":"Pöytää 7H","labelMsg":{"key":"eng.casino.move.trail","params":{"moveCard":"7H"}}},{"move":{"type":"x"},"label":"Vanha"}]}
        """#
        let v = try JSONDecoder().decode(ClientView.self, from: Data(json.utf8))
        #expect(v.base.statusMsg?.key == "eng.kasino.status")
        #expect(v.base.piles[0].labelMsg?.key == "eng.common.pile.table")
        #expect(v.base.piles[1].labelMsg == nil)
        #expect(v.base.players[0].infoMsg?["Mökit"]?.key == "eng.casino.info.sweeps")
        #expect(v.legalMoves[0].labelMsg?.params["moveCard"] == .string("7H"))
        #expect(v.legalMoves[1].labelMsg == nil)
        #expect(EngineText.label(v.base.piles[0], loc: .english) == "Table")
        #expect(EngineText.label(v.base.piles[1], loc: .english) == "Pakka")
        #expect(EngineText.status(v.base, mySeat: nil, nameOf: { _ in nil }, loc: .english).contains("Deal 1"))
    }

    @Test func configSummaryAndNamesPerLanguage() throws {
        let json = #"""
        {"id":"x","name":"Peli","nameEn":"Game","minPlayers":2,"maxPlayers":4,
         "configSchema":{"type":"object","properties":{
           "hard":{"type":"boolean","title":"Kova kakkonen","titleEn":"Hard two","description":"Kuvaus","descriptionEn":"Description","default":true},
           "mode":{"type":"string","title":"Tila","titleEn":"Mode","enum":["a","b"],"enumTitles":["Eka","Toka"],"enumTitlesEn":["First","Second"],"default":"b"}}},
         "presets":[{"id":"p","name":"Perinteinen","nameEn":"Traditional","config":{}}]}
        """#
        let g = try JSONDecoder().decode(GameInfo.self, from: Data(json.utf8))
        let cfg = g.config(applying: nil)
        let fiLines = g.configSchema.summarize(cfg, yes: "kyllä", no: "ei")
        let enLines = g.configSchema.summarize(cfg, yes: "yes", no: "no", english: true)
        #expect(Set(fiLines) == ["Kova kakkonen: kyllä", "Tila: Toka"])
        #expect(Set(enLines) == ["Hard two: yes", "Mode: Second"])
        #expect(g.displayName(english: true) == "Game" && g.displayName(english: false) == "Peli")
        #expect(g.presets[0].displayName(english: true) == "Traditional")
        // Vanha palvelin: ei En-kenttiä -> suomi
        let old = ConfigProperty(type: .boolean, title: "Vain suomi", default: .bool(false))
        #expect(old.displayTitle(english: true) == "Vain suomi")
    }
}
