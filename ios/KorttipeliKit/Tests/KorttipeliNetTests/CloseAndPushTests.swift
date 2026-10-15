import Foundation
import Testing
import KorttipeliCore
@testable import KorttipeliNet

@Suite("Sulkukoodit ja push-rekisteröinti", .serialized)
struct CloseAndPushTests {
    let endpoint = ServerEndpoint("ws://localhost:8080")!

    private func run(failWith error: any Error) async throws -> (states: [ConnectionState], closed: [CloseReason], hub: MockTransportHub) {
        let hub = MockTransportHub()
        let client = WebSocketClient(endpoint: endpoint, transportFactory: hub.factory, backoff: Backoff(base: 0.5, factor: 2, maximum: 4),
                                     pingInterval: 1000, requestTimeout: 2000, sleep: DelayLog().sleeper)
        let events = EventCollector(client.events)
        await client.start(token: "tok")
        let t = try await hub.transport(0)
        try await eventually { await events.states.contains(.connected) ? true : nil }
        t.fail(error)
        let closed: [CloseReason] = try await eventually {
            let c = await events.events.compactMap { e -> CloseReason? in if case .closed(let r) = e { r } else { nil } }
            return c.isEmpty ? nil : c
        }
        try await Task.sleep(for: .milliseconds(50))   // varmista ettei uutta yritystä tule
        let states = await events.states
        await client.stop()
        return (states, closed, hub)
    }

    @Test func close4401StopsAndReportsUnauthorized() async throws {
        let r = try await run(failWith: TransportError.closed(code: 4401, reason: "Sessio ei ole voimassa"))
        #expect(r.closed == [.unauthorized])
        #expect(r.hub.transports.count == 1)
        #expect(r.states.last == .disconnected)
    }

    @Test func close4000DoesNotReconnect() async throws {
        let r = try await run(failWith: TransportError.closed(code: 4000, reason: nil))
        #expect(r.closed == [.replaced])
        #expect(r.hub.transports.count == 1)
    }

    @Test func handshake401IsUnauthorized() async throws {
        let hub = MockTransportHub()
        hub.autoWelcome = false
        let client = WebSocketClient(endpoint: endpoint, transportFactory: hub.factory, backoff: Backoff(),
                                     pingInterval: 1000, requestTimeout: 2000, sleep: DelayLog().sleeper)
        let events = EventCollector(client.events)
        await client.start(token: "bad")
        let t = try await hub.transport(0)
        t.fail(TransportError.unauthorized)
        try await eventually { await events.events.contains { if case .closed(.unauthorized) = $0 { true } else { false } } ? true : nil }
        #expect(hub.transports.count == 1)
        await client.stop()
    }

    @Test func otherCloseStillReconnects() async throws {
        let hub = MockTransportHub()
        let client = WebSocketClient(endpoint: endpoint, transportFactory: hub.factory, backoff: Backoff(base: 0.5, factor: 2, maximum: 4),
                                     pingInterval: 1000, requestTimeout: 2000, sleep: DelayLog().sleeper)
        await client.start(token: "tok")
        try await hub.transport(0).fail(TransportError.closed(code: 4500, reason: nil))
        _ = try await hub.transport(1)
        await client.stop()
    }

    // MARK: REST

    final class StubProtocol: URLProtocol, @unchecked Sendable {
        nonisolated(unsafe) static var captured: URLRequest?
        nonisolated(unsafe) static var body: Data?
        nonisolated(unsafe) static var status = 200
        override class func canInit(with request: URLRequest) -> Bool { true }
        override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
        override func startLoading() {
            Self.captured = request
            if let stream = request.httpBodyStream {
                stream.open()
                var data = Data()
                var buf = [UInt8](repeating: 0, count: 1024)
                while stream.hasBytesAvailable {
                    let n = stream.read(&buf, maxLength: buf.count)
                    if n <= 0 { break }
                    data.append(buf, count: n)
                }
                Self.body = data
            } else { Self.body = request.httpBody }
            let resp = HTTPURLResponse(url: request.url!, statusCode: Self.status, httpVersion: nil, headerFields: nil)!
            client?.urlProtocol(self, didReceive: resp, cacheStoragePolicy: .notAllowed)
            client?.urlProtocol(self, didLoad: Data(#"{"ok":true}"#.utf8))
            client?.urlProtocolDidFinishLoading(self)
        }
        override func stopLoading() {}
    }

    @Test func pushRegisterRequestShape() async throws {
        let cfg = URLSessionConfiguration.ephemeral
        cfg.protocolClasses = [StubProtocol.self]
        StubProtocol.status = 200
        let client = URLSessionRestClient(endpoint: ServerEndpoint("http://localhost:8080")!, session: URLSession(configuration: cfg))
        try await client.registerPush(token: String(repeating: "ab", count: 32), environment: .sandbox, bearer: "sess-1")
        let req = try #require(StubProtocol.captured)
        #expect(req.httpMethod == "POST")
        #expect(req.url?.path == "/push/register")
        #expect(req.value(forHTTPHeaderField: "Authorization") == "Bearer sess-1")
        #expect(req.value(forHTTPHeaderField: "Content-Type") == "application/json")
        let obj = try JSONDecoder().decode([String: String].self, from: try #require(StubProtocol.body))
        #expect(obj == ["platform": "apns", "token": String(repeating: "ab", count: 32), "environment": "sandbox"])
    }

    @Test func pushRegisterSendsLanguage() async throws {
        let cfg = URLSessionConfiguration.ephemeral
        cfg.protocolClasses = [StubProtocol.self]
        StubProtocol.status = 200
        let client = URLSessionRestClient(endpoint: ServerEndpoint("http://localhost:8080")!, session: URLSession(configuration: cfg))
        try await client.registerPush(token: String(repeating: "ab", count: 32), environment: .production, lang: "en", bearer: "sess-1")
        let obj = try JSONDecoder().decode([String: String].self, from: try #require(StubProtocol.body))
        #expect(obj["lang"] == "en" && obj["platform"] == "apns" && obj["environment"] == "production")
    }

    @Test func pushRegister401ThrowsHttpError() async throws {
        let cfg = URLSessionConfiguration.ephemeral
        cfg.protocolClasses = [StubProtocol.self]
        StubProtocol.status = 401
        defer { StubProtocol.status = 200 }
        let client = URLSessionRestClient(endpoint: ServerEndpoint("http://localhost:8080")!, session: URLSession(configuration: cfg))
        await #expect(throws: NetError.http(status: 401, message: "")) {
            try await client.registerPush(token: "ab", environment: .production, bearer: "x")
        }
    }

    @Test func deleteAccountSendsDeleteWithBearer() async throws {
        let cfg = URLSessionConfiguration.ephemeral
        cfg.protocolClasses = [StubProtocol.self]
        StubProtocol.status = 200
        let client = URLSessionRestClient(endpoint: ServerEndpoint("http://localhost:8080")!, session: URLSession(configuration: cfg))
        try await client.deleteAccount(bearer: "sess-1")
        let req = try #require(StubProtocol.captured)
        #expect(req.httpMethod == "DELETE")
        #expect(req.url?.path == "/account")
        #expect(req.value(forHTTPHeaderField: "Authorization") == "Bearer sess-1")
    }

    @Test func reportPostsBodyWithBearer() async throws {
        let cfg = URLSessionConfiguration.ephemeral
        cfg.protocolClasses = [StubProtocol.self]
        StubProtocol.status = 200
        let client = URLSessionRestClient(endpoint: ServerEndpoint("http://localhost:8080")!, session: URLSession(configuration: cfg))
        try await client.report(ReportRequest(reportedUserId: "u2", tableId: "t1", text: "hei", reason: .offensive), bearer: "sess-1")
        let req = try #require(StubProtocol.captured)
        #expect(req.httpMethod == "POST")
        #expect(req.url?.path == "/reports")
        #expect(req.value(forHTTPHeaderField: "Authorization") == "Bearer sess-1")
        let obj = try JSONDecoder().decode([String: String].self, from: try #require(StubProtocol.body))
        #expect(obj == ["reportedUserId": "u2", "tableId": "t1", "text": "hei", "reason": "offensive"])
    }

    @Test func report429ThrowsHttpError() async throws {
        let cfg = URLSessionConfiguration.ephemeral
        cfg.protocolClasses = [StubProtocol.self]
        StubProtocol.status = 429
        defer { StubProtocol.status = 200 }
        let client = URLSessionRestClient(endpoint: ServerEndpoint("http://localhost:8080")!, session: URLSession(configuration: cfg))
        await #expect(throws: NetError.http(status: 429, message: "")) {
            try await client.report(ReportRequest(reportedUserId: "u2", tableId: "t1", text: "x", reason: .spam), bearer: "x")
        }
    }

    @Test func blockUnblockAndListRequests() async throws {
        let cfg = URLSessionConfiguration.ephemeral
        cfg.protocolClasses = [StubProtocol.self]
        StubProtocol.status = 200
        let client = URLSessionRestClient(endpoint: ServerEndpoint("http://localhost:8080")!, session: URLSession(configuration: cfg))
        try await client.block(userId: "u2", bearer: "b")
        var req = try #require(StubProtocol.captured)
        #expect(req.httpMethod == "POST" && req.url?.path == "/blocks")
        #expect(req.value(forHTTPHeaderField: "Authorization") == "Bearer b")
        #expect(try JSONDecoder().decode([String: String].self, from: try #require(StubProtocol.body)) == ["userId": "u2"])
        try await client.unblock(userId: "u2", bearer: "b")
        req = try #require(StubProtocol.captured)
        #expect(req.httpMethod == "DELETE" && req.url?.path == "/blocks/u2")
    }

    @Test func deleteAccount401ThrowsHttpError() async throws {
        let cfg = URLSessionConfiguration.ephemeral
        cfg.protocolClasses = [StubProtocol.self]
        StubProtocol.status = 401
        defer { StubProtocol.status = 200 }
        let client = URLSessionRestClient(endpoint: ServerEndpoint("http://localhost:8080")!, session: URLSession(configuration: cfg))
        await #expect(throws: NetError.http(status: 401, message: "")) {
            try await client.deleteAccount(bearer: "x")
        }
    }
}
