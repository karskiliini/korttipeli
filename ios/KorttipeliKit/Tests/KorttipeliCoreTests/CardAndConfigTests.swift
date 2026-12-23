import Foundation
import Testing
@testable import KorttipeliCore

@Suite("Kortit")
struct CardTests {
    @Test func parsing() throws {
        let c = try #require(Card("7H"))
        #expect(c.rank == 7 && c.suit == .hearts)
        #expect(c.code == "7H")
        #expect(c.symbolLabel == "♥7")
        #expect(c.finnishName == "hertta-7")
        let ace = try #require(Card("AC"))
        #expect(ace.rank == 1 && ace.rankName == "ässä" && ace.symbolLabel == "♣A")
        let ten = try #require(Card("TS"))
        #expect(ten.rank == 10 && ten.rankLabel == "10" && ten.symbolLabel == "♠10")
        #expect(Card("KD")?.finnishName == "ruutu-kuningas")
        #expect(Card("JD")?.rankName == "jätkä")
        #expect(Card("QC")?.rankName == "rouva")
    }

    @Test func invalid() {
        for bad in ["", "7", "7X", "1H", "10H", "7HH", "hh"] { #expect(Card(bad) == nil, "\(bad)") }
    }

    @Test func allCardsRoundTrip() {
        for suit in Suit.allCases {
            for rank in 1...13 {
                let c = Card(rank: rank, suit: suit)
                #expect(Card(c.code) == c)
            }
        }
        #expect(Suit.allCases.map(\.symbol) == ["♣", "♦", "♥", "♠"])
        #expect(Suit.hearts.isRed && !Suit.spades.isRed)
    }
}

@Suite("Config")
struct ConfigTests {
    private func paskahousu() throws -> GameInfo {
        guard case .welcome(let w) = try ProtocolCoding.decodeServer(Fixture.data("welcome")) else { throw CocoaError(.coderInvalidValue) }
        return try #require(w.games.first { $0.id == "paskahousu" })
    }

    @Test func defaultsMatchServer() throws {
        let game = try paskahousu()
        guard case .lobbyTable(let t) = try ProtocolCoding.decodeServer(Fixture.data("lobby_table")) else { Issue.record(); return }
        #expect(game.configSchema.defaultConfig() == t.variantConfig)
    }

    @Test func summaryMatchesServerSummary() throws {
        let game = try paskahousu()
        guard case .lobbyTable(let t) = try ProtocolCoding.decodeServer(Fixture.data("lobby_table")) else { Issue.record(); return }
        #expect(game.configSchema.summarize(t.variantConfig) == t.configSummary)
    }

    @Test func summaryFormatting() {
        let schema = ConfigSchema(properties: [
            "a": ConfigProperty(type: .boolean, title: "Kova kakkonen", default: true),
            "b": ConfigProperty(type: .integer, title: "Käsi", default: 5, enum: [5, 6], enumTitles: ["5 korttia", "6 korttia"]),
            "c": ConfigProperty(type: .integer, title: "Raja", default: 7, minimum: 3, maximum: 15),
            "d": ConfigProperty(type: .string, title: "Lopetus", default: "x", enum: ["x", "y"]),
        ], order: ["a", "b", "c", "d"])
        #expect(schema.summarize(["a": false, "b": 6, "c": 9, "d": "y"]) ==
                ["Kova kakkonen: ei", "Käsi: 6 korttia", "Raja: 9", "Lopetus: y"])
        // puuttuvat arvot → oletukset
        #expect(schema.summarize([:]) == ["Kova kakkonen: kyllä", "Käsi: 5 korttia", "Raja: 7", "Lopetus: x"])
    }

    @Test func hiddenKeyIsNotShownButAccepted() throws {
        let schema = ConfigSchema(properties: [
            "a": ConfigProperty(type: .boolean, title: "Kova kakkonen", default: true),
            "h": ConfigProperty(type: .boolean, title: "Piilotettu", default: false, hidden: true),
        ], order: ["a", "h"])
        #expect(schema.summarize([:]) == ["Kova kakkonen: kyllä"])
        #expect(schema.summarize(["h": true]) == ["Kova kakkonen: kyllä"])
        #expect(schema.orderedProperties.map(\.key) == ["a"])
        // palvelin hyväksyy avaimen: resolved säilyttää sen
        #expect(schema.resolved(["h": true])["h"] == .bool(true))
        // dekoodaus: hidden luetaan skeemasta, oletus false
        let json = Data(#"{"type":"boolean","title":"X","default":false,"hidden":true}"#.utf8)
        #expect(try JSONDecoder().decode(ConfigProperty.self, from: json).hidden)
        let plain = Data(#"{"type":"boolean","title":"X","default":false}"#.utf8)
        #expect(try JSONDecoder().decode(ConfigProperty.self, from: plain).hidden == false)
    }

    @Test func resolveAndPresets() throws {
        let game = try paskahousu()
        let kuusi = try #require(game.presets.first { $0.id == "kuusi-korttia" })
        let cfg = game.config(applying: kuusi)
        #expect(cfg["handSize"] == .int(6) && cfg["aceIsHigh14"] == .bool(true))
        #expect(cfg["hardTwo"] == .bool(true))
        #expect(cfg.count == game.configSchema.properties.count)
        #expect(game.config(applying: nil) == game.configSchema.defaultConfig())
        // tuntemattomat avaimet pudotetaan
        #expect(game.configSchema.resolved(["game": "paskahousu", "x": 1]) == game.configSchema.defaultConfig())
        #expect(game.seatRange == 2...8)
    }

    @Test func avatars() {
        #expect(Avatar.all.map(\.name) == ["Napoleon", "Kleopatra", "Sibelius", "Einstein", "Da Vinci", "Mozart",
                "Marie Curie", "Minna Canth", "Aleksis Kivi", "Shakespeare", "Nikola Tesla", "Elisabet I", "Mannerheim"])
        #expect(Avatar.initials(of: "Da Vinci") == "DV")
        #expect(Avatar.initials(of: "testi") == "T")
        #expect(Avatar.initials(of: "") == "?")
        #expect(Avatar.find("da-vinci")?.name == "Da Vinci")
    }
}

@Suite("Oletuspaikkamäärä")
struct DefaultSeatsTests {
    @Test func defaults() {
        var g = GameInfo(id: "kasino", name: "Kasino", minPlayers: 2, maxPlayers: 4, defaultPlayers: 2,
                         configSchema: ConfigSchema(properties: [:]),
                         presets: [ConfigPreset(id: "partnership", name: "Pareittain", players: 4)])
        #expect(g.defaultSeats() == 2)
        #expect(g.defaultSeats(applying: g.presets[0]) == 4)
        g.defaultPlayers = nil
        #expect(g.defaultSeats() == 4)
    }
}

@Suite("Kasinon kääntöpakka")
struct TakenPileTests {
    /// Palvelin lähettää otetut kortit piilossa: cards tyhjä/puuttuu, count näkyy (pino kuvapuoli alas).
    @Test func hiddenTakenPileDecodes() throws {
        let json = #"{"id":"taken-0","label":"Kääntöpakka (paikka 1)","cards":[],"count":7}"#
        let p = try JSONDecoder().decode(PileView.self, from: Data(json.utf8))
        #expect(p.visibleCards.isEmpty && p.count == 7)
        let json2 = #"{"id":"taken-1","label":"Kääntöpakka (paikka 2)","count":3}"#
        let p2 = try JSONDecoder().decode(PileView.self, from: Data(json2.utf8))
        #expect(p2.visibleCards.isEmpty && p2.count == 3)
    }
}

@Suite("Paikkojen lukitus")
struct LockedSeatsTests {
    private func game(_ id: String) -> GameInfo {
        GameInfo(id: id, name: id, minPlayers: 2, maxPlayers: 4, configSchema: ConfigSchema(properties: [:]))
    }

    @Test func kasinoRemoveEightCardsLocksToTwo() {
        let g = game("kasino")
        #expect(g.lockedSeats(for: ["removeEightCards": .bool(true)]) == 2)
        #expect(g.lockedSeats(for: ["removeEightCards": .bool(false)]) == nil)
        #expect(g.lockedSeats(for: [:]) == nil)
        #expect(game("paskahousu").lockedSeats(for: ["removeEightCards": .bool(true)]) == nil)
    }
}

@Suite("Jokerit (Tractor)")
struct JokerCardTests {
    @Test func jokersParseAndRoundTrip() throws {
        let red = try #require(Card("XR")), black = try #require(Card("XB"))
        #expect(red.isJoker && black.isJoker && !Card("KH")!.isJoker)
        #expect(red.code == "XR" && black.code == "XB")
        #expect(red.rank == 15 && black.rank == 14 && red != black)
        #expect(red.isRed && !black.isRed)
        #expect(red.finnishName == "punainen jokeri" && black.finnishName == "musta jokeri")
        #expect(!red.rankLabel.isEmpty && !red.rankName.isEmpty && !red.symbolLabel.isEmpty)
        #expect(Card("XH") == nil && Card("AX") == nil && Card("XRR") == nil)
    }
}
