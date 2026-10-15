import Foundation
import Testing
import KorttipeliCore
@testable import KorttipeliNet

@Suite("WebSocket-asiakas", .serialized)
struct WebSocketClientTests {
    let endpoint = ServerEndpoint("ws://localhost:8080")!

    private func makeClient(_ hub: MockTransportHub, delays: DelayLog = DelayLog(), pingInterval: TimeInterval = 1000,
                            requestTimeout: TimeInterval = 2000) -> WebSocketClient {
        WebSocketClient(endpoint: endpoint, transportFactory: hub.factory, backoff: Backoff(base: 0.5, factor: 2, maximum: 4),
                        pingInterval: pingInterval, requestTimeout: requestTimeout, sleep: delays.sleeper)
    }

    @Test func connectsAndForwardsWelcome() async throws {
        let hub = MockTransportHub()
        let client = makeClient(hub)
        let events = EventCollector(client.events)
        await client.start(token: "tok")
        let t = try await hub.transport(0)
        #expect(t.url.absoluteString == "ws://localhost:8080/ws")
        #expect(t.authorization == "Bearer tok")
        try await eventually { await events.states.contains(.connected) ? true : nil }
        try await eventually { await events.messages.isEmpty ? nil : true }
        guard case .welcome(let w) = await events.messages[0] else { Issue.record("ei welcome"); return }
        #expect(w.user.displayName == "Testi")
        #expect(await events.states.first == .connecting(attempt: 0))
        await client.stop()
    }

    @Test func requestMatchesReqIdOutOfOrder() async throws {
        let hub = MockTransportHub()
        let client = makeClient(hub)
        let events = EventCollector(client.events)
        await client.start(token: "tok")
        let t = try await hub.transport(0)
        try await eventually { await events.states.contains(.connected) ? true : nil }

        async let a = client.request(.tableJoin(reqId: nil, tableId: "A", seat: nil))
        async let b = client.request(.tableCreate(reqId: nil, CreateTableRequest(gameType: "kasino", variantConfig: [:], seats: 2)))
        let sent = try await eventually { t.sentObjects.count >= 2 ? t.sentObjects : nil }
        let join = try #require(sent.first { $0["type"]?.stringValue == "table.join" })
        let create = try #require(sent.first { $0["type"]?.stringValue == "table.create" })
        let joinId = try #require(join["reqId"]?.stringValue)
        let createId = try #require(create["reqId"]?.stringValue)
        #expect(joinId != createId)
        // vastataan käänteisessä järjestyksessä
        t.push(#"{"type":"ok","reqId":"\#(createId)","tableId":"NEW"}"#)
        t.push(#"{"type":"ok","reqId":"\#(joinId)"}"#)
        let (ra, rb) = try await (a, b)
        #expect(ra == RequestReply(tableId: nil))
        #expect(rb == RequestReply(tableId: "NEW"))
        // ok-vastauksia ei välitetä tapahtumina
        #expect(await events.messages.allSatisfy { if case .ok = $0 { false } else { true } })
        await client.stop()
    }

    @Test func serverErrorFailsRequest() async throws {
        let hub = MockTransportHub()
        let client = makeClient(hub)
        let events = EventCollector(client.events)
        await client.start(token: "tok")
        let t = try await hub.transport(0)
        try await eventually { await events.states.contains(.connected) ? true : nil }
        async let r = client.request(.tableJoin(reqId: nil, tableId: "T", seat: nil))
        let sent = try await eventually { t.sentObjects.first }
        let id = try #require(sent["reqId"]?.stringValue)
        t.push(#"{"type":"error","reqId":"\#(id)","code":"table_full","message":"Pöytä on täynnä"}"#)
        do {
            _ = try await r
            Issue.record("olisi pitänyt heittää")
        } catch let e as NetError {
            #expect(e == .server(code: .tableFull, message: "Pöytä on täynnä"))
        }
        // rakenteinen viesti kulkee mukana
        async let r2 = client.request(.tableJoin(reqId: nil, tableId: "T", seat: nil))
        let sent2 = try await eventually { t.sentObjects.dropFirst().first }
        let id2 = try #require(sent2["reqId"]?.stringValue)
        t.push(#"{"type":"error","reqId":"\#(id2)","code":"not_found","message":"Pöytää ei löydy","msg":{"key":"srv.table.notFound"}}"#)
        do {
            _ = try await r2
            Issue.record("olisi pitänyt heittää")
        } catch let e as NetError {
            #expect(e == .server(code: .notFound, message: "Pöytää ei löydy", msg: Msg(key: "srv.table.notFound")))
        }
        // reqId:tön virhe tulee tapahtumana
        t.push(#"{"type":"error","code":"rate_limited","message":"Hitaammin"}"#)
        try await eventually { await events.messages.contains(.error(reqId: nil, code: .rateLimited, message: "Hitaammin")) ? true : nil }
        await client.stop()
    }

    @Test func requestTimesOut() async throws {
        let hub = MockTransportHub()
        let client = WebSocketClient(endpoint: endpoint, transportFactory: hub.factory, pingInterval: 1000, requestTimeout: 0.05)
        let events = EventCollector(client.events)
        await client.start(token: "tok")
        try await eventually { await events.states.contains(.connected) ? true : nil }
        do {
            _ = try await client.request(.gameResync(reqId: nil, tableId: "T"))
            Issue.record("olisi pitänyt aikakatkaista")
        } catch {
            #expect(error as? NetError == .timeout)
        }
        await client.stop()
    }

    @Test func requestWhenDisconnectedThrows() async throws {
        let client = makeClient(MockTransportHub())
        do {
            _ = try await client.request(.ping(reqId: nil))
            Issue.record("olisi pitänyt heittää")
        } catch {
            #expect(error as? NetError == .notConnected)
        }
    }

    @Test func reconnectsWithExponentialBackoffAndResets() async throws {
        let hub = MockTransportHub()
        hub.autoWelcome = false
        let delays = DelayLog()
        let client = makeClient(hub, delays: delays)
        let events = EventCollector(client.events)
        await client.start(token: "tok")
        // kolme epäonnistunutta yhteyttä ennen welcomea
        for i in 0..<3 { try await hub.transport(i).fail() }
        _ = try await hub.transport(3)
        #expect(delays.values.prefix(3) == [0.5, 1, 2])
        // neljäs onnistuu → attempt nollautuu
        hub.transports[3].push(welcomeJSON)
        try await eventually { await events.states.contains(.connected) ? true : nil }
        hub.transports[3].fail()
        _ = try await hub.transport(4)
        #expect(delays.values.count >= 4 && delays.values[3] == 0.5)
        let states = await events.states
        #expect(states.contains(.connecting(attempt: 3)))
        #expect(states.contains(.disconnected))
        await client.stop()
    }

    @Test func pendingRequestsFailOnDisconnect() async throws {
        let hub = MockTransportHub()
        let client = makeClient(hub)
        let events = EventCollector(client.events)
        await client.start(token: "tok")
        let t = try await hub.transport(0)
        try await eventually { await events.states.contains(.connected) ? true : nil }
        async let r = client.request(.tableStart(reqId: nil, tableId: "T"))
        _ = try await eventually { t.sentObjects.first }
        t.fail()
        do {
            _ = try await r
            Issue.record("olisi pitänyt heittää")
        } catch {
            #expect(error as? NetError == .disconnected)
        }
        await client.stop()
    }

    @Test func ignoresGarbageAndSurfacesUnknownTypes() async throws {
        let hub = MockTransportHub()
        let client = makeClient(hub)
        let events = EventCollector(client.events)
        await client.start(token: "tok")
        let t = try await hub.transport(0)
        try await eventually { await events.states.contains(.connected) ? true : nil }
        t.push("ei jsonia")
        t.push(#"{"type":"tulevaisuus.viesti","a":1}"#)
        t.push(#"{"type":"lobby.tableRemoved","tableId":"x"}"#)
        try await eventually { await events.messages.contains(.lobbyTableRemoved(tableId: "x")) ? true : nil }
        let msgs = await events.messages
        #expect(msgs.contains(.unknown(type: "tulevaisuus.viesti")))
        await client.stop()
    }

    @Test func sendsPeriodicPing() async throws {
        let hub = MockTransportHub()
        let client = WebSocketClient(endpoint: endpoint, transportFactory: hub.factory, pingInterval: 0.02, requestTimeout: 5)
        let events = EventCollector(client.events)
        await client.start(token: "tok")
        let t = try await hub.transport(0)
        try await eventually { await events.states.contains(.connected) ? true : nil }
        try await eventually { t.sentObjects.contains { $0["type"]?.stringValue == "ping" } ? true : nil }
        // pong ei näy tapahtumina
        t.push(#"{"type":"pong"}"#)
        try await Task.sleep(for: .milliseconds(30))
        #expect(await events.messages.allSatisfy { $0 != .pong })
        await client.stop()
    }
}

@Suite("Osoite ja viive")
struct EndpointTests {
    @Test func endpointForms() throws {
        let ws = try #require(ServerEndpoint("ws://localhost:8080"))
        #expect(ws.restBase.absoluteString == "http://localhost:8080")
        #expect(ws.restURL("auth/guest").absoluteString == "http://localhost:8080/auth/guest")
        #expect(ws.restURL("tables", query: [URLQueryItem(name: "gameType", value: "kasino")]).absoluteString == "http://localhost:8080/tables?gameType=kasino")
        let req = ws.webSocketRequest(token: "a.b_c-d")
        #expect(req.url?.absoluteString == "ws://localhost:8080/ws")
        #expect(req.value(forHTTPHeaderField: "Authorization") == "Bearer a.b_c-d")

        let wss = try #require(ServerEndpoint("  wss://peli.example.fi/ "))
        #expect(wss.restBase.absoluteString == "https://peli.example.fi")
        #expect(wss.webSocketURL.absoluteString == "wss://peli.example.fi/ws")

        let http = try #require(ServerEndpoint("http://192.168.1.5:9000"))
        #expect(http.webSocketURL.absoluteString == "ws://192.168.1.5:9000/ws")
        let bare = try #require(ServerEndpoint("localhost:8787"))
        #expect(bare.restBase.absoluteString == "http://localhost:8787")
        #expect(ServerEndpoint("") == nil)
        #expect(ServerEndpoint("ftp://x") == nil)
    }

    @Test func backoffCurve() {
        let b = Backoff(base: 0.5, factor: 2, maximum: 30)
        #expect((0..<9).map { b.delay(attempt: $0) } == [0.5, 1, 2, 4, 8, 16, 30, 30, 30])
    }
}
