import Foundation
import KorttipeliCore

public protocol RestAPI: Sendable {
    func guestLogin(displayName: String, avatarId: String?) async throws -> AuthResponse
    /// POST /auth/exchange: ulkoinen identiteettitoken (Apple identityToken / Supabase access_token) → oma sessiotoken. Applella `nonce` = alkuperäinen (hashaamaton) rawNonce.
    /// `authorizationCode` (vain Apple, valinnainen): kertakäyttökoodi, jolla palvelin voi myöhemmin mitätöidä Apple-tunnuksen tilin poistossa (5.1.1(v)).
    func exchange(provider: ExternalProvider, token: String, nonce: String?, authorizationCode: String?) async throws -> AuthResponse
    func games() async throws -> [GameInfo]
    func tables(gameType: String?) async throws -> [TableSummary]
    /// POST /push/register (Bearer-token). `token` on APNs-laitetoken heksana.
    /// `lang` ('fi' | 'en'): ilmoitusten kieli palvelimella (uudelleenrekisteröinti päivittää).
    func registerPush(token: String, environment: PushEnvironment, lang: String?, bearer: String) async throws
    /// DELETE /account (Bearer-token): poistaa tilin palvelimelta (App Store 5.1.1(v)).
    func deleteAccount(bearer: String) async throws
    /// POST /reports (Bearer-token): ilmoittaa chat-viestin (App Store 1.2). 429 = liian monta ilmiantoa.
    func report(_ request: ReportRequest, bearer: String) async throws
    /// GET /blocks: estetyt käyttäjät.
    func blocks(bearer: String) async throws -> [UserSummary]
    /// POST /blocks: estää käyttäjän.
    func block(userId: String, bearer: String) async throws
    /// DELETE /blocks/<userId>: poistaa eston.
    func unblock(userId: String, bearer: String) async throws
}

extension RestAPI {
    /// Rekisteröinti ilman kieltä (palvelin käyttää oletusta fi).
    public func registerPush(token: String, environment: PushEnvironment, bearer: String) async throws {
        try await registerPush(token: token, environment: environment, lang: nil, bearer: bearer)
    }
}

/// POST /auth/exchange -palvelimen `provider`.
public enum ExternalProvider: String, Sendable, Equatable {
    case supabase, apple
}

/// APNs-ympäristö (palvelimen `environment`).
public enum PushEnvironment: String, Sendable, Equatable {
    case sandbox, production

    /// DEBUG-käännös → sandbox, muuten production.
    public static var current: PushEnvironment {
        #if DEBUG
        .sandbox
        #else
        .production
        #endif
    }
}

/// POST /push/register -pyynnön runko.
public struct PushRegistrationBody: Codable, Equatable, Sendable {
    public var platform = "apns"
    public var token: String
    public var environment: String
    public var lang: String?
    public init(token: String, environment: PushEnvironment, lang: String? = nil) {
        self.token = token; self.environment = environment.rawValue; self.lang = lang
    }
}

public struct URLSessionRestClient: RestAPI {
    public let endpoint: ServerEndpoint
    private let session: URLSession

    public init(endpoint: ServerEndpoint, session: URLSession = .shared) {
        self.endpoint = endpoint; self.session = session
    }

    private func perform(_ request: URLRequest) async throws -> Data {
        let (data, response): (Data, URLResponse)
        do {
            (data, response) = try await session.data(for: request)
        } catch {
            throw NetError.notConnected
        }
        guard let http = response as? HTTPURLResponse else { throw NetError.invalidResponse }
        guard (200..<300).contains(http.statusCode) else {
            struct Body: Decodable { struct E: Decodable { var message: String?; var msg: Msg? }; var error: E? }
            let body = try? JSONDecoder().decode(Body.self, from: data)
            throw NetError.http(status: http.statusCode, message: body?.error?.message ?? "", msg: body?.error?.msg)
        }
        return data
    }

    public func guestLogin(displayName: String, avatarId: String?) async throws -> AuthResponse {
        var req = URLRequest(url: endpoint.restURL("auth/guest"))
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        var body: [String: String] = ["displayName": displayName]
        if let avatarId { body["avatarId"] = avatarId }
        req.httpBody = try JSONEncoder().encode(body)
        let data = try await perform(req)
        do { return try JSONDecoder().decode(AuthResponse.self, from: data) } catch { throw NetError.invalidResponse }
    }

    public func exchange(provider: ExternalProvider, token: String, nonce: String?, authorizationCode: String?) async throws -> AuthResponse {
        var req = URLRequest(url: endpoint.restURL("auth/exchange"))
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        var body = ["provider": provider.rawValue, "token": token]
        if let nonce { body["nonce"] = nonce }
        if let authorizationCode, !authorizationCode.isEmpty { body["authorizationCode"] = authorizationCode }
        req.httpBody = try JSONEncoder().encode(body)
        let data = try await perform(req)
        do { return try JSONDecoder().decode(AuthResponse.self, from: data) } catch { throw NetError.invalidResponse }
    }

    public func games() async throws -> [GameInfo] {
        let data = try await perform(URLRequest(url: endpoint.restURL("games")))
        do { return try ProtocolCoding.decodeGames(data) } catch { throw NetError.invalidResponse }
    }

    public func tables(gameType: String?) async throws -> [TableSummary] {
        let q = gameType.map { [URLQueryItem(name: "gameType", value: $0)] } ?? []
        let data = try await perform(URLRequest(url: endpoint.restURL("tables", query: q)))
        do { return try JSONDecoder().decode([TableSummary].self, from: data) } catch { throw NetError.invalidResponse }
    }

    public func registerPush(token: String, environment: PushEnvironment, lang: String?, bearer: String) async throws {
        var req = URLRequest(url: endpoint.restURL("push/register"))
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("Bearer \(bearer)", forHTTPHeaderField: "Authorization")
        req.httpBody = try JSONEncoder().encode(PushRegistrationBody(token: token, environment: environment, lang: lang))
        _ = try await perform(req)
    }

    public func deleteAccount(bearer: String) async throws {
        var req = URLRequest(url: endpoint.restURL("account"))
        req.httpMethod = "DELETE"
        req.setValue("Bearer \(bearer)", forHTTPHeaderField: "Authorization")
        _ = try await perform(req)
    }

    private func authorized(_ path: String, method: String, bearer: String, body: (any Encodable)? = nil) throws -> URLRequest {
        var req = URLRequest(url: endpoint.restURL(path))
        req.httpMethod = method
        req.setValue("Bearer \(bearer)", forHTTPHeaderField: "Authorization")
        if let body {
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = try JSONEncoder().encode(body)
        }
        return req
    }

    public func report(_ request: ReportRequest, bearer: String) async throws {
        _ = try await perform(try authorized("reports", method: "POST", bearer: bearer, body: request))
    }

    public func blocks(bearer: String) async throws -> [UserSummary] {
        let data = try await perform(try authorized("blocks", method: "GET", bearer: bearer))
        do { return try JSONDecoder().decode(BlocksResponse.self, from: data).blocked } catch { throw NetError.invalidResponse }
    }

    public func block(userId: String, bearer: String) async throws {
        _ = try await perform(try authorized("blocks", method: "POST", bearer: bearer, body: BlockRequest(userId: userId)))
    }

    public func unblock(userId: String, bearer: String) async throws {
        let id = userId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? userId
        _ = try await perform(try authorized("blocks/" + id, method: "DELETE", bearer: bearer))
    }
}

extension RestAPI {
    public func exchange(provider: ExternalProvider, token: String, nonce: String?) async throws -> AuthResponse {
        try await exchange(provider: provider, token: token, nonce: nonce, authorizationCode: nil)
    }
}
