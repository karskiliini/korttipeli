import Foundation
import KorttipeliCore

public protocol RestAPI: Sendable {
    func guestLogin(displayName: String, avatarId: String?) async throws -> AuthResponse
    func games() async throws -> [GameInfo]
    func tables(gameType: String?) async throws -> [TableSummary]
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
}
