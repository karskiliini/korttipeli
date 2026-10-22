import Foundation

// Protokollan tietotyypit (shared/protocol/src/index.ts, engine/src/core/types.ts).
// Dekoodaus on suvaitsevaa: tuntemattomat kentät ohitetaan ja valinnaiset kentät saavat oletuksen.

public typealias VariantConfig = [String: JSONValue]

public enum TableStatus: String, Codable, Sendable, Hashable {
    case waiting, playing, finished
}

public enum TableVisibility: String, Codable, Sendable, Hashable {
    case `public`, `private`
}

public struct UserSummary: Codable, Hashable, Sendable, Identifiable {
    public var id: String
    public var displayName: String
    public var avatarId: String
    public init(id: String, displayName: String, avatarId: String) {
        self.id = id; self.displayName = displayName; self.avatarId = avatarId
    }
}

public struct SeatInfo: Codable, Hashable, Sendable, Identifiable {
    public var index: Int
    public var user: UserSummary?
    public var isBot: Bool
    public var connected: Bool
    public var autopilot: Bool
    /// Palvelimen valitsema bottipaikan hahmo (valinnainen; puuttuu ihmis-/vapailta paikoilta ja vanhalta palvelimelta).
    public var botAvatarId: String?
    public var id: Int { index }

    public init(index: Int, user: UserSummary? = nil, isBot: Bool = false, connected: Bool = false, autopilot: Bool = false,
                botAvatarId: String? = nil) {
        self.index = index; self.user = user; self.isBot = isBot; self.connected = connected; self.autopilot = autopilot
        self.botAvatarId = botAvatarId
    }

    enum CodingKeys: String, CodingKey { case index, user, isBot, connected, autopilot, botAvatarId }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        index = try c.decode(Int.self, forKey: .index)
        user = try c.decodeIfPresent(UserSummary.self, forKey: .user)
        isBot = try c.decodeIfPresent(Bool.self, forKey: .isBot) ?? false
        connected = try c.decodeIfPresent(Bool.self, forKey: .connected) ?? false
        autopilot = try c.decodeIfPresent(Bool.self, forKey: .autopilot) ?? false
        botAvatarId = try c.decodeIfPresent(String.self, forKey: .botAvatarId)
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(index, forKey: .index)
        try c.encode(user, forKey: .user)
        try c.encode(isBot, forKey: .isBot)
        try c.encode(connected, forKey: .connected)
        if autopilot { try c.encode(autopilot, forKey: .autopilot) }
        try c.encodeIfPresent(botAvatarId, forKey: .botAvatarId)
    }

    public var isEmpty: Bool { user == nil && !isBot }
}

public struct TableSummary: Codable, Hashable, Sendable, Identifiable {
    public var id: String
    public var gameType: String
    public var gameName: String
    public var variantConfig: VariantConfig
    public var configSummary: [String]
    public var seats: [SeatInfo]
    public var visibility: TableVisibility
    public var status: TableStatus
    public var spectatorCount: Int
    public var turnTimeoutSec: Int
    public var spectatorDelayMoves: Int
    public var number: Int?
    public var createdBy: String
    public var createdAt: String
    /// Saako lyöntipakan tutkia viuhkana (pöytäasetus). nil = vanha palvelin: käytä pelin oletusta (`GameInfo.pileInspectDefault`) tai false.
    public var pileInspect: Bool?

    public init(id: String, gameType: String, gameName: String, variantConfig: VariantConfig = [:],
                configSummary: [String] = [], seats: [SeatInfo], visibility: TableVisibility = .public,
                status: TableStatus = .waiting, spectatorCount: Int = 0, turnTimeoutSec: Int = 0,
                spectatorDelayMoves: Int = 0, number: Int? = nil, createdBy: String = "", createdAt: String = "",
                pileInspect: Bool? = nil) {
        self.pileInspect = pileInspect
        self.id = id; self.gameType = gameType; self.gameName = gameName; self.variantConfig = variantConfig
        self.configSummary = configSummary; self.seats = seats; self.visibility = visibility; self.status = status
        self.spectatorCount = spectatorCount; self.turnTimeoutSec = turnTimeoutSec
        self.spectatorDelayMoves = spectatorDelayMoves; self.number = number
        self.createdBy = createdBy; self.createdAt = createdAt
    }

    enum CodingKeys: String, CodingKey {
        case id, gameType, gameName, variantConfig, configSummary, seats, visibility, status
        case spectatorCount, turnTimeoutSec, spectatorDelayMoves, number, createdBy, createdAt, pileInspect
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        gameType = try c.decode(String.self, forKey: .gameType)
        gameName = try c.decodeIfPresent(String.self, forKey: .gameName) ?? gameType
        variantConfig = try c.decodeIfPresent(VariantConfig.self, forKey: .variantConfig) ?? [:]
        configSummary = try c.decodeIfPresent([String].self, forKey: .configSummary) ?? []
        seats = try c.decodeIfPresent([SeatInfo].self, forKey: .seats) ?? []
        visibility = (try? c.decodeIfPresent(TableVisibility.self, forKey: .visibility)) ?? .public
        status = (try? c.decodeIfPresent(TableStatus.self, forKey: .status)) ?? .waiting
        spectatorCount = try c.decodeIfPresent(Int.self, forKey: .spectatorCount) ?? 0
        turnTimeoutSec = try c.decodeIfPresent(Int.self, forKey: .turnTimeoutSec) ?? 0
        spectatorDelayMoves = try c.decodeIfPresent(Int.self, forKey: .spectatorDelayMoves) ?? 0
        number = try c.decodeIfPresent(Int.self, forKey: .number)
        createdBy = try c.decodeIfPresent(String.self, forKey: .createdBy) ?? ""
        createdAt = try c.decodeIfPresent(String.self, forKey: .createdAt) ?? ""
        pileInspect = try? c.decodeIfPresent(Bool.self, forKey: .pileInspect)
    }

    public var filledSeats: Int { seats.filter { !$0.isEmpty }.count }
    public var freeSeats: Int { seats.count - filledSeats }
    public var title: String { number.map { "\(gameName), pöytä \($0)" } ?? gameName }
}

// MARK: - Config-skeema

public struct ConfigProperty: Codable, Hashable, Sendable {
    public enum Kind: String, Codable, Sendable, Hashable {
        case boolean, integer, string
    }
    public var type: Kind
    public var title: String
    /// Englanninkieliset tekstit (valinnaisia: vanha palvelin ei lähetä; silloin käytetään suomea).
    public var titleEn: String?
    public var description: String?
    public var descriptionEn: String?
    public var `default`: JSONValue
    public var `enum`: [JSONValue]?
    public var enumTitles: [String]?
    public var enumTitlesEn: [String]?
    public var minimum: Int?
    public var maximum: Int?
    public var readOnly: Bool
    /// true = palvelin hyväksyy avaimen, mutta editori ja yhteenveto eivät näytä sitä.
    public var hidden: Bool

    public init(type: Kind, title: String, description: String? = nil, default: JSONValue,
                enum: [JSONValue]? = nil, enumTitles: [String]? = nil, minimum: Int? = nil,
                maximum: Int? = nil, readOnly: Bool = false, hidden: Bool = false,
                titleEn: String? = nil, descriptionEn: String? = nil, enumTitlesEn: [String]? = nil) {
        self.type = type; self.title = title; self.description = description; self.default = `default`
        self.titleEn = titleEn; self.descriptionEn = descriptionEn; self.enumTitlesEn = enumTitlesEn
        self.enum = `enum`; self.enumTitles = enumTitles; self.minimum = minimum; self.maximum = maximum
        self.readOnly = readOnly; self.hidden = hidden
    }

    enum CodingKeys: String, CodingKey {
        case type, title, titleEn, description, descriptionEn, `default`, `enum`, enumTitles, enumTitlesEn, minimum, maximum, readOnly, hidden
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        type = try c.decode(Kind.self, forKey: .type)
        title = try c.decodeIfPresent(String.self, forKey: .title) ?? ""
        titleEn = try c.decodeIfPresent(String.self, forKey: .titleEn)
        description = try c.decodeIfPresent(String.self, forKey: .description)
        descriptionEn = try c.decodeIfPresent(String.self, forKey: .descriptionEn)
        self.default = try c.decodeIfPresent(JSONValue.self, forKey: .default) ?? .null
        self.enum = try c.decodeIfPresent([JSONValue].self, forKey: .enum)
        enumTitles = try c.decodeIfPresent([String].self, forKey: .enumTitles)
        enumTitlesEn = try c.decodeIfPresent([String].self, forKey: .enumTitlesEn)
        minimum = try c.decodeIfPresent(Int.self, forKey: .minimum)
        maximum = try c.decodeIfPresent(Int.self, forKey: .maximum)
        readOnly = try c.decodeIfPresent(Bool.self, forKey: .readOnly) ?? false
        hidden = try c.decodeIfPresent(Bool.self, forKey: .hidden) ?? false
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(type, forKey: .type)
        try c.encode(title, forKey: .title)
        try c.encodeIfPresent(titleEn, forKey: .titleEn)
        try c.encodeIfPresent(description, forKey: .description)
        try c.encodeIfPresent(descriptionEn, forKey: .descriptionEn)
        try c.encode(self.default, forKey: .default)
        try c.encodeIfPresent(self.enum, forKey: .enum)
        try c.encodeIfPresent(enumTitles, forKey: .enumTitles)
        try c.encodeIfPresent(enumTitlesEn, forKey: .enumTitlesEn)
        try c.encodeIfPresent(minimum, forKey: .minimum)
        try c.encodeIfPresent(maximum, forKey: .maximum)
        if readOnly { try c.encode(true, forKey: .readOnly) }
        if hidden { try c.encode(true, forKey: .hidden) }
    }
}

public struct ConfigField: Hashable, Sendable, Identifiable {
    public var key: String
    public var property: ConfigProperty
    public var id: String { key }
}

public struct ConfigSchema: Codable, Hashable, Sendable {
    public var properties: [String: ConfigProperty]
    /// Kenttien järjestys palvelimen JSONissa (Codable ei säilytä sanakirjan järjestystä; ks.
    /// `ProtocolCoding`, joka täyttää tämän raakadatasta). Oletus: aakkosjärjestys.
    public var order: [String]

    public init(properties: [String: ConfigProperty], order: [String]? = nil) {
        self.properties = properties
        self.order = order ?? properties.keys.sorted()
    }

    enum CodingKeys: String, CodingKey { case type, properties }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        properties = try c.decodeIfPresent([String: ConfigProperty].self, forKey: .properties) ?? [:]
        order = properties.keys.sorted()
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode("object", forKey: .type)
        try c.encode(properties, forKey: .properties)
    }

    /// Näytettävät kentät esitysjärjestyksessä (piilotetut, `hidden`, ohitetaan; käytetään editorissa ja yhteenvedossa).
    public var orderedProperties: [ConfigField] {
        var keys = order.filter { properties[$0] != nil }
        for k in properties.keys.sorted() where !keys.contains(k) { keys.append(k) }
        return keys.compactMap { key in
            guard let prop = properties[key], !prop.hidden else { return nil }
            return ConfigField(key: key, property: prop)
        }
    }
}

public struct ConfigPreset: Codable, Hashable, Sendable, Identifiable {
    public var id: String
    public var name: String
    /// Englanninkielinen näyttönimi (nil = vanha palvelin).
    public var nameEn: String?
    public var config: VariantConfig
    /// Oletuspaikkamäärä tällä esiasetuksella (nil = pelin oletus).
    public var players: Int?
    public init(id: String, name: String, config: VariantConfig = [:], players: Int? = nil, nameEn: String? = nil) {
        self.id = id; self.name = name; self.config = config; self.players = players; self.nameEn = nameEn
    }
}

public struct GameInfo: Codable, Hashable, Sendable, Identifiable {
    public var id: String
    public var name: String
    /// Englanninkielinen näyttönimi (nil = vanha palvelin).
    public var nameEn: String?
    public var minPlayers: Int
    public var maxPlayers: Int
    /// Uuden pöydän oletuspaikkamäärä (nil = vanha käytäntö: min(4, maxPlayers)).
    public var defaultPlayers: Int?
    public var configSchema: ConfigSchema
    public var presets: [ConfigPreset]
    /// Pelin oletus pöytäasetukselle `pileInspect` (nil = vanha palvelin: false).
    public var pileInspectDefault: Bool?

    public init(id: String, name: String, minPlayers: Int, maxPlayers: Int, defaultPlayers: Int? = nil,
                configSchema: ConfigSchema, presets: [ConfigPreset] = [], nameEn: String? = nil,
                pileInspectDefault: Bool? = nil) {
        self.nameEn = nameEn
        self.pileInspectDefault = pileInspectDefault
        self.id = id; self.name = name; self.minPlayers = minPlayers; self.maxPlayers = maxPlayers
        self.defaultPlayers = defaultPlayers
        self.configSchema = configSchema; self.presets = presets
    }

    enum CodingKeys: String, CodingKey { case id, name, nameEn, minPlayers, maxPlayers, defaultPlayers, configSchema, presets, pileInspectDefault }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        name = try c.decodeIfPresent(String.self, forKey: .name) ?? id
        nameEn = try c.decodeIfPresent(String.self, forKey: .nameEn)
        minPlayers = try c.decodeIfPresent(Int.self, forKey: .minPlayers) ?? 2
        maxPlayers = try c.decodeIfPresent(Int.self, forKey: .maxPlayers) ?? minPlayers
        defaultPlayers = try c.decodeIfPresent(Int.self, forKey: .defaultPlayers)
        configSchema = try c.decodeIfPresent(ConfigSchema.self, forKey: .configSchema) ?? ConfigSchema(properties: [:])
        presets = try c.decodeIfPresent([ConfigPreset].self, forKey: .presets) ?? []
        pileInspectDefault = try? c.decodeIfPresent(Bool.self, forKey: .pileInspectDefault)
    }
}

/// Lyöntipakan tutkiminen viuhkana: pöydän asetus, puuttuessa pelin oletus, muuten pois (SPEC §10).
public enum PileInspect {
    public static func enabled(table: TableSummary?, game: GameInfo?) -> Bool {
        table?.pileInspect ?? game?.pileInspectDefault ?? false
    }
}

// MARK: - Pelinäkymä

public struct TurnInfo: Codable, Hashable, Sendable {
    /// Paikat, jotka voivat tehdä siirron nyt (valepaskassa myös vuoron ulkopuoliset epäilijät).
    public var activeSeats: [Int]
    /// Paikat, joiden vuoroa peli odottaa (korostus, vuoroaika). nil = vanha palvelin: kaikki activeSeats.
    public var turnSeats: [Int]?
    /// ISO-aikaleima tai nil.
    public var deadline: String?
    /// ISO-aikaleima, jolloin palvelin tekee pelaajan puolesta pakkosiirron (vain pakkosiirron tekijälle; nil = ei ajastinta).
    public var autoMoveAt: String?
    public init(activeSeats: [Int] = [], turnSeats: [Int]? = nil, deadline: String? = nil, autoMoveAt: String? = nil) {
        self.activeSeats = activeSeats; self.turnSeats = turnSeats; self.deadline = deadline; self.autoMoveAt = autoMoveAt
    }
    /// Vuoropaikat: turnSeats tai (puuttuessa) activeSeats.
    public var effectiveTurnSeats: [Int] { turnSeats ?? activeSeats }
    enum CodingKeys: String, CodingKey { case activeSeats, turnSeats, deadline, autoMoveAt }
    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        activeSeats = try c.decodeIfPresent([Int].self, forKey: .activeSeats) ?? []
        turnSeats = try c.decodeIfPresent([Int].self, forKey: .turnSeats)
        deadline = try c.decodeIfPresent(String.self, forKey: .deadline)
        autoMoveAt = try? c.decodeIfPresent(String.self, forKey: .autoMoveAt)
    }
    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(activeSeats, forKey: .activeSeats)
        try c.encodeIfPresent(turnSeats, forKey: .turnSeats)
        try c.encode(deadline, forKey: .deadline)
        try c.encodeIfPresent(autoMoveAt, forKey: .autoMoveAt)
    }
}

public struct GameResult: Codable, Hashable, Sendable {
    public var winners: [Int]
    public var losers: [Int]
    public var scores: [Double]?
    public var summary: String
    /// Yhteenveto rakenteisena viestinä (asiakas kääntää; nil = vanha palvelin).
    public var summaryMsg: Msg?
    public var details: JSONValue?
    public init(winners: [Int] = [], losers: [Int] = [], scores: [Double]? = nil, summary: String = "", details: JSONValue? = nil,
                summaryMsg: Msg? = nil) {
        self.winners = winners; self.losers = losers; self.scores = scores; self.summary = summary; self.details = details
        self.summaryMsg = summaryMsg
    }
    enum CodingKeys: String, CodingKey { case winners, losers, scores, summary, summaryMsg, details }
    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        winners = try c.decodeIfPresent([Int].self, forKey: .winners) ?? []
        losers = try c.decodeIfPresent([Int].self, forKey: .losers) ?? []
        scores = try c.decodeIfPresent([Double].self, forKey: .scores)
        summary = try c.decodeIfPresent(String.self, forKey: .summary) ?? ""
        summaryMsg = try? c.decodeIfPresent(Msg.self, forKey: .summaryMsg)
        details = try c.decodeIfPresent(JSONValue.self, forKey: .details)
    }
}

public struct PlayerView: Codable, Hashable, Sendable {
    public var handCount: Int
    public var hand: [String]?
    public var score: Double?
    public var info: [String: JSONValue]?
    /// info-avainten rakenteiset nimet (avain = info-avain) ja merkkijonoarvojen vastineet; nil = vanha palvelin.
    public var infoMsg: [String: Msg]?
    public var infoValueMsg: [String: Msg]?
    public init(handCount: Int, hand: [String]? = nil, score: Double? = nil, info: [String: JSONValue]? = nil,
                infoMsg: [String: Msg]? = nil, infoValueMsg: [String: Msg]? = nil) {
        self.handCount = handCount; self.hand = hand; self.score = score; self.info = info
        self.infoMsg = infoMsg; self.infoValueMsg = infoValueMsg
    }
    enum CodingKeys: String, CodingKey { case handCount, hand, score, info, infoMsg, infoValueMsg }
    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        handCount = try c.decodeIfPresent(Int.self, forKey: .handCount) ?? 0
        hand = try c.decodeIfPresent([String].self, forKey: .hand)
        score = try c.decodeIfPresent(Double.self, forKey: .score)
        info = try c.decodeIfPresent([String: JSONValue].self, forKey: .info)
        infoMsg = try? c.decodeIfPresent([String: Msg].self, forKey: .infoMsg)
        infoValueMsg = try? c.decodeIfPresent([String: Msg].self, forKey: .infoValueMsg)
    }

    public var handCards: [Card] { (hand ?? []).compactMap(Card.init) }
}

public struct PileView: Codable, Hashable, Sendable, Identifiable {
    public var id: String
    public var label: String
    /// Nimi rakenteisena viestinä (asiakas kääntää; nil = vanha palvelin).
    public var labelMsg: Msg?
    public var cards: [String]
    public var count: Int
    public init(id: String, label: String, cards: [String] = [], count: Int = 0, labelMsg: Msg? = nil) {
        self.id = id; self.label = label; self.cards = cards; self.count = count; self.labelMsg = labelMsg
    }
    enum CodingKeys: String, CodingKey { case id, label, labelMsg, cards, count }
    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        label = try c.decodeIfPresent(String.self, forKey: .label) ?? id
        labelMsg = try? c.decodeIfPresent(Msg.self, forKey: .labelMsg)
        cards = try c.decodeIfPresent([String].self, forKey: .cards) ?? []
        count = try c.decodeIfPresent(Int.self, forKey: .count) ?? cards.count
    }

    public var visibleCards: [Card] { cards.compactMap(Card.init) }
}

/// `viewer`: paikan numero tai "spectator".
public enum Viewer: Codable, Hashable, Sendable {
    case seat(Int)
    case spectator

    public init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if let i = try? c.decode(Int.self) { self = .seat(i) } else { self = .spectator }
    }
    public func encode(to encoder: Encoder) throws {
        var c = encoder.singleValueContainer()
        switch self {
        case .seat(let i): try c.encode(i)
        case .spectator: try c.encode("spectator")
        }
    }
}

public struct BaseView: Codable, Hashable, Sendable {
    public var game: String
    public var viewer: Viewer
    public var numPlayers: Int
    public var phase: String
    public var result: GameResult?
    public var activePlayers: [Int]
    public var players: [PlayerView]
    public var piles: [PileView]
    public var status: String?
    /// Tilarivi rakenteisena viestinä (asiakas kääntää; nil = vanha palvelin).
    public var statusMsg: Msg?
    /// Risti-seiska: ässän pää ("low" | "high"; nil = ei valittu / muu peli) ja maittaiset sivupinot (`rows`, raakana).
    public var aceEnd: String?
    public var rows: JSONValue?
    /// Risti-seiska: ässän arvo (1 | 14; nil = ei valittu), valinta kesken pelin ja antopelissä kortin odottaja.
    public var aceValue: Int?
    public var aceChoicePending: Bool?
    public var pendingFor: Int?
    /// Kasino/laisto: pisteet yksiköittäin aiemmista jaoista (jaon alun pisteet).
    public var unitScores: [Int]?

    public init(game: String, viewer: Viewer = .spectator, numPlayers: Int, phase: String = "playing",
                result: GameResult? = nil, activePlayers: [Int] = [], players: [PlayerView] = [],
                piles: [PileView] = [], status: String? = nil, statusMsg: Msg? = nil,
                aceEnd: String? = nil, rows: JSONValue? = nil, aceValue: Int? = nil,
                aceChoicePending: Bool? = nil, pendingFor: Int? = nil, unitScores: [Int]? = nil) {
        self.unitScores = unitScores
        self.aceEnd = aceEnd; self.rows = rows
        self.aceValue = aceValue; self.aceChoicePending = aceChoicePending; self.pendingFor = pendingFor
        self.statusMsg = statusMsg
        self.game = game; self.viewer = viewer; self.numPlayers = numPlayers; self.phase = phase
        self.result = result; self.activePlayers = activePlayers; self.players = players
        self.piles = piles; self.status = status
    }

    enum CodingKeys: String, CodingKey {
        case game, viewer, numPlayers, phase, result, activePlayers, players, piles, status, statusMsg, aceEnd, rows, aceValue, aceChoicePending, pendingFor, unitScores
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        game = try c.decodeIfPresent(String.self, forKey: .game) ?? ""
        viewer = try c.decodeIfPresent(Viewer.self, forKey: .viewer) ?? .spectator
        players = try c.decodeIfPresent([PlayerView].self, forKey: .players) ?? []
        numPlayers = try c.decodeIfPresent(Int.self, forKey: .numPlayers) ?? players.count
        phase = try c.decodeIfPresent(String.self, forKey: .phase) ?? "playing"
        result = try c.decodeIfPresent(GameResult.self, forKey: .result)
        activePlayers = try c.decodeIfPresent([Int].self, forKey: .activePlayers) ?? []
        piles = try c.decodeIfPresent([PileView].self, forKey: .piles) ?? []
        status = try c.decodeIfPresent(String.self, forKey: .status)
        statusMsg = try? c.decodeIfPresent(Msg.self, forKey: .statusMsg)
        aceEnd = try? c.decodeIfPresent(String.self, forKey: .aceEnd)
        rows = try? c.decodeIfPresent(JSONValue.self, forKey: .rows)
        aceValue = try? c.decodeIfPresent(Int.self, forKey: .aceValue)
        aceChoicePending = try? c.decodeIfPresent(Bool.self, forKey: .aceChoicePending)
        pendingFor = try? c.decodeIfPresent(Int.self, forKey: .pendingFor)
        unitScores = try? c.decodeIfPresent([Int].self, forKey: .unitScores)
    }
}

public struct LabeledMove: Codable, Hashable, Sendable {
    public var move: JSONValue
    public var label: String
    /// Painikkeen teksti rakenteisena viestinä (asiakas kääntää; nil = vanha palvelin).
    public var labelMsg: Msg?
    /// Julkinen, vain esitykseen tarkoitettu metadata; ei lähetetä osana `move`-objektia.
    public var details: [String: JSONValue]?
    public init(move: JSONValue, label: String, labelMsg: Msg? = nil, details: [String: JSONValue]? = nil) {
        self.move = move; self.label = label; self.labelMsg = labelMsg; self.details = details
    }

    enum CodingKeys: String, CodingKey { case move, label, labelMsg, details }
    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        move = try c.decode(JSONValue.self, forKey: .move)
        label = try c.decodeIfPresent(String.self, forKey: .label) ?? ""
        labelMsg = try? c.decodeIfPresent(Msg.self, forKey: .labelMsg)
        details = try? c.decodeIfPresent([String: JSONValue].self, forKey: .details)
    }
}

/// Palvelimen `game.view`-viestin `view`: tyypitetty perusnäkymä + lailliset siirrot + koko raaka JSON
/// (pelikohtaisia kenttiä varten).
public struct ClientView: Codable, Hashable, Sendable {
    public var base: BaseView
    public var legalMoves: [LabeledMove]
    public var raw: JSONValue

    public init(base: BaseView, legalMoves: [LabeledMove] = [], raw: JSONValue = .null) {
        self.base = base; self.legalMoves = legalMoves; self.raw = raw
    }

    public init(from decoder: Decoder) throws {
        base = try BaseView(from: decoder)
        raw = try JSONValue(from: decoder)
        struct K: CodingKey {
            var stringValue: String; var intValue: Int? { nil }
            init?(stringValue: String) { self.stringValue = stringValue }
            init?(intValue: Int) { nil }
        }
        let c = try decoder.container(keyedBy: K.self)
        legalMoves = try c.decodeIfPresent([LabeledMove].self, forKey: K(stringValue: "legalMoves")!) ?? []
    }

    public func encode(to encoder: Encoder) throws {
        // Raaka JSON sisältää jo kaiken (myös legalMoves).
        try raw.encode(to: encoder)
    }
}

public enum TableNoticeKind: String, Codable, Sendable, Hashable {
    case turnReminder = "turn_reminder"
    case turnTimeout = "turn_timeout"
    case autopilotOn = "autopilot_on"
    case autopilotOff = "autopilot_off"
    case replacedByBot = "replaced_by_bot"
    case unknown

    public init(from decoder: Decoder) throws {
        let raw = try decoder.singleValueContainer().decode(String.self)
        self = TableNoticeKind(rawValue: raw) ?? .unknown
    }
}

public enum ErrorCode: String, Codable, Sendable, Hashable {
    case badRequest = "bad_request", unauthorized, notFound = "not_found", tableFull = "table_full"
    case notSeated = "not_seated", illegalMove = "illegal_move", staleMove = "stale_move"
    case configError = "config_error", rateLimited = "rate_limited", forbidden, conflict, `internal`
    case unknown

    public init(from decoder: Decoder) throws {
        let raw = try decoder.singleValueContainer().decode(String.self)
        self = ErrorCode(rawValue: raw) ?? .unknown
    }
}

public struct AuthResponse: Codable, Hashable, Sendable {
    public var token: String
    public var user: UserSummary
    public init(token: String, user: UserSummary) { self.token = token; self.user = user }
}

/// Ilmiannon syy (POST /reports `reason`).
public enum ReportReason: String, Codable, CaseIterable, Sendable {
    case offensive, harassment, spam, other
}

/// POST /reports -pyynnön runko.
public struct ReportRequest: Codable, Hashable, Sendable {
    public var reportedUserId: String
    public var tableId: String
    public var text: String
    public var reason: ReportReason
    public init(reportedUserId: String, tableId: String, text: String, reason: ReportReason) {
        self.reportedUserId = reportedUserId; self.tableId = tableId; self.text = text; self.reason = reason
    }
}

/// GET /blocks -vastaus.
public struct BlocksResponse: Codable, Hashable, Sendable {
    public var blocked: [UserSummary]
    public init(blocked: [UserSummary]) { self.blocked = blocked }
}

/// POST /blocks -pyynnön runko.
public struct BlockRequest: Codable, Hashable, Sendable {
    public var userId: String
    public init(userId: String) { self.userId = userId }
}
