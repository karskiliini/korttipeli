import Foundation

public let protocolVersion = 1

private struct DynKey: CodingKey {
    var stringValue: String
    var intValue: Int? { nil }
    init(_ s: String) { stringValue = s }
    init?(stringValue: String) { self.stringValue = stringValue }
    init?(intValue: Int) { nil }
}

// MARK: - Asiakas → palvelin

public enum ClientMessage: Hashable, Sendable {
    case hello(reqId: String?, protocolVersion: Int)
    case lobbySubscribe(reqId: String?, gameType: String?)
    case lobbyUnsubscribe(reqId: String?)
    case tableCreate(reqId: String?, CreateTableRequest)
    case tableJoin(reqId: String?, tableId: String, seat: Int?)
    case tableLeave(reqId: String?, tableId: String)
    case tableSpectate(reqId: String?, tableId: String)
    case tableAddBot(reqId: String?, tableId: String, seat: Int?)
    case tableStart(reqId: String?, tableId: String)
    /// Uusi peli päättyneessä pöydässä (sama porukka ja säännöt, jakaja vaihtuu).
    case tableRematch(reqId: String?, tableId: String)
    case gameMove(reqId: String?, tableId: String, move: JSONValue, seq: Int)
    case gameResync(reqId: String?, tableId: String)
    case chatSend(reqId: String?, tableId: String, text: String)
    /// Hiljentää katsojan vain omassa näkymässä (palvelin ei jaa hänen chat-viestejään).
    case tableMute(reqId: String?, tableId: String, userId: String)
    case tableUnmute(reqId: String?, tableId: String, userId: String)
    /// Bannaa katsojan pöydästä pysyvästi (vain pöydässä istuva pelaaja).
    case tableBan(reqId: String?, tableId: String, userId: String)
    case ping(reqId: String?)
    /// VAIN KEHITYS (animaatiojono.md 3.11): näytetty käsi palvelinvertailuun. Tuotannossa palvelin hylkää.
    case devCheck(reqId: String?, tableId: String, seq: Int, hand: [String])

    public var type: String {
        switch self {
        case .hello: return "hello"
        case .lobbySubscribe: return "lobby.subscribe"
        case .lobbyUnsubscribe: return "lobby.unsubscribe"
        case .tableCreate: return "table.create"
        case .tableJoin: return "table.join"
        case .tableLeave: return "table.leave"
        case .tableSpectate: return "table.spectate"
        case .tableAddBot: return "table.addBot"
        case .tableStart: return "table.start"
        case .tableRematch: return "table.rematch"
        case .gameMove: return "game.move"
        case .gameResync: return "game.resync"
        case .chatSend: return "chat.send"
        case .tableMute: return "table.mute"
        case .tableUnmute: return "table.unmute"
        case .tableBan: return "table.ban"
        case .ping: return "ping"
        case .devCheck: return "dev.check"
        }
    }

    public var reqId: String? {
        switch self {
        case .hello(let r, _), .lobbySubscribe(let r, _), .lobbyUnsubscribe(let r), .tableCreate(let r, _),
             .tableJoin(let r, _, _), .tableLeave(let r, _), .tableSpectate(let r, _), .tableAddBot(let r, _, _),
             .tableStart(let r, _), .tableRematch(let r, _), .gameMove(let r, _, _, _), .gameResync(let r, _), .chatSend(let r, _, _), .tableMute(let r, _, _), .tableUnmute(let r, _, _),
             .tableBan(let r, _, _), .ping(let r), .devCheck(let r, _, _, _):
            return r
        }
    }

    /// Palauttaa saman viestin annetulla reqId:llä.
    public func withReqId(_ id: String) -> ClientMessage {
        switch self {
        case .hello(_, let v): return .hello(reqId: id, protocolVersion: v)
        case .lobbySubscribe(_, let g): return .lobbySubscribe(reqId: id, gameType: g)
        case .lobbyUnsubscribe: return .lobbyUnsubscribe(reqId: id)
        case .tableCreate(_, let r): return .tableCreate(reqId: id, r)
        case .tableJoin(_, let t, let s): return .tableJoin(reqId: id, tableId: t, seat: s)
        case .tableLeave(_, let t): return .tableLeave(reqId: id, tableId: t)
        case .tableSpectate(_, let t): return .tableSpectate(reqId: id, tableId: t)
        case .tableAddBot(_, let t, let s): return .tableAddBot(reqId: id, tableId: t, seat: s)
        case .tableStart(_, let t): return .tableStart(reqId: id, tableId: t)
        case .tableRematch(_, let t): return .tableRematch(reqId: id, tableId: t)
        case .gameMove(_, let t, let m, let q): return .gameMove(reqId: id, tableId: t, move: m, seq: q)
        case .gameResync(_, let t): return .gameResync(reqId: id, tableId: t)
        case .chatSend(_, let t, let x): return .chatSend(reqId: id, tableId: t, text: x)
        case .tableMute(_, let t, let u): return .tableMute(reqId: id, tableId: t, userId: u)
        case .tableUnmute(_, let t, let u): return .tableUnmute(reqId: id, tableId: t, userId: u)
        case .tableBan(_, let t, let u): return .tableBan(reqId: id, tableId: t, userId: u)
        case .ping: return .ping(reqId: id)
        case .devCheck(_, let t, let q, let h): return .devCheck(reqId: id, tableId: t, seq: q, hand: h)
        }
    }
}

public struct CreateTableRequest: Hashable, Sendable {
    public var gameType: String
    public var variantConfig: VariantConfig
    public var seats: Int
    public var visibility: TableVisibility
    public var turnTimeoutSec: Int
    public var fillWithBots: Bool
    public var spectatorDelayMoves: Int?
    /// VAIN KEHITYS: palvelimen `KP_DEV_SCENARIOS=1` -tilan skenaario (esim. "paskahousu-hidden"); nil = tavallinen peli.
    public var devScenario: String?
    /// Lyöntipakan tutkiminen viuhkana; nil = pelin oletus (palvelin päättää).
    public var pileInspect: Bool?

    public init(gameType: String, variantConfig: VariantConfig, seats: Int, visibility: TableVisibility = .public,
                turnTimeoutSec: Int = 0, fillWithBots: Bool = false, spectatorDelayMoves: Int? = nil, devScenario: String? = nil,
                pileInspect: Bool? = nil) {
        self.pileInspect = pileInspect
        self.gameType = gameType; self.variantConfig = variantConfig; self.seats = seats
        self.visibility = visibility; self.turnTimeoutSec = turnTimeoutSec; self.fillWithBots = fillWithBots
        self.spectatorDelayMoves = spectatorDelayMoves
        self.devScenario = devScenario
    }
}

extension ClientMessage: Codable {
    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: DynKey.self)
        func s(_ k: String) throws -> String { try c.decode(String.self, forKey: DynKey(k)) }
        func os(_ k: String) -> String? { try? c.decodeIfPresent(String.self, forKey: DynKey(k)) }
        func oi(_ k: String) -> Int? { try? c.decodeIfPresent(Int.self, forKey: DynKey(k)) }
        let r = os("reqId")
        switch try s("type") {
        case "hello": self = .hello(reqId: r, protocolVersion: oi("protocolVersion") ?? 1)
        case "lobby.subscribe": self = .lobbySubscribe(reqId: r, gameType: os("gameType"))
        case "lobby.unsubscribe": self = .lobbyUnsubscribe(reqId: r)
        case "table.create":
            self = .tableCreate(reqId: r, CreateTableRequest(
                gameType: try s("gameType"),
                variantConfig: try c.decode(VariantConfig.self, forKey: DynKey("variantConfig")),
                seats: try c.decode(Int.self, forKey: DynKey("seats")),
                visibility: try c.decode(TableVisibility.self, forKey: DynKey("visibility")),
                turnTimeoutSec: try c.decode(Int.self, forKey: DynKey("turnTimeoutSec")),
                fillWithBots: (try? c.decodeIfPresent(Bool.self, forKey: DynKey("fillWithBots"))) ?? false,
                spectatorDelayMoves: oi("spectatorDelayMoves"),
                devScenario: os("devScenario"),
                pileInspect: try? c.decodeIfPresent(Bool.self, forKey: DynKey("pileInspect"))))
        case "table.join": self = .tableJoin(reqId: r, tableId: try s("tableId"), seat: oi("seat"))
        case "table.leave": self = .tableLeave(reqId: r, tableId: try s("tableId"))
        case "table.spectate": self = .tableSpectate(reqId: r, tableId: try s("tableId"))
        case "table.addBot": self = .tableAddBot(reqId: r, tableId: try s("tableId"), seat: oi("seat"))
        case "table.start": self = .tableStart(reqId: r, tableId: try s("tableId"))
        case "table.rematch": self = .tableRematch(reqId: r, tableId: try s("tableId"))
        case "game.move":
            self = .gameMove(reqId: r, tableId: try s("tableId"),
                             move: try c.decode(JSONValue.self, forKey: DynKey("move")),
                             seq: try c.decode(Int.self, forKey: DynKey("seq")))
        case "game.resync": self = .gameResync(reqId: r, tableId: try s("tableId"))
        case "chat.send": self = .chatSend(reqId: r, tableId: try s("tableId"), text: try s("text"))
        case "table.mute": self = .tableMute(reqId: r, tableId: try s("tableId"), userId: try s("userId"))
        case "table.unmute": self = .tableUnmute(reqId: r, tableId: try s("tableId"), userId: try s("userId"))
        case "table.ban": self = .tableBan(reqId: r, tableId: try s("tableId"), userId: try s("userId"))
        case "ping": self = .ping(reqId: r)
        case "dev.check":
            self = .devCheck(reqId: r, tableId: try s("tableId"),
                             seq: try c.decode(Int.self, forKey: DynKey("seq")),
                             hand: try c.decode([String].self, forKey: DynKey("hand")))
        case let other:
            throw DecodingError.dataCorrupted(.init(codingPath: decoder.codingPath, debugDescription: "Tuntematon viesti \(other)"))
        }
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: DynKey.self)
        try c.encode(type, forKey: DynKey("type"))
        try c.encodeIfPresent(reqId, forKey: DynKey("reqId"))
        switch self {
        case .hello(_, let v): try c.encode(v, forKey: DynKey("protocolVersion"))
        case .lobbySubscribe(_, let g): try c.encodeIfPresent(g, forKey: DynKey("gameType"))
        case .lobbyUnsubscribe, .ping: break
        case .tableCreate(_, let q):
            try c.encode(q.gameType, forKey: DynKey("gameType"))
            try c.encode(q.variantConfig, forKey: DynKey("variantConfig"))
            try c.encode(q.seats, forKey: DynKey("seats"))
            try c.encode(q.visibility, forKey: DynKey("visibility"))
            try c.encode(q.turnTimeoutSec, forKey: DynKey("turnTimeoutSec"))
            if q.fillWithBots { try c.encode(true, forKey: DynKey("fillWithBots")) }
            try c.encodeIfPresent(q.spectatorDelayMoves, forKey: DynKey("spectatorDelayMoves"))
            try c.encodeIfPresent(q.devScenario, forKey: DynKey("devScenario"))
            try c.encodeIfPresent(q.pileInspect, forKey: DynKey("pileInspect"))
        case .tableJoin(_, let t, let seat), .tableAddBot(_, let t, let seat):
            try c.encode(t, forKey: DynKey("tableId"))
            try c.encodeIfPresent(seat, forKey: DynKey("seat"))
        case .tableLeave(_, let t), .tableSpectate(_, let t), .tableStart(_, let t), .tableRematch(_, let t), .gameResync(_, let t):
            try c.encode(t, forKey: DynKey("tableId"))
        case .gameMove(_, let t, let m, let q):
            try c.encode(t, forKey: DynKey("tableId"))
            try c.encode(m, forKey: DynKey("move"))
            try c.encode(q, forKey: DynKey("seq"))
        case .devCheck(_, let t, let q, let h):
            try c.encode(t, forKey: DynKey("tableId"))
            try c.encode(q, forKey: DynKey("seq"))
            try c.encode(h, forKey: DynKey("hand"))
        case .chatSend(_, let t, let x):
            try c.encode(t, forKey: DynKey("tableId"))
            try c.encode(x, forKey: DynKey("text"))
        case .tableMute(_, let t, let u), .tableUnmute(_, let t, let u), .tableBan(_, let t, let u):
            try c.encode(t, forKey: DynKey("tableId"))
            try c.encode(u, forKey: DynKey("userId"))
        }
    }
}

// MARK: - Palvelin → asiakas

public struct Welcome: Codable, Hashable, Sendable {
    public var protocolVersion: Int
    public var user: UserSummary
    public var games: [GameInfo]
    public init(protocolVersion: Int, user: UserSummary, games: [GameInfo]) {
        self.protocolVersion = protocolVersion; self.user = user; self.games = games
    }
}

/// Katsoja pöydän katsojalistassa; `muted` = vastaanottaja on hiljentänyt hänet.
public struct SpectatorInfo: Codable, Hashable, Sendable, Identifiable {
    public var user: UserSummary
    public var muted: Bool
    public var id: String { user.id }
    public init(user: UserSummary, muted: Bool) { self.user = user; self.muted = muted }
}

public struct TableState: Hashable, Sendable {
    public var table: TableSummary
    public var mySeat: Int?
    public var spectating: Bool
    /// (valinnainen palvelimelta) pöydän katsojat; puuttuessa tyhjä.
    public var spectators: [SpectatorInfo]
    public init(table: TableSummary, mySeat: Int?, spectating: Bool, spectators: [SpectatorInfo] = []) {
        self.table = table; self.mySeat = mySeat; self.spectating = spectating; self.spectators = spectators
    }
}

public struct GameViewMessage: Hashable, Sendable {
    public var tableId: String
    public var seq: Int
    public var view: ClientView
    public var turn: TurnInfo
    public init(tableId: String, seq: Int, view: ClientView, turn: TurnInfo) {
        self.tableId = tableId; self.seq = seq; self.view = view; self.turn = turn
    }
}

public struct ChatMessage: Hashable, Sendable {
    public var tableId: String
    public var from: UserSummary
    public var text: String
    public var at: String
    public init(tableId: String, from: UserSummary, text: String, at: String) {
        self.tableId = tableId; self.from = from; self.text = text; self.at = at
    }
}

public struct TableNotice: Hashable, Sendable {
    public var tableId: String
    public var kind: TableNoticeKind
    public var seat: Int
    public var message: String
    /// Rakenteinen viesti (`srv.*`), jonka asiakas kääntää omalla kielellään; `message` on suomenkielinen varateksti.
    public var msg: Msg?
    public init(tableId: String, kind: TableNoticeKind, seat: Int, message: String, msg: Msg? = nil) {
        self.tableId = tableId; self.kind = kind; self.seat = seat; self.message = message; self.msg = msg
    }
}

public enum ServerMessage: Hashable, Sendable {
    case welcome(Welcome)
    case ok(reqId: String, tableId: String?)
    /// `msg` = rakenteinen viesti (`srv.*`, valinnainen); `message` = suomenkielinen varateksti.
    case error(reqId: String?, code: ErrorCode, message: String, msg: Msg? = nil)
    case lobbySnapshot([TableSummary])
    case lobbyTable(TableSummary)
    case lobbyTableRemoved(tableId: String)
    case tableState(TableState)
    case gameView(GameViewMessage)
    case gameEvent(tableId: String, seq: Int, events: [JSONValue])
    case gameOver(tableId: String, result: GameResult)
    case chatMessage(ChatMessage)
    case tableNotice(TableNotice)
    /// Sinut on bannattu pöydästä: poistu lobbyyn ilmoituksella.
    case tableBanned(tableId: String, message: String, msg: Msg? = nil)
    case pong
    /// VAIN KEHITYS: vastaus `dev.check`iin. `match` = asiakkaan käsi vastaa palvelimen kättä (tai `stale`: seq oli vanhentunut);
    /// `server` = palvelimen käsi eron sattuessa.
    case devCheckResult(tableId: String, seq: Int, match: Bool, stale: Bool, server: [String]?)
    /// Tuntematon viestityyppi (uusi palvelinversio): ohitetaan.
    case unknown(type: String)

    public var reqId: String? {
        switch self {
        case .ok(let r, _): return r
        case .error(let r, _, _, _): return r
        default: return nil
        }
    }
}

extension ServerMessage: Codable {
    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: DynKey.self)
        func get<T: Decodable>(_ k: String, _ t: T.Type = T.self) throws -> T { try c.decode(T.self, forKey: DynKey(k)) }
        let type: String = try get("type")
        switch type {
        case "welcome":
            self = .welcome(try Welcome(from: decoder))
        case "ok":
            self = .ok(reqId: try get("reqId"), tableId: try? c.decodeIfPresent(String.self, forKey: DynKey("tableId")))
        case "error":
            self = .error(reqId: try? c.decodeIfPresent(String.self, forKey: DynKey("reqId")),
                          code: (try? c.decodeIfPresent(ErrorCode.self, forKey: DynKey("code"))) ?? .unknown,
                          message: (try? c.decodeIfPresent(String.self, forKey: DynKey("message"))) ?? "",
                          msg: try? c.decodeIfPresent(Msg.self, forKey: DynKey("msg")))
        case "lobby.snapshot": self = .lobbySnapshot(try get("tables"))
        case "lobby.table": self = .lobbyTable(try get("table"))
        case "lobby.tableRemoved": self = .lobbyTableRemoved(tableId: try get("tableId"))
        case "table.state":
            self = .tableState(TableState(table: try get("table"),
                                          mySeat: try? c.decodeIfPresent(Int.self, forKey: DynKey("mySeat")),
                                          spectating: (try? c.decodeIfPresent(Bool.self, forKey: DynKey("spectating"))) ?? false,
                                          spectators: (try? c.decodeIfPresent([SpectatorInfo].self, forKey: DynKey("spectators"))) ?? []))
        case "game.view":
            self = .gameView(GameViewMessage(tableId: try get("tableId"), seq: try get("seq"),
                                             view: try get("view"), turn: (try? get("turn")) ?? TurnInfo()))
        case "game.event":
            self = .gameEvent(tableId: try get("tableId"), seq: try get("seq"), events: try get("events"))
        case "game.over": self = .gameOver(tableId: try get("tableId"), result: try get("result"))
        case "chat.message":
            self = .chatMessage(ChatMessage(tableId: try get("tableId"), from: try get("from"), text: try get("text"),
                                            at: (try? get("at")) ?? ""))
        case "table.notice":
            self = .tableNotice(TableNotice(tableId: try get("tableId"),
                                            kind: (try? get("kind")) ?? .unknown,
                                            seat: (try? get("seat")) ?? -1,
                                            message: (try? get("message")) ?? "",
                                            msg: try? c.decodeIfPresent(Msg.self, forKey: DynKey("msg"))))
        case "table.banned":
            self = .tableBanned(tableId: try get("tableId"), message: (try? get("message")) ?? "",
                                msg: try? c.decodeIfPresent(Msg.self, forKey: DynKey("msg")))
        case "pong": self = .pong
        case "dev.checkResult":
            self = .devCheckResult(tableId: try get("tableId"), seq: try get("seq"), match: try get("match"),
                                   stale: (try? c.decodeIfPresent(Bool.self, forKey: DynKey("stale"))) ?? false,
                                   server: try? c.decodeIfPresent([String].self, forKey: DynKey("server")))
        default: self = .unknown(type: type)
        }
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: DynKey.self)
        func put<T: Encodable>(_ k: String, _ v: T) throws { try c.encode(v, forKey: DynKey(k)) }
        switch self {
        case .welcome(let w):
            try put("type", "welcome"); try put("protocolVersion", w.protocolVersion)
            try put("user", w.user); try put("games", w.games)
        case .ok(let r, let t):
            try put("type", "ok"); try put("reqId", r); try c.encodeIfPresent(t, forKey: DynKey("tableId"))
        case .error(let r, let code, let m, let msg):
            try put("type", "error"); try c.encodeIfPresent(r, forKey: DynKey("reqId"))
            try put("code", code); try put("message", m); try c.encodeIfPresent(msg, forKey: DynKey("msg"))
        case .lobbySnapshot(let t): try put("type", "lobby.snapshot"); try put("tables", t)
        case .lobbyTable(let t): try put("type", "lobby.table"); try put("table", t)
        case .lobbyTableRemoved(let id): try put("type", "lobby.tableRemoved"); try put("tableId", id)
        case .tableState(let s):
            try put("type", "table.state"); try put("table", s.table)
            try put("mySeat", s.mySeat); try put("spectating", s.spectating)
            try put("spectators", s.spectators)
        case .gameView(let g):
            try put("type", "game.view"); try put("tableId", g.tableId); try put("seq", g.seq)
            try put("view", g.view); try put("turn", g.turn)
        case .gameEvent(let t, let q, let e):
            try put("type", "game.event"); try put("tableId", t); try put("seq", q); try put("events", e)
        case .gameOver(let t, let r): try put("type", "game.over"); try put("tableId", t); try put("result", r)
        case .chatMessage(let m):
            try put("type", "chat.message"); try put("tableId", m.tableId)
            try put("from", m.from); try put("text", m.text); try put("at", m.at)
        case .tableNotice(let n):
            try put("type", "table.notice"); try put("tableId", n.tableId)
            try put("kind", n.kind); try put("seat", n.seat); try put("message", n.message)
            try c.encodeIfPresent(n.msg, forKey: DynKey("msg"))
        case .tableBanned(let t, let m, let msg):
            try put("type", "table.banned"); try put("tableId", t); try put("message", m)
            try c.encodeIfPresent(msg, forKey: DynKey("msg"))
        case .pong: try put("type", "pong")
        case .devCheckResult(let t, let q, let m, let st, let sv):
            try put("type", "dev.checkResult"); try put("tableId", t); try put("seq", q); try put("match", m)
            if st { try put("stale", true) }
            try c.encodeIfPresent(sv, forKey: DynKey("server"))
        case .unknown(let t): try put("type", t)
        }
    }
}
