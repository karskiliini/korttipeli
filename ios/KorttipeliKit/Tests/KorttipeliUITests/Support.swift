import Foundation
import KorttipeliCore
import KorttipeliNet
@testable import KorttipeliUI

final class MockConnection: GameConnection, @unchecked Sendable {
    let events: AsyncStream<ConnectionEvent>
    private let continuation: AsyncStream<ConnectionEvent>.Continuation
    private let lock = NSLock()
    private var _sent: [ClientMessage] = []
    private var _token: String?
    private var _stopped = false
    /// Vastaus request()-kutsuun; oletus ok ilman tableId:tä.
    nonisolated(unsafe) var responder: @Sendable (ClientMessage) throws -> RequestReply = { _ in RequestReply() }

    init() { (events, continuation) = AsyncStream.makeStream(of: ConnectionEvent.self) }

    var sent: [ClientMessage] { lock.withLock { _sent } }
    var token: String? { lock.withLock { _token } }
    var lastMove: ClientMessage? { lock.withLock { _sent.last { if case .gameMove = $0 { true } else { false } } } }
    var stopped: Bool { lock.withLock { _stopped } }

    func emit(_ e: ConnectionEvent) { continuation.yield(e) }
    func start(token: String) async { lock.withLock { _token = token } }
    func stop() async { lock.withLock { _stopped = true } }
    func send(_ message: ClientMessage) async throws { lock.withLock { _sent.append(message) } }
    func request(_ message: ClientMessage) async throws -> RequestReply {
        lock.withLock { _sent.append(message) }
        return try responder(message)
    }
}

final class MockRest: RestAPI, @unchecked Sendable {
    nonisolated(unsafe) var result: Result<AuthResponse, NetError> = .success(
        AuthResponse(token: "tok-123", user: UserSummary(id: "u1", displayName: "Testi", avatarId: "mozart")))
    func guestLogin(displayName: String, avatarId: String?) async throws -> AuthResponse {
        switch result {
        case .success(let a): return AuthResponse(token: a.token, user: UserSummary(id: a.user.id, displayName: displayName, avatarId: avatarId ?? "default"))
        case .failure(let e): throw e
        }
    }
    private var _exchangeCalls: [String] = []
    var exchangeCalls: [String] { lock.withLock { _exchangeCalls } }
    nonisolated(unsafe) var exchangeResult: Result<AuthResponse, NetError> = .success(
        AuthResponse(token: "own-tok", user: UserSummary(id: "u9", displayName: "Maija", avatarId: "curie")))
    private var _exchangeNonces: [String?] = []
    var exchangeNonces: [String?] { lock.withLock { _exchangeNonces } }
    private var _exchangeCodes: [String?] = []
    var exchangeCodes: [String?] { lock.withLock { _exchangeCodes } }
    func exchange(provider: ExternalProvider, token: String, nonce: String?, authorizationCode: String?) async throws -> AuthResponse {
        lock.withLock { _exchangeCalls.append("\(provider.rawValue):\(token)"); _exchangeNonces.append(nonce); _exchangeCodes.append(authorizationCode) }
        return try exchangeResult.get()
    }
    func games() async throws -> [GameInfo] { [] }
    func tables(gameType: String?) async throws -> [TableSummary] { [] }

    struct PushCall: Equatable { var token: String; var environment: PushEnvironment; var lang: String?; var bearer: String }
    fileprivate let lock = NSLock()
    private var _pushCalls: [PushCall] = []
    nonisolated(unsafe) var pushResult: Result<Void, NetError> = .success(())
    var pushCalls: [PushCall] { lock.withLock { _pushCalls } }
    func registerPush(token: String, environment: PushEnvironment, lang: String?, bearer: String) async throws {
        lock.withLock { _pushCalls.append(PushCall(token: token, environment: environment, lang: lang, bearer: bearer)) }
        if case .failure(let e) = pushResult { throw e }
    }

    fileprivate var _mod = ModCalls()
    fileprivate var _blockList: [UserSummary] = []
    nonisolated(unsafe) var modResult: Result<Void, NetError> = .success(())

    private var _deleteCalls: [String] = []
    nonisolated(unsafe) var deleteResult: Result<Void, NetError> = .success(())
    var deleteCalls: [String] { lock.withLock { _deleteCalls } }
    func deleteAccount(bearer: String) async throws {
        lock.withLock { _deleteCalls.append(bearer) }
        if case .failure(let e) = deleteResult { throw e }
    }
}

extension MockRest {
    struct ModCalls: Equatable { var reports: [ReportRequest] = []; var blocked: [String] = []; var unblocked: [String] = [] }
    var modCalls: ModCalls { lock.withLock { _mod } }
    func report(_ request: ReportRequest, bearer: String) async throws {
        lock.withLock { _mod.reports.append(request) }
        if case .failure(let e) = modResult { throw e }
    }
    func blocks(bearer: String) async throws -> [UserSummary] {
        if case .failure(let e) = modResult { throw e }
        return lock.withLock { _blockList }
    }
    func block(userId: String, bearer: String) async throws {
        if case .failure(let e) = modResult { throw e }
        lock.withLock { _mod.blocked.append(userId) }
    }
    func unblock(userId: String, bearer: String) async throws {
        if case .failure(let e) = modResult { throw e }
        lock.withLock { _mod.unblocked.append(userId) }
    }
    func setBlockList(_ l: [UserSummary]) { lock.withLock { _blockList = l } }
}

@MainActor
final class MockPush: PushPlatform {
    var granted = true
    private(set) var authRequests = 0
    private(set) var registerCalls = 0
    func requestAuthorization() async -> Bool { authRequests += 1; return granted }
    func registerForRemoteNotifications() { registerCalls += 1 }
}

struct TestTimeout: Error {}

@discardableResult
func eventually<T: Sendable>(timeout: TimeInterval = 3, _ body: @MainActor @Sendable () -> T?) async throws -> T {
    let deadline = Date().addingTimeInterval(timeout)
    while Date() < deadline {
        if let v = await body() { return v }
        try await Task.sleep(for: .milliseconds(5))
    }
    throw TestTimeout()
}

func makeTable(_ id: String, game: String = "paskahousu", name: String = "Paskahousu", number: Int? = nil,
               seats: Int = 3, filled: Int = 1, status: TableStatus = .waiting, spectators: Int = 0) -> TableSummary {
    TableSummary(id: id, gameType: game, gameName: name,
                 seats: (0..<seats).map { i in
                     i < filled ? SeatInfo(index: i, user: UserSummary(id: "p\(i)", displayName: "P\(i)", avatarId: "default"), connected: true)
                                : SeatInfo(index: i)
                 },
                 status: status, spectatorCount: spectators, number: number, createdAt: "2026-10-14T06:0\(number ?? 0):00Z")
}

let paskaSchema = ConfigSchema(properties: [
    "hardTwo": ConfigProperty(type: .boolean, title: "Kova kakkonen", default: true),
], order: ["hardTwo"])

func makeGames() -> [GameInfo] {
    [GameInfo(id: "paskahousu", name: "Paskahousu", minPlayers: 2, maxPlayers: 8, configSchema: paskaSchema),
     GameInfo(id: "kasino", name: "Kasino", minPlayers: 2, maxPlayers: 4, configSchema: ConfigSchema(properties: [:]))]
}

func makeView(table: String, seq: Int, moves: [LabeledMove] = [], status: String = "Sinun vuorosi") -> GameViewMessage {
    GameViewMessage(tableId: table, seq: seq,
                    view: ClientView(base: BaseView(game: "paskahousu", viewer: .seat(0), numPlayers: 3, activePlayers: [0],
                                                    players: [PlayerView(handCount: 1, hand: ["7H"])], status: status),
                                     legalMoves: moves, raw: .object(["status": .string(status)])),
                    turn: TurnInfo(activeSeats: [0]))
}

@MainActor
struct Harness {
    let model: AppModel
    let conn: MockConnection
    let rest: MockRest
    let tokens: InMemoryTokenStore
    let defaults: UserDefaults
    let push = MockPush()

    init(token: String? = nil, authConfig: AuthConfig = .disabled, emailAuth: (any EmailAuthAPI)? = nil) {
        let conn = MockConnection(), rest = MockRest()
        let tokens = InMemoryTokenStore(token: token)
        let suite = "korttipeli-test-\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: suite)!
        defaults.removePersistentDomain(forName: suite)
        self.conn = conn; self.rest = rest; self.tokens = tokens; self.defaults = defaults
        model = AppModel(restFactory: { _ in rest }, connectionFactory: { _ in conn }, tokenStore: tokens, defaults: defaults, push: push,
                         authConfig: authConfig, emailAuthFactory: { _ in emailAuth ?? MockEmailAuth() })
    }

    /// Simuloi onnistunutta yhteyttä: connected + welcome.
    func connect() {
        model.handle(.state(.connected))
        model.handle(.message(.welcome(Welcome(protocolVersion: 1,
                                               user: UserSummary(id: "u1", displayName: "Testi", avatarId: "mozart"),
                                               games: makeGames()))))
    }
}


final class MockEmailAuth: EmailAuthAPI, @unchecked Sendable {
    private let lock = NSLock()
    private var _sent: [String] = []
    nonisolated(unsafe) var verifyResult: Result<String, NetError> = .success("sb-jwt")
    var sent: [String] { lock.withLock { _sent } }
    func sendCode(email: String) async throws { lock.withLock { _sent.append(email) } }
    func verifyCode(email: String, code: String) async throws -> String { try verifyResult.get() }
}

enum UIFixture {
    /// Aineisto luetaan lähdepuusta (#filePath): testikohde ei saa omaa resurssipakettia, koska se varjostaisi `Bundle.module`-viittaukset.
    static func data(_ name: String) throws -> Data {
        let url = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Fixtures/\(name).json")
        return try Data(contentsOf: url)
    }
}
