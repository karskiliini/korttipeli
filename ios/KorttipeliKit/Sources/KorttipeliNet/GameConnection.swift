import Foundation
import KorttipeliCore

public enum ConnectionState: Equatable, Sendable {
    case disconnected
    case connecting(attempt: Int)
    case connected
}

/// Syy, miksi yhteys päättyi lopullisesti (ei automaattista uudelleenyhdistystä).
public enum CloseReason: Equatable, Sendable {
    /// Token ei kelpaa (kättely 401 tai WS-sulku 4401).
    case unauthorized
    /// Palvelin sulki vanhimman yhteyden (WS-sulku 4000, liian monta yhteyttä).
    case replaced
}

public enum ConnectionEvent: Sendable {
    case state(ConnectionState)
    case message(ServerMessage)
    /// Yhteys päättyi eikä sitä yritetä uudelleen.
    case closed(CloseReason)
}

public struct RequestReply: Equatable, Sendable {
    public var tableId: String?
    public init(tableId: String? = nil) { self.tableId = tableId }
}

/// Rajapinta, jota UI (AppModel) käyttää; testeissä korvataan mockilla.
public protocol GameConnection: Sendable {
    /// Yhteyden tilat ja palvelinviestit (yksi kuluttaja). `ok`/`error`-vastaukset, jotka kuuluvat
    /// `request()`-kutsulle, eivät tule tänne; muut virheet tulevat.
    var events: AsyncStream<ConnectionEvent> { get }
    func start(token: String) async
    func stop() async
    func send(_ message: ClientMessage) async throws
    /// Lähettää viestin reqId:llä ja odottaa `ok`-vastausta (tai heittää palvelimen virheen).
    func request(_ message: ClientMessage) async throws -> RequestReply
}

/// WebSocket-asiakas: reqId-vastausten yhdistäminen, ping ja automaattinen uudelleenyhdistys
/// eksponentiaalisella viiveellä.
public actor WebSocketClient: GameConnection {
    public nonisolated let events: AsyncStream<ConnectionEvent>
    private let continuation: AsyncStream<ConnectionEvent>.Continuation

    private let endpoint: ServerEndpoint
    private let transportFactory: TransportFactory
    private let backoff: Backoff
    private let pingInterval: TimeInterval
    private let requestTimeout: TimeInterval
    private let sleep: @Sendable (TimeInterval) async throws -> Void

    private var runTask: Task<Void, Never>?
    private var pingTask: Task<Void, Never>?
    private var transport: (any WebSocketTransport)?
    private var state: ConnectionState = .disconnected
    private var nextId = 0
    private var pending: [String: CheckedContinuation<RequestReply, any Error>] = [:]
    private var timeouts: [String: Task<Void, Never>] = [:]

    public init(
        endpoint: ServerEndpoint,
        transportFactory: @escaping TransportFactory = URLSessionTransport.factory,
        backoff: Backoff = Backoff(),
        pingInterval: TimeInterval = 25,
        requestTimeout: TimeInterval = 10,
        sleep: @escaping @Sendable (TimeInterval) async throws -> Void = { try await Task.sleep(for: .seconds($0)) }
    ) {
        (events, continuation) = AsyncStream.makeStream(of: ConnectionEvent.self, bufferingPolicy: .unbounded)
        self.endpoint = endpoint
        self.transportFactory = transportFactory
        self.backoff = backoff
        self.pingInterval = pingInterval
        self.requestTimeout = requestTimeout
        self.sleep = sleep
    }

    public var connectionState: ConnectionState { state }

    public func start(token: String) {
        runTask?.cancel()
        let request = endpoint.webSocketRequest(token: token)
        runTask = Task { await self.runLoop(request: request) }
    }

    public func stop() {
        runTask?.cancel()
        runTask = nil
        pingTask?.cancel()
        pingTask = nil
        transport?.close()
        transport = nil
        failAllPending(NetError.disconnected)
        setState(.disconnected)
    }

    public func send(_ message: ClientMessage) async throws {
        guard state == .connected, let transport else { throw NetError.notConnected }
        let data = try ProtocolCoding.encodeClient(message)
        try await transport.send(String(decoding: data, as: UTF8.self))
    }

    public func request(_ message: ClientMessage) async throws -> RequestReply {
        guard state == .connected, let transport else { throw NetError.notConnected }
        nextId += 1
        let id = "q\(nextId)"
        let text = String(decoding: try ProtocolCoding.encodeClient(message.withReqId(id)), as: UTF8.self)
        let timeout = requestTimeout
        return try await withCheckedThrowingContinuation { (cont: CheckedContinuation<RequestReply, any Error>) in
            pending[id] = cont
            timeouts[id] = Task { [sleep] in
                try? await sleep(timeout)
                if !Task.isCancelled { self.resolve(id, .failure(NetError.timeout)) }
            }
            Task {
                do { try await transport.send(text) } catch { self.resolve(id, .failure(NetError.disconnected)) }
            }
        }
    }

    // MARK: - Sisäinen

    private func setState(_ new: ConnectionState) {
        guard new != state else { return }
        state = new
        continuation.yield(.state(new))
    }

    private func resolve(_ id: String, _ result: Result<RequestReply, any Error>) {
        timeouts.removeValue(forKey: id)?.cancel()
        guard let cont = pending.removeValue(forKey: id) else { return }
        cont.resume(with: result)
    }

    private func failAllPending(_ error: any Error) {
        for id in Array(pending.keys) { resolve(id, .failure(error)) }
    }

    private func runLoop(request: URLRequest) async {
        var attempt = 0
        while !Task.isCancelled {
            setState(.connecting(attempt: attempt))
            let t = transportFactory(request)
            transport = t
            var finalReason: CloseReason?
            do {
                try await t.open()
                while !Task.isCancelled {
                    let text = try await t.receive()
                    guard let msg = try? ProtocolCoding.decodeServer(Data(text.utf8)) else { continue }
                    if case .welcome = msg {
                        attempt = 0
                        startPing()
                        setState(.connected)
                    }
                    handle(msg)
                }
            } catch {
                // yhteys katkesi tai kättely epäonnistui
                finalReason = Self.closeReason(for: error)
            }
            pingTask?.cancel()
            pingTask = nil
            t.close()
            transport = nil
            failAllPending(NetError.disconnected)
            if Task.isCancelled { break }
            setState(.disconnected)
            if let finalReason {
                continuation.yield(.closed(finalReason))
                break
            }
            let delay = backoff.delay(attempt: attempt)
            attempt += 1
            do { try await sleep(delay) } catch { break }
        }
    }

    static func closeReason(for error: any Error) -> CloseReason? {
        switch error as? TransportError {
        case .unauthorized, .closed(code: 4401, _): return .unauthorized
        case .closed(code: 4000, _): return .replaced
        default: return nil
        }
    }

    private func handle(_ msg: ServerMessage) {
        switch msg {
        case .ok(let reqId, let tableId):
            if pending[reqId] != nil { resolve(reqId, .success(RequestReply(tableId: tableId))) }
        case .error(let reqId, let code, let message, let srvMsg):
            if let reqId, pending[reqId] != nil {
                resolve(reqId, .failure(NetError.server(code: code, message: message, msg: srvMsg)))
            } else {
                continuation.yield(.message(msg))
            }
        case .pong:
            break
        default:
            continuation.yield(.message(msg))
        }
    }

    private func startPing() {
        pingTask?.cancel()
        let interval = pingInterval
        pingTask = Task { [sleep] in
            while !Task.isCancelled {
                do { try await sleep(interval) } catch { return }
                if Task.isCancelled { return }
                try? await self.send(.ping(reqId: nil))
            }
        }
    }
}
