import Foundation
import KorttipeliCore

public enum NetError: Error, Equatable, Sendable, LocalizedError {
    case badURL
    case notConnected
    case disconnected
    case timeout
    /// `msg` = palvelimen rakenteinen viesti (`srv.*`); UI kääntää sen, `message` on suomenkielinen varateksti.
    case server(code: ErrorCode, message: String, msg: Msg? = nil)
    case http(status: Int, message: String, msg: Msg? = nil)
    case invalidResponse

    public var errorDescription: String? {
        switch self {
        case .badURL: return NetText.string("Palvelimen osoite on virheellinen.")
        case .notConnected: return NetText.string("Ei yhteyttä palvelimeen.")
        case .disconnected: return NetText.string("Yhteys katkesi.")
        case .timeout: return NetText.string("Palvelin ei vastannut ajoissa.")
        case .server(_, let m, _): return m.isEmpty ? NetText.string("Palvelin hylkäsi pyynnön.") : m
        case .http(_, let m, _): return m.isEmpty ? NetText.string("Palvelinvirhe.") : m
        case .invalidResponse: return NetText.string("Palvelimen vastaus oli odottamaton.")
        }
    }
}

/// Palvelimen osoite: hyväksyy http(s):// ja ws(s):// -muodot (ilman skeemaa oletus http://).
public struct ServerEndpoint: Hashable, Sendable {
    public static let defaultString = "ws://localhost:8080"

    public let restBase: URL
    private let wsBase: URL

    public init?(_ string: String) {
        var s = string.trimmingCharacters(in: .whitespacesAndNewlines)
        if s.isEmpty { return nil }
        if !s.contains("://") { s = "http://" + s }
        while s.hasSuffix("/") { s.removeLast() }
        guard var comps = URLComponents(string: s), let scheme = comps.scheme?.lowercased(), comps.host?.isEmpty == false
        else { return nil }
        let restScheme: String, wsScheme: String
        switch scheme {
        case "http", "ws": restScheme = "http"; wsScheme = "ws"
        case "https", "wss": restScheme = "https"; wsScheme = "wss"
        default: return nil
        }
        comps.scheme = restScheme
        guard let rest = comps.url else { return nil }
        comps.scheme = wsScheme
        guard let ws = comps.url else { return nil }
        restBase = rest
        wsBase = ws
    }

    public func restURL(_ path: String, query: [URLQueryItem] = []) -> URL {
        var comps = URLComponents(url: restBase.appendingPathComponent(path), resolvingAgainstBaseURL: false)!
        if !query.isEmpty { comps.queryItems = query }
        return comps.url!
    }

    /// wss://host/ws
    public var webSocketURL: URL { wsBase.appendingPathComponent("ws") }

    /// WS-kättelypyyntö; token kulkee Authorization-otsakkeessa eikä URL:ssa (ei päädy proxyjen lokeihin).
    public func webSocketRequest(token: String) -> URLRequest {
        var req = URLRequest(url: webSocketURL)
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        return req
    }
}

/// Eksponentiaalinen uudelleenyhdistysviive.
public struct Backoff: Sendable, Equatable {
    public var base: TimeInterval
    public var factor: Double
    public var maximum: TimeInterval

    public init(base: TimeInterval = 0.5, factor: Double = 2, maximum: TimeInterval = 30) {
        self.base = base; self.factor = factor; self.maximum = maximum
    }

    /// attempt 0 = ensimmäinen uudelleenyritys.
    public func delay(attempt: Int) -> TimeInterval {
        min(maximum, base * pow(factor, Double(max(0, attempt))))
    }
}
