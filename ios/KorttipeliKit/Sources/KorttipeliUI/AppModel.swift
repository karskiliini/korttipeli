import Foundation
import Observation
import KorttipeliCore
import KorttipeliNet

public enum AuthPhase: Equatable, Sendable {
    case signedOut
    case signedIn
}

public enum DefaultsKey {
    public static let serverURL = "serverURL"
    public static let displayName = "lastDisplayName"
    public static let avatarId = "lastAvatarId"
}

/// Sovelluksen tila: kirjautuminen, lobby ja avatut pöydät.
@MainActor
@Observable
public final class AppModel {
    // MARK: Tila
    public private(set) var phase: AuthPhase = .signedOut
    public private(set) var user: UserSummary?
    public private(set) var games: [GameInfo] = []
    public private(set) var tables: [String: TableSummary] = [:]
    public private(set) var connection: ConnectionState = .disconnected
    public private(set) var sessions: [String: TableSession] = [:]
    public private(set) var isBusy = false
    /// Näytettävä virheilmoitus (suomeksi).
    public var errorMessage: String?
    /// NavigationStack-polku: avattujen pöytien id:t.
    public var navigationPath: [String] = []
    /// Lobbyn peli­suodatin (nil = kaikki).
    public var gameFilter: String?
    public var showingCreateTable = false

    public var serverURLString: String {
        didSet { defaults.set(serverURLString, forKey: DefaultsKey.serverURL) }
    }

    // MARK: Riippuvuudet
    private let restFactory: @Sendable (ServerEndpoint) -> any RestAPI
    private let connectionFactory: @Sendable (ServerEndpoint) -> any GameConnection
    private let tokenStore: any TokenStore
    private let defaults: UserDefaults
    private var connectionHandle: (any GameConnection)?
    private var eventTask: Task<Void, Never>?
    private var pendingDeepLink: String?

    public init(
        restFactory: @escaping @Sendable (ServerEndpoint) -> any RestAPI = { URLSessionRestClient(endpoint: $0) },
        connectionFactory: @escaping @Sendable (ServerEndpoint) -> any GameConnection = { WebSocketClient(endpoint: $0) },
        tokenStore: any TokenStore = KeychainTokenStore(),
        defaults: UserDefaults = .standard
    ) {
        self.restFactory = restFactory
        self.connectionFactory = connectionFactory
        self.tokenStore = tokenStore
        self.defaults = defaults
        self.serverURLString = defaults.string(forKey: DefaultsKey.serverURL) ?? ServerEndpoint.defaultString
    }

    // MARK: Johdetut

    public var isConnected: Bool { connection == .connected }
    public var lastDisplayName: String { defaults.string(forKey: DefaultsKey.displayName) ?? "" }
    public var lastAvatarId: String { defaults.string(forKey: DefaultsKey.avatarId) ?? Avatar.defaultAvatar.id }

    public var tableGroups: [TableGroup] {
        LobbyLayout.group(tables: Array(tables.values), games: games, filter: gameFilter)
    }

    public func game(_ id: String) -> GameInfo? { games.first { $0.id == id } }

    private func endpoint() -> ServerEndpoint? { ServerEndpoint(serverURLString) }

    // MARK: Kirjautuminen

    /// Palauttaa tallennetun session käynnistyksessä.
    public func restoreSession() {
        guard phase == .signedOut, let token = tokenStore.load() else { return }
        guard let ep = endpoint() else { return }
        phase = .signedIn
        connect(endpoint: ep, token: token)
    }

    public func signInAsGuest(displayName: String, avatarId: String) async {
        let name = displayName.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !name.isEmpty else { errorMessage = "Anna nimi."; return }
        guard let ep = endpoint() else { errorMessage = NetError.badURL.errorDescription; return }
        isBusy = true
        defer { isBusy = false }
        do {
            let auth = try await restFactory(ep).guestLogin(displayName: name, avatarId: avatarId)
            tokenStore.save(auth.token)
            defaults.set(name, forKey: DefaultsKey.displayName)
            defaults.set(avatarId, forKey: DefaultsKey.avatarId)
            user = auth.user
            errorMessage = nil
            phase = .signedIn
            connect(endpoint: ep, token: auth.token)
        } catch {
            errorMessage = Self.describe(error, fallback: "Kirjautuminen epäonnistui.")
        }
    }

    public func signOut() {
        let conn = connectionHandle
        eventTask?.cancel()
        eventTask = nil
        connectionHandle = nil
        Task { await conn?.stop() }
        tokenStore.clear()
        phase = .signedOut
        user = nil
        games = []
        tables = [:]
        sessions = [:]
        navigationPath = []
        connection = .disconnected
        pendingDeepLink = nil
    }

    /// Palvelinosoitteen vaihdon jälkeen: yhdistää uudelleen jos kirjautuneena.
    public func reconnect() {
        guard phase == .signedIn, let token = tokenStore.load(), let ep = endpoint() else { return }
        connect(endpoint: ep, token: token)
    }

    private func connect(endpoint ep: ServerEndpoint, token: String) {
        eventTask?.cancel()
        let old = connectionHandle
        Task { await old?.stop() }
        let conn = connectionFactory(ep)
        connectionHandle = conn
        let stream = conn.events
        eventTask = Task { [weak self] in
            for await event in stream {
                guard let self else { return }
                self.handle(event)
            }
        }
        Task { await conn.start(token: token) }
    }

    // MARK: Tapahtumat palvelimelta

    func handle(_ event: ConnectionEvent) {
        switch event {
        case .state(let s):
            connection = s
            if s == .connected { onConnected() }
        case .message(let m):
            handle(m)
        }
    }

    private func onConnected() {
        guard let conn = connectionHandle else { return }
        let open = navigationPath
        Task {
            _ = try? await conn.request(.lobbySubscribe(reqId: nil, gameType: nil))
            for id in open { try? await conn.send(.gameResync(reqId: nil, tableId: id)) }
        }
        if let id = pendingDeepLink {
            pendingDeepLink = nil
            openTable(id, resync: true)
        }
    }

    func handle(_ message: ServerMessage) {
        switch message {
        case .welcome(let w):
            user = w.user
            games = w.games
        case .lobbySnapshot(let list):
            tables = Dictionary(list.map { ($0.id, $0) }, uniquingKeysWith: { $1 })
            for t in list where sessions[t.id] != nil { sessions[t.id]?.table = t }
        case .lobbyTable(let t):
            tables[t.id] = t
            if sessions[t.id] != nil { sessions[t.id]?.table = t }
        case .lobbyTableRemoved(let id):
            tables.removeValue(forKey: id)
        case .tableState(let s):
            var session = sessions[s.table.id] ?? TableSession(tableId: s.table.id)
            session.table = s.table
            session.mySeat = s.mySeat
            session.spectating = s.spectating
            sessions[s.table.id] = session
            if tables[s.table.id] != nil { tables[s.table.id] = s.table }
        case .gameView(let g):
            var session = sessions[g.tableId] ?? TableSession(tableId: g.tableId)
            session.view = g.view
            session.seq = g.seq
            session.turn = g.turn
            if g.view.base.phase == "finished", let r = g.view.base.result { session.result = r }
            session.message = nil
            sessions[g.tableId] = session
        case .gameEvent(let id, _, let events):
            guard var session = sessions[id] else { return }
            session.events.append(contentsOf: events)
            if session.events.count > 200 { session.events.removeFirst(session.events.count - 200) }
            sessions[id] = session
        case .gameOver(let id, let result):
            var session = sessions[id] ?? TableSession(tableId: id)
            session.result = result
            sessions[id] = session
        case .chatMessage(let m):
            sessions[m.tableId]?.chat.append(m)
        case .tableNotice(let n):
            sessions[n.tableId]?.notices.append(n)
        case .error(_, _, let text):
            errorMessage = text.isEmpty ? "Palvelinvirhe." : text
        case .ok, .pong, .unknown:
            break
        }
    }

    // MARK: Toiminnot

    public func openTable(_ id: String, resync: Bool = false) {
        if sessions[id] == nil { sessions[id] = TableSession(tableId: id) }
        if navigationPath.last != id { navigationPath.append(id) }
        guard resync, let conn = connectionHandle else { return }
        Task {
            do {
                _ = try await conn.request(.gameResync(reqId: nil, tableId: id))
            } catch NetError.server(let code, _) where code == .notSeated || code == .notFound {
                // ei omalla paikalla: seurataan katsojana
                _ = try? await conn.request(.tableSpectate(reqId: nil, tableId: id))
            } catch {}
        }
    }

    private func run(_ message: ClientMessage, failure: String) async -> RequestReply? {
        guard let conn = connectionHandle else { errorMessage = NetError.notConnected.errorDescription; return nil }
        do {
            let reply = try await conn.request(message)
            return reply
        } catch {
            errorMessage = Self.describe(error, fallback: failure)
            return nil
        }
    }

    /// Perustaa pöydän ja avaa sen. Palauttaa pöydän id:n.
    @discardableResult
    public func createTable(_ request: CreateTableRequest) async -> String? {
        guard let reply = await run(.tableCreate(reqId: nil, request), failure: "Pöydän perustaminen epäonnistui."),
              let id = reply.tableId else { return nil }
        openTable(id)
        return id
    }

    public func join(_ tableId: String, seat: Int? = nil) async {
        if await run(.tableJoin(reqId: nil, tableId: tableId, seat: seat), failure: "Liittyminen epäonnistui.") != nil {
            openTable(tableId)
        }
    }

    public func spectate(_ tableId: String) async {
        if await run(.tableSpectate(reqId: nil, tableId: tableId), failure: "Seuraaminen epäonnistui.") != nil {
            openTable(tableId)
        }
    }

    public func leave(_ tableId: String) async {
        if await run(.tableLeave(reqId: nil, tableId: tableId), failure: "Poistuminen epäonnistui.") != nil {
            closeTable(tableId)
        }
    }

    public func startTable(_ tableId: String) async {
        _ = await run(.tableStart(reqId: nil, tableId: tableId), failure: "Pelin aloitus epäonnistui.")
    }

    public func addBot(_ tableId: String) async {
        _ = await run(.tableAddBot(reqId: nil, tableId: tableId, seat: nil), failure: "Botin lisäys epäonnistui.")
    }

    public func closeTable(_ tableId: String) {
        navigationPath.removeAll { $0 == tableId }
        sessions.removeValue(forKey: tableId)
    }

    /// Lähettää siirron pöydän viimeisimmällä seq:llä.
    public func sendMove(_ move: LabeledMove, tableId: String) async {
        guard let session = sessions[tableId] else { return }
        let msg = ClientMessage.gameMove(reqId: nil, tableId: tableId, move: move.move, seq: session.seq)
        guard let conn = connectionHandle else { sessions[tableId]?.message = NetError.notConnected.errorDescription; return }
        do {
            _ = try await conn.request(msg)
        } catch {
            sessions[tableId]?.message = Self.describe(error, fallback: "Siirto epäonnistui.")
            if case NetError.server(let code, _) = error, code == .staleMove {
                try? await conn.send(.gameResync(reqId: nil, tableId: tableId))
            }
        }
    }

    // MARK: Deep link

    /// `korttipeli://table/<id>` → avaa pöytä (kirjautumisen ja yhteyden jälkeen).
    @discardableResult
    public func handle(url: URL) -> Bool {
        guard url.scheme?.lowercased() == "korttipeli" else { return false }
        var parts = url.pathComponents.filter { $0 != "/" }
        if let host = url.host(), !host.isEmpty { parts.insert(host, at: 0) }
        guard parts.count >= 2, parts[0] == "table" else { return false }
        let id = parts[1]
        if phase == .signedIn, isConnected {
            openTable(id, resync: true)
        } else {
            pendingDeepLink = id
            if phase == .signedOut { restoreSession() }
        }
        return true
    }

    static func describe(_ error: Error, fallback: String) -> String {
        if let e = error as? NetError, let d = e.errorDescription { return d }
        return fallback
    }
}
