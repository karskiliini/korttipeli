import Foundation
import KorttipeliCore
import KorttipeliNet

let welcomeJSON = #"{"type":"welcome","protocolVersion":1,"user":{"id":"u1","displayName":"Testi","avatarId":"napoleon"},"games":[]}"#

/// Testikuljetus: palvelinviestit syötetään `push`illa, lähetetyt tallentuvat `sent`iin.
final class MockTransport: WebSocketTransport, @unchecked Sendable {
    private let lock = NSLock()
    private var _sent: [String] = []
    private var closed = false
    private let stream: AsyncThrowingStream<String, Error>
    private let continuation: AsyncThrowingStream<String, Error>.Continuation
    nonisolated(unsafe) private var iterator: AsyncThrowingStream<String, Error>.AsyncIterator
    let url: URL
    var authorization: String?

    init(url: URL, autoWelcome: Bool) {
        self.url = url
        (stream, continuation) = AsyncThrowingStream.makeStream(of: String.self)
        iterator = stream.makeAsyncIterator()
        if autoWelcome { continuation.yield(welcomeJSON) }
    }

    var sent: [String] { lock.withLock { _sent } }
    var sentObjects: [JSONValue] {
        sent.compactMap { try? JSONDecoder().decode(JSONValue.self, from: Data($0.utf8)) }
    }

    func push(_ text: String) { continuation.yield(text) }
    func fail(_ error: any Error = URLError(.networkConnectionLost)) { continuation.finish(throwing: error) }

    func open() async throws {}
    func send(_ text: String) async throws { lock.withLock { _sent.append(text) } }
    func receive() async throws -> String {
        guard let next = try await iterator.next() else { throw URLError(.cancelled) }
        return next
    }
    func close() { continuation.finish(throwing: URLError(.cancelled)) }
}

final class MockTransportHub: @unchecked Sendable {
    private let lock = NSLock()
    private var _transports: [MockTransport] = []
    var autoWelcome = true

    var factory: TransportFactory {
        { [self] request in
            let t = MockTransport(url: request.url!, autoWelcome: autoWelcome)
            t.authorization = request.value(forHTTPHeaderField: "Authorization")
            lock.withLock { _transports.append(t) }
            return t
        }
    }
    var transports: [MockTransport] { lock.withLock { _transports } }

    func transport(_ index: Int) async throws -> MockTransport {
        try await eventually { self.transports.count > index ? self.transports[index] : nil }
    }
}

struct TimeoutError: Error {}

@discardableResult
func eventually<T: Sendable>(timeout: TimeInterval = 3, _ body: @Sendable () async -> T?) async throws -> T {
    let deadline = Date().addingTimeInterval(timeout)
    while Date() < deadline {
        if let v = await body() { return v }
        try await Task.sleep(for: .milliseconds(5))
    }
    throw TimeoutError()
}

actor EventCollector {
    private(set) var events: [ConnectionEvent] = []
    private var task: Task<Void, Never>?

    init(_ stream: AsyncStream<ConnectionEvent>) {
        Task { await self.start(stream) }
    }
    private func start(_ stream: AsyncStream<ConnectionEvent>) {
        task = Task { for await e in stream { self.append(e) } }
    }
    private func append(_ e: ConnectionEvent) { events.append(e) }

    var states: [ConnectionState] { events.compactMap { if case .state(let s) = $0 { return s } else { return nil } } }
    var messages: [ServerMessage] { events.compactMap { if case .message(let m) = $0 { return m } else { return nil } } }
}

final class DelayLog: @unchecked Sendable {
    private let lock = NSLock()
    private var _values: [TimeInterval] = []
    var values: [TimeInterval] { lock.withLock { _values } }
    func add(_ v: TimeInterval) { lock.withLock { _values.append(v) } }

    /// Sleep-korvike: lyhyet viiveet kirjataan ja palaavat heti, pitkät (ping) odottavat peruutukseen.
    var sleeper: @Sendable (TimeInterval) async throws -> Void {
        { [self] d in
            if d >= 1000 { try await Task.sleep(for: .seconds(d)); return }
            add(d)
            try await Task.sleep(for: .milliseconds(1))
        }
    }
}
