import Foundation

/// Matalan tason WebSocket-kuljetus (tekstikehykset). Oikea toteutus URLSessionWebSocketTask;
/// testeissä mock.
public protocol WebSocketTransport: Sendable {
    /// Käynnistää yhteyden. Kättelyvirheet voivat ilmetä vasta ensimmäisessä receive()-kutsussa.
    func open() async throws
    func send(_ text: String) async throws
    /// Seuraava tekstikehys; heittää kun yhteys sulkeutuu.
    func receive() async throws -> String
    func close()
}

public typealias TransportFactory = @Sendable (URL) -> any WebSocketTransport

public final class URLSessionTransport: WebSocketTransport {
    private let task: URLSessionWebSocketTask

    public init(url: URL, session: URLSession = .shared) {
        task = session.webSocketTask(with: url)
        task.maximumMessageSize = 4 * 1024 * 1024
    }

    public static let factory: TransportFactory = { URLSessionTransport(url: $0) }

    public func open() async throws { task.resume() }

    public func send(_ text: String) async throws { try await task.send(.string(text)) }

    public func receive() async throws -> String {
        switch try await task.receive() {
        case .string(let s): return s
        case .data(let d): return String(decoding: d, as: UTF8.self)
        @unknown default: return ""
        }
    }

    public func close() { task.cancel(with: .goingAway, reason: nil) }
}
