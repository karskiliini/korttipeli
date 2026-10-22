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
        #expect(fi(m("eng.ristiseiska.status.turn.ace", ["seat": 2, "aceKey": "eng.ristiseiska.ace.low"])) == "Vuorossa paikka 2. Ässä: A = 1")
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

    @Test func finishedStatusUsesNames() {
        let base = BaseView(game: "seiskanvaihto", numPlayers: 3, status: "Paikka 2 voitti", statusMsg: m("eng.seiskanvaihto.result.win", ["seat": 2]))
        #expect(EngineText.status(base, mySeat: 0, nameOf: { $0 == 1 ? "Ville" : nil }, loc: .finnish) == "Ville voitti")
        #expect(EngineText.status(base, mySeat: 0, nameOf: { $0 == 1 ? "Ville" : nil }, loc: .english) == "Ville won")
        #expect(EngineText.status(base, mySeat: 0, nameOf: { _ in nil }, loc: .finnish) == "Paikka 2 voitti")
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

    // MARK: - Tulosviesti pelaajien nimillä (peilaa web/test/result-names.test.ts)

    private static let seatNames = ["Minä", "Pekka", "Liisa", "Botti 1"]
    private static func nm(_ i: Int) -> String { seatNames[i] }
    private func named(_ x: Msg, _ loc: EventLoc) -> String { EngineText.text(x, fallback: "FALLBACK", name: Self.nm, loc: loc) }

    @Test func namedResults() {
        let cases: [(String, [String: JSONValue], String, String)] = [
            ("eng.paskahousu.result.loser", ["seat": 2], "Pekka on paskahousu", "Pekka is the paskahousu (loser)"),
            ("eng.ramina.result.win", ["seat": 1, "score": 100], "Minä sai 100 pistettä ja voitti pelin", "Minä reached 100 points and won the game"),
            ("eng.ramina.result.winPot", ["seat": 3, "score": 100, "pot": 8], "Liisa sai 100 pistettä ja voitti pelin (potti 8)", "Liisa reached 100 points and won the game (pot 8)"),
            ("eng.ristiseiska.result.win", ["seat": 4], "Botti 1 pääsi korteistaan eroon ensimmäisenä", "Botti 1 got rid of their cards first"),
            ("eng.ristiseiska.result.winScored.ace", ["seat": 2, "totals": "1, 2", "aceKey": "eng.ristiseiska.ace.low"],
             "Pekka pääsi korteistaan eroon ensimmäisenä. Pisteet: 1, 2. Ässä: A = 1", "Pekka got rid of their cards first. Scores: 1, 2. Ace: A = 1"),
            ("eng.seiskanvaihto.result.win", ["seat": 2], "Pekka voitti", "Pekka won"),
            ("eng.seiskanvaihto.result.stalled", ["winnerSeats": "2", "fewest": 3], "Peli pysähtyi: vähiten kortteja (3) oli pelaajalla Pekka", "The game stalled: Pekka had the fewest cards (3)"),
            ("eng.seiskanvaihto.result.stalled", ["winnerSeats": "1,3", "fewest": 3], "Peli pysähtyi: vähiten kortteja (3) oli pelaajalla Minä, Liisa", "The game stalled: Minä, Liisa had the fewest cards (3)"),
            ("eng.marjapussi.result.seat.1", ["a": 2, "points": 90], "Pekka voitti pisteillä 90", "Pekka won with 90 points"),
            ("eng.marjapussi.result.seat.3", ["a": 1, "b": 2, "c": 3, "points": 90], "Minä, Pekka ja Liisa voittivat pisteillä 90", "Minä, Pekka and Liisa won with 90 points"),
            ("eng.marjapussi.result.pair.1", ["a": "1+3", "points": 120], "Minä + Liisa voitti pisteillä 120", "Minä + Liisa won with 120 points"),
            ("eng.marjapussi.result.pair.2", ["a": "1+3", "b": "2+4", "points": 120], "Minä + Liisa ja Pekka + Botti 1 voittivat pisteillä 120", "Minä + Liisa and Pekka + Botti 1 won with 120 points"),
            ("eng.ristikontra.result.lost", ["w": 1, "w1": 1, "w2": 3, "l": 2, "l1": 2, "l2": 4, "wp": 10, "lp": 5, "kusi": 0],
             "Minä ja Liisa voittivat 10–5. Pekka ja Botti 1 hävisivät.", "Minä and Liisa won 10–5. Pekka and Botti 1 lost."),
            ("eng.ristikontra.result.kusilappi", ["w": 2, "w1": 2, "w2": 4, "l": 1, "l1": 1, "l2": 3, "wp": 10, "lp": 0, "kusi": 2],
             "Pekka ja Botti 1 voittivat 10–0. Minä ja Liisa: kusilappi (2 kusta).", "Pekka and Botti 1 won 10–0. Minä and Liisa: kusilappi (2 kus)."),
        ]
        for (key, params, fiText, enText) in cases {
            #expect(named(m(key, params), .finnish) == fiText, "fi \(key)")
            #expect(named(m(key, params), .english) == enText, "en \(key)")
        }
    }

    @Test func namedFallsBackToPlainMessage() {
        // Ei nimettyä muotoa: tavallinen renderöinti (tai varateksti, jos avainta ei tunneta)
        #expect(named(m("eng.ristikontra.result.draw", ["p0": 1, "p1": 1]), .finnish) == "Tasapeli 1–1.")
        #expect(named(m("eng.ramina.result.capped", ["deals": 9, "best": 80]), .english) == en(m("eng.ramina.result.capped", ["deals": 9, "best": 80])))
        #expect(named(m("eng.tuntematon"), .finnish) == "FALLBACK")
        // Puuttuva paikkaparametri: ei nimiä
        #expect(m("eng.ramina.result.win", ["score": 100]).named(Self.nm) == nil)
        #expect(EngineText.text(nil, fallback: "Varateksti", name: Self.nm, loc: .finnish) == "Varateksti")
    }
}

@Suite("Siirtopainikkeen lyhyt teksti")
struct ButtonLabelTests {
    private func mv(_ key: String, _ params: [String: JSONValue]) -> LabeledMove {
        LabeledMove(move: .object([:]), label: "FULL", labelMsg: Msg(key: key, params: params))
    }

    @Test func fourOfAKindIsCompact() {
        let move = mv("eng.paskahousu.move.play", ["playCards": "KC,KD,KH,KS"])
        #expect(EngineText.buttonLabel(move, loc: .finnish) == "Lyö 4 × kuningas")
        #expect(EngineText.buttonLabel(move, loc: .english) == "Play 4 × king")
        // Täysi teksti säilyy saavutettavuusotsikolle.
        #expect(EngineText.label(move, loc: .finnish) == "Lyö risti-kuningas, ruutu-kuningas, hertta-kuningas, pata-kuningas")
    }

    @Test func mixedRanksCountOnly() {
        let move = mv("eng.paskahousu.move.play", ["playCards": "3C,4D,5H"])
        #expect(EngineText.buttonLabel(move, loc: .finnish) == "Lyö 3 korttia")
        #expect(EngineText.buttonLabel(move, loc: .english) == "Play 3 cards")
    }

    @Test func claimSuffixKept() {
        let move = mv("eng.paskahousu.move.playClaim", ["playCards": "3C,3D,3H", "claimRank": "K"])
        #expect(EngineText.buttonLabel(move, loc: .finnish) == "Lyö 3 × 3 kuvapuoli alas, ilmoita kuningas")
    }

    @Test func shortListsAndNoMsgUnchanged() {
        let two = mv("eng.paskahousu.move.play", ["playCards": "KC,KD"])
        #expect(EngineText.buttonLabel(two, loc: .finnish) == EngineText.label(two, loc: .finnish))
        let none = LabeledMove(move: .object([:]), label: "Lyö risti-kuningas, a, b, c")
        #expect(EngineText.buttonLabel(none, loc: .finnish) == "Lyö risti-kuningas, a, b, c")
        let table = mv("eng.paskahousu.move.playTableMany", ["tableCards": "7H,7S,7D"])
        #expect(EngineText.buttonLabel(table, loc: .finnish) == "Lyö pöytäkortit 3 × 7")
    }
}
