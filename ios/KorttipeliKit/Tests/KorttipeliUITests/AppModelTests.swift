import Foundation
import Testing
import KorttipeliCore
import KorttipeliNet
@testable import KorttipeliUI

@MainActor
@Suite("AppModel")
struct AppModelTests {
    @Test func guestSignInStoresTokenAndConnects() async throws {
        let h = Harness()
        #expect(h.model.phase == .signedOut)
        await h.model.signInAsGuest(displayName: "  Testi ", avatarId: "mozart")
        #expect(h.model.phase == .signedIn)
        #expect(h.model.user?.displayName == "Testi")
        #expect(h.model.user?.avatarId == "mozart")
        #expect(h.tokens.load() == "tok-123")
        #expect(h.model.lastDisplayName == "Testi" && h.model.lastAvatarId == "mozart")
        try await eventually { h.conn.token }
        #expect(h.conn.token == "tok-123")
    }

    @Test func signInFailureShowsFinnishError() async {
        let h = Harness()
        h.rest.result = .failure(.http(status: 400, message: "Nimi puuttuu"))
        await h.model.signInAsGuest(displayName: "x", avatarId: "mozart")
        #expect(h.model.phase == .signedOut)
        #expect(h.model.errorMessage == "Nimi puuttuu")
        #expect(h.tokens.load() == nil)
        await h.model.signInAsGuest(displayName: "   ", avatarId: "mozart")
        #expect(h.model.errorMessage == String(localized: "Anna nimi.", bundle: .module))
    }

    @Test func restoreAndSignOut() async throws {
        let h = Harness(token: "saved")
        h.model.restoreSession()
        #expect(h.model.phase == .signedIn)
        try await eventually { h.conn.token }
        #expect(h.conn.token == "saved")
        h.connect()
        h.model.signOut()
        #expect(h.model.phase == .signedOut)
        #expect(h.tokens.load() == nil)
        #expect(h.model.tables.isEmpty && h.model.games.isEmpty)
        try await eventually { h.conn.stopped ? true : nil }
    }

    @Test func deleteAccountCallsServerAndSignsOut() async throws {
        let h = Harness()
        await h.model.signInAsGuest(displayName: "Testi", avatarId: "mozart")
        #expect(h.model.phase == .signedIn)
        let ok = await h.model.deleteAccount()
        #expect(ok)
        #expect(h.rest.deleteCalls == ["tok-123"])
        #expect(h.model.phase == .signedOut)
        #expect(h.tokens.load() == nil)
        #expect(h.model.lastDisplayName == "")
        #expect(h.model.errorMessage == String(localized: "Tili poistettu.", bundle: .module))
    }

    @Test func deleteAccountFailureKeepsSession() async throws {
        let h = Harness(token: "saved")
        h.model.restoreSession()
        h.rest.deleteResult = .failure(.http(status: 500, message: "Palvelinvirhe"))
        let ok = await h.model.deleteAccount()
        #expect(!ok)
        #expect(h.model.phase == .signedIn)
        #expect(h.tokens.load() == "saved")
        #expect(h.model.errorMessage != nil)
    }

    @Test func deleteAccountWith401SignsOut() async throws {
        let h = Harness(token: "saved")
        h.model.restoreSession()
        h.rest.deleteResult = .failure(.http(status: 401, message: ""))
        #expect(await h.model.deleteAccount())
        #expect(h.model.phase == .signedOut)
        #expect(h.tokens.load() == nil)
    }

    @Test func connectedSubscribesToLobby() async throws {
        let h = Harness(token: "saved")
        h.model.restoreSession()
        try await eventually { h.conn.token }
        h.connect()
        try await eventually { h.conn.sent.contains(.lobbySubscribe(reqId: nil, gameType: nil)) ? true : nil }
        #expect(h.model.isConnected)
        #expect(h.model.games.map(\.id) == ["paskahousu", "kasino"])
        #expect(h.model.user?.id == "u1")
    }

    @Test func lobbySnapshotTableAndRemoval() {
        let h = Harness()
        h.connect()
        h.model.handle(.message(.lobbySnapshot([makeTable("t1", number: 1), makeTable("t2", number: 2)])))
        #expect(Set(h.model.tables.keys) == ["t1", "t2"])

        var changed = makeTable("t1", number: 1, filled: 3, status: .playing, spectators: 2)
        changed.spectatorCount = 2
        h.model.handle(.message(.lobbyTable(changed)))
        #expect(h.model.tables["t1"]?.status == .playing)
        #expect(h.model.tables["t1"]?.spectatorCount == 2)
        #expect(h.model.tables["t1"]?.filledSeats == 3)

        h.model.handle(.message(.lobbyTable(makeTable("t3", game: "kasino", name: "Kasino", number: 3))))
        #expect(h.model.tables.count == 3)

        h.model.handle(.message(.lobbyTableRemoved(tableId: "t2")))
        #expect(Set(h.model.tables.keys) == ["t1", "t3"])
        h.model.handle(.message(.lobbyTableRemoved(tableId: "ei-ole")))
        #expect(h.model.tables.count == 2)

        // uusi snapshot korvaa kaiken (uudelleenyhdistys)
        h.model.handle(.message(.lobbySnapshot([makeTable("t9", number: 9)])))
        #expect(Set(h.model.tables.keys) == ["t9"])
    }

    @Test func groupingAndFilter() {
        let h = Harness()
        h.connect()
        h.model.handle(.message(.lobbySnapshot([
            makeTable("k1", game: "kasino", name: "Kasino", number: 2),
            makeTable("p2", number: 5), makeTable("p1", number: 1),
        ])))
        let groups = h.model.tableGroups
        #expect(groups.map(\.gameType) == ["paskahousu", "kasino"])   // palvelimen pelilistan järjestys
        #expect(groups[0].tables.map(\.id) == ["p1", "p2"])
        h.model.gameFilter = "kasino"
        #expect(h.model.tableGroups.map(\.gameType) == ["kasino"])
        h.model.gameFilter = "ei-peliä"
        #expect(h.model.tableGroups.isEmpty)
    }

    @Test func createJoinSpectateOpenTable() async throws {
        let h = Harness(token: "saved")
        h.model.restoreSession()
        try await eventually { h.conn.token }
        h.connect()
        h.conn.responder = { msg in
            if case .tableCreate = msg { return RequestReply(tableId: "NEW") }
            return RequestReply()
        }
        let req = CreateTableRequest(gameType: "paskahousu", variantConfig: ["hardTwo": true], seats: 3, fillWithBots: true)
        let id = await h.model.createTable(req)
        #expect(id == "NEW")
        #expect(h.model.navigationPath == ["NEW"])
        #expect(h.conn.sent.contains(.tableCreate(reqId: nil, req)))

        await h.model.join("T2")
        #expect(h.model.navigationPath == ["NEW", "T2"])
        await h.model.spectate("T3")
        #expect(h.model.navigationPath == ["NEW", "T2", "T3"])
        #expect(h.conn.sent.contains(.tableSpectate(reqId: nil, tableId: "T3")))

        await h.model.leave("T3")
        #expect(h.model.navigationPath == ["NEW", "T2"])
        #expect(h.model.sessions["T3"] == nil)
    }

    @Test func joinFailureKeepsLobbyAndReportsError() async throws {
        let h = Harness(token: "saved")
        h.model.restoreSession()
        try await eventually { h.conn.token }
        h.conn.responder = { _ in throw NetError.server(code: .tableFull, message: "Pöytä on täynnä") }
        await h.model.join("T")
        #expect(h.model.navigationPath.isEmpty)
        #expect(h.model.errorMessage == "Pöytä on täynnä")
    }

    @Test func gameViewAndMoveUsesSeq() async throws {
        let h = Harness(token: "saved")
        h.model.restoreSession()
        try await eventually { h.conn.token }
        h.connect()
        h.model.handle(.message(.tableState(TableState(table: makeTable("T"), mySeat: 0, spectating: false))))
        let move = LabeledMove(move: .object(["type": "pickUp"]), label: "Nosta pino")
        h.model.handle(.message(.gameView(makeView(table: "T", seq: 7, moves: [move]))))
        let s = try #require(h.model.sessions["T"])
        #expect(s.seq == 7 && s.mySeat == 0 && s.isMyTurn)
        #expect(s.view?.legalMoves == [move])

        await h.model.sendMove(move, tableId: "T")
        #expect(h.conn.lastMove == .gameMove(reqId: nil, tableId: "T", move: .object(["type": "pickUp"]), seq: 7))

        // uusi näkymä päivittää seq:n
        h.model.handle(.message(.gameView(makeView(table: "T", seq: 9))))
        await h.model.sendMove(move, tableId: "T")
        #expect(h.conn.lastMove == .gameMove(reqId: nil, tableId: "T", move: .object(["type": "pickUp"]), seq: 9))
    }

    @Test func staleMoveTriggersResync() async throws {
        let h = Harness(token: "saved")
        h.model.restoreSession()
        try await eventually { h.conn.token }
        h.connect()
        h.model.handle(.message(.gameView(makeView(table: "T", seq: 1))))
        h.conn.responder = { msg in
            if case .gameMove = msg { throw NetError.server(code: .staleMove, message: "Vanhentunut siirto") }
            return RequestReply()
        }
        await h.model.sendMove(LabeledMove(move: .object(["type": "x"]), label: "x"), tableId: "T")
        #expect(h.model.sessions["T"]?.message == "Vanhentunut siirto")
        #expect(h.conn.sent.contains(.gameResync(reqId: nil, tableId: "T")))
    }

    @Test func gameOverAndEvents() {
        let h = Harness()
        h.connect()
        h.model.handle(.message(.gameView(makeView(table: "T", seq: 1))))
        h.model.handle(.message(.gameEvent(tableId: "T", seq: 2, events: [.object(["type": "play"])])))
        #expect(h.model.sessions["T"]?.events.count == 1)
        h.model.handle(.message(.gameOver(tableId: "T", result: GameResult(winners: [0], losers: [1], summary: "Paikka 2 on paskahousu"))))
        #expect(h.model.sessions["T"]?.result?.summary == "Paikka 2 on paskahousu")
    }

    @Test func deepLinkWhenConnectedOpensTableAndResyncs() async throws {
        let h = Harness(token: "saved")
        h.model.restoreSession()
        try await eventually { h.conn.token }
        h.connect()
        #expect(h.model.handle(url: URL(string: "korttipeli://table/abc-123")!))
        #expect(h.model.navigationPath == ["abc-123"])
        try await eventually { h.conn.sent.contains(.gameResync(reqId: nil, tableId: "abc-123")) ? true : nil }
        // sama linkki uudelleen ei kasaa polkua
        #expect(h.model.handle(url: URL(string: "korttipeli://table/abc-123")!))
        #expect(h.model.navigationPath == ["abc-123"])
    }

    @Test func deepLinkBeforeConnectionIsDeferred() async throws {
        let h = Harness(token: "saved")
        #expect(h.model.handle(url: URL(string: "korttipeli://table/xyz")!))   // palauttaa sessionkin
        #expect(h.model.phase == .signedIn)
        #expect(h.model.navigationPath.isEmpty)
        try await eventually { h.conn.token }
        h.connect()
        #expect(h.model.navigationPath == ["xyz"])
    }

    @Test func deepLinkNotSeatedFallsBackToSpectate() async throws {
        let h = Harness(token: "saved")
        h.model.restoreSession()
        try await eventually { h.conn.token }
        h.connect()
        h.conn.responder = { msg in
            if case .gameResync = msg { throw NetError.server(code: .notSeated, message: "Et ole pöydässä") }
            return RequestReply()
        }
        _ = h.model.handle(url: URL(string: "korttipeli://table/zzz")!)
        try await eventually { h.conn.sent.contains(.tableSpectate(reqId: nil, tableId: "zzz")) ? true : nil }
    }

    @Test func invalidDeepLinksRejected() {
        let h = Harness()
        #expect(!h.model.handle(url: URL(string: "https://example.com/table/abc")!))
        #expect(!h.model.handle(url: URL(string: "korttipeli://lobby")!))
        #expect(!h.model.handle(url: URL(string: "korttipeli://table")!))
        #expect(h.model.navigationPath.isEmpty)
    }

    @Test func reconnectResyncsOpenTables() async throws {
        let h = Harness(token: "saved")
        h.model.restoreSession()
        try await eventually { h.conn.token }
        h.connect()
        h.model.openTable("T1")
        h.model.handle(.state(.disconnected))
        #expect(!h.model.isConnected)
        h.model.handle(.state(.connected))
        try await eventually { h.conn.sent.filter { $0 == .gameResync(reqId: nil, tableId: "T1") }.count >= 1 ? true : nil }
    }
}
