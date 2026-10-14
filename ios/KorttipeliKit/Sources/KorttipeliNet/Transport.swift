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

/// Kuljetuksen virheet, joilla on merkitystä uudelleenyhdistyksen kannalta.
public enum TransportError: Error, Equatable, Sendable {
    /// WebSocket-kättely hylättiin (HTTP 401).
    case unauthorized
    /// Palvelin sulki yhteyden sovelluskoodilla (esim. 4401 sessio ei voimassa, 4000 liian monta yhteyttä).
    case closed(code: Int, reason: String?)
}

public typealias TransportFactory = @Sendable (URLRequest) -> any WebSocketTransport

public final class URLSessionTransport: WebSocketTransport {
    private let task: URLSessionWebSocketTask

    public init(request: URLRequest, session: URLSession = .shared) {
        task = session.webSocketTask(with: request)
        task.maximumMessageSize = 4 * 1024 * 1024
    }

    public static let factory: TransportFactory = { URLSessionTransport(request: $0) }

    public func open() async throws { task.resume() }

    public func send(_ text: String) async throws { try await task.send(.string(text)) }

    public func receive() async throws -> String {
        do {
            switch try await task.receive() {
            case .string(let s): return s
            case .data(let d): return String(decoding: d, as: UTF8.self)
            @unknown default: return ""
            }
        } catch {
            if (task.response as? HTTPURLResponse)?.statusCode == 401 { throw TransportError.unauthorized }
            let code = task.closeCode.rawValue
            if code >= 4000 {
                throw TransportError.closed(code: code, reason: task.closeReason.flatMap { String(data: $0, encoding: .utf8) })
            }
            throw error
        }
    }

    public func close() { task.cancel(with: .goingAway, reason: nil) }
}
