import Foundation
import Testing
import KorttipeliCore
@testable import KorttipeliNet

@Suite("ExternalAuth", .serialized)
struct ExternalAuthTests {
    final class Stub: URLProtocol, @unchecked Sendable {
        nonisolated(unsafe) static var captured: URLRequest?
        nonisolated(unsafe) static var body: Data?
        nonisolated(unsafe) static var status = 200
        nonisolated(unsafe) static var response = Data("{}".utf8)
        override class func canInit(with request: URLRequest) -> Bool { true }
        override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
        override func startLoading() {
            Self.captured = request
            if let stream = request.httpBodyStream {
                stream.open()
                var data = Data(); var buf = [UInt8](repeating: 0, count: 1024)
                while stream.hasBytesAvailable { let n = stream.read(&buf, maxLength: buf.count); if n <= 0 { break }; data.append(buf, count: n) }
                Self.body = data
            } else { Self.body = request.httpBody }
            let resp = HTTPURLResponse(url: request.url!, statusCode: Self.status, httpVersion: nil, headerFields: nil)!
            client?.urlProtocol(self, didReceive: resp, cacheStoragePolicy: .notAllowed)
            client?.urlProtocol(self, didLoad: Self.response)
            client?.urlProtocolDidFinishLoading(self)
        }
        override func stopLoading() {}
    }

    private func session(status: Int = 200, body: String = "{}") -> URLSession {
        Stub.status = status; Stub.response = Data(body.utf8)
        let cfg = URLSessionConfiguration.ephemeral
        cfg.protocolClasses = [Stub.self]
        return URLSession(configuration: cfg)
    }

    private let cfg = SupabaseConfig(url: "https://x.supabase.co/", anonKey: "anon")!

    @Test func exchangeRequestShape() async throws {
        let json = #"{"token":"own","user":{"id":"u1","displayName":"Maija","avatarId":"curie"}}"#
        let client = URLSessionRestClient(endpoint: ServerEndpoint("http://localhost:8080")!, session: session(body: json))
        let auth = try await client.exchange(provider: .apple, token: "jwt", nonce: "raw-nonce")
        #expect(auth.token == "own" && auth.user.displayName == "Maija")
        let req = try #require(Stub.captured)
        #expect(req.httpMethod == "POST" && req.url?.path == "/auth/exchange")
        let body = try #require(Stub.body)
        #expect(try JSONDecoder().decode([String: String].self, from: body) == ["provider": "apple", "token": "jwt", "nonce": "raw-nonce"])
    }

    @Test func exchangeSendsAuthorizationCodeWhenGiven() async throws {
        let json = #"{"token":"own","user":{"id":"u1","displayName":"Maija","avatarId":"curie"}}"#
        let client = URLSessionRestClient(endpoint: ServerEndpoint("http://localhost:8080")!, session: session(body: json))
        _ = try await client.exchange(provider: .apple, token: "jwt", nonce: "n", authorizationCode: "code-1")
        let body = try #require(Stub.body)
        #expect(try JSONDecoder().decode([String: String].self, from: body) == ["provider": "apple", "token": "jwt", "nonce": "n", "authorizationCode": "code-1"])
    }

    @Test func exchange401ThrowsHttp() async {
        let client = URLSessionRestClient(endpoint: ServerEndpoint("http://localhost:8080")!, session: session(status: 401, body: #"{"error":{"message":"Virheellinen token"}}"#))
        await #expect(throws: NetError.http(status: 401, message: "Virheellinen token")) {
            try await client.exchange(provider: .supabase, token: "x", nonce: nil)
        }
    }

    @Test func sendCodeRequestShape() async throws {
        try await SupabaseAuthClient(config: cfg, session: session()).sendCode(email: "a@b.fi")
        let req = try #require(Stub.captured)
        #expect(req.url?.absoluteString == "https://x.supabase.co/auth/v1/otp")
        #expect(req.value(forHTTPHeaderField: "apikey") == "anon")
        let body = try #require(Stub.body)
        let obj = try #require(JSONSerialization.jsonObject(with: body) as? [String: Any])
        #expect(obj["email"] as? String == "a@b.fi" && obj["create_user"] as? Bool == true)
    }

    @Test func verifyCodeReturnsAccessToken() async throws {
        let token = try await SupabaseAuthClient(config: cfg, session: session(body: #"{"access_token":"jwt"}"#)).verifyCode(email: "a@b.fi", code: "123456")
        #expect(token == "jwt")
        let req = try #require(Stub.captured)
        #expect(req.url?.path == "/auth/v1/verify")
        let body = try #require(Stub.body)
        let obj = try #require(JSONSerialization.jsonObject(with: body) as? [String: String])
        #expect(obj == ["type": "email", "email": "a@b.fi", "token": "123456"])
    }

    @Test func verifyErrors() async {
        await #expect(throws: NetError.http(status: 403, message: NetText.string("Koodi on virheellinen tai vanhentunut."))) {
            try await SupabaseAuthClient(config: cfg, session: session(status: 403)).verifyCode(email: "a", code: "1")
        }
        await #expect(throws: NetError.invalidResponse) {
            try await SupabaseAuthClient(config: cfg, session: session(body: "{}")).verifyCode(email: "a", code: "1")
        }
    }

    @Test func configFromInfoDictionary() {
        #expect(AuthConfig(info: nil) == .disabled)
        #expect(AuthConfig(info: ["KorttipeliSupabaseURL": "$(KORTTIPELI_SUPABASE_URL)", "KorttipeliSupabaseAnonKey": "k"]).supabase == nil)
        #expect(AuthConfig(info: ["KorttipeliSupabaseURL": "", "KorttipeliSupabaseAnonKey": ""]).supabase == nil)
        let on = AuthConfig(info: ["KorttipeliAppleSignIn": true, "KorttipeliSupabaseURL": "https://x.supabase.co", "KorttipeliSupabaseAnonKey": "k"])
        #expect(on.appleSignIn && on.supabase?.url.absoluteString == "https://x.supabase.co")
        #expect(AuthConfig(info: ["KorttipeliAppleSignIn": "YES"]).appleSignIn)
        #expect(!AuthConfig(info: ["KorttipeliAppleSignIn": "$(X)"]).appleSignIn)
    }
}
