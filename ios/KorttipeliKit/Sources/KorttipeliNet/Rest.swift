import Foundation
import KorttipeliCore

public protocol RestAPI: Sendable {
    func guestLogin(displayName: String, avatarId: String?) async throws -> AuthResponse
    func games() async throws -> [GameInfo]
    func tables(gameType: String?) async throws -> [TableSummary]
    /// POST /push/register (Bearer-token). `token` on APNs-laitetoken heksana.
    func registerPush(token: String, environment: PushEnvironment, bearer: String) async throws
    /// DELETE /account (Bearer-token): poistaa tilin palvelimelta (App Store 5.1.1(v)).
    func deleteAccount(bearer: String) async throws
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
    public init(token: String, environment: PushEnvironment) {
        self.token = token; self.environment = environment.rawValue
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
            struct Body: Decodable { struct E: Decodable { var message: String? }; var error: E? }
            let msg = (try? JSONDecoder().decode(Body.self, from: data))?.error?.message ?? ""
            throw NetError.http(status: http.statusCode, message: msg)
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

    public func games() async throws -> [GameInfo] {
        let data = try await perform(URLRequest(url: endpoint.restURL("games")))
        do { return try ProtocolCoding.decodeGames(data) } catch { throw NetError.invalidResponse }
    }

    public func tables(gameType: String?) async throws -> [TableSummary] {
        let q = gameType.map { [URLQueryItem(name: "gameType", value: $0)] } ?? []
        let data = try await perform(URLRequest(url: endpoint.restURL("tables", query: q)))
        do { return try JSONDecoder().decode([TableSummary].self, from: data) } catch { throw NetError.invalidResponse }
    }

    public func registerPush(token: String, environment: PushEnvironment, bearer: String) async throws {
        var req = URLRequest(url: endpoint.restURL("push/register"))
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("Bearer \(bearer)", forHTTPHeaderField: "Authorization")
        req.httpBody = try JSONEncoder().encode(PushRegistrationBody(token: token, environment: environment))
        _ = try await perform(req)
    }

    public func deleteAccount(bearer: String) async throws {
        var req = URLRequest(url: endpoint.restURL("account"))
        req.httpMethod = "DELETE"
        req.setValue("Bearer \(bearer)", forHTTPHeaderField: "Authorization")
        _ = try await perform(req)
    }
}
