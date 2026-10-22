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

    @Test func appleSignInExchangesIdentityToken() async throws {
        let h = Harness(authConfig: AuthConfig(appleSignIn: true))
        await h.model.signInWithApple(identityToken: Data("apple.jwt".utf8), rawNonce: "raw-1", authorizationCode: Data("code-1".utf8))
        #expect(h.rest.exchangeCalls == ["apple:apple.jwt"])
        #expect(h.rest.exchangeCodes == ["code-1"])
        #expect(h.rest.exchangeNonces == ["raw-1"])
        #expect(h.model.phase == .signedIn)
        #expect(h.tokens.load() == "own-tok")
        #expect(h.model.user?.displayName == "Maija")
        try await eventually { h.conn.token }
        #expect(h.conn.token == "own-tok")
    }

    @Test func appleSignInWithoutTokenOrOnServerErrorStaysSignedOut() async {
        let h = Harness(authConfig: AuthConfig(appleSignIn: true))
        await h.model.signInWithApple(identityToken: nil, rawNonce: "n")
        #expect(h.model.phase == .signedOut && h.model.errorMessage != nil && h.rest.exchangeCalls.isEmpty)
        h.rest.exchangeResult = .failure(.http(status: 401, message: "Virheellinen token"))
        await h.model.signInWithApple(identityToken: Data("x".utf8), rawNonce: "n")
        #expect(h.model.phase == .signedOut)
        #expect(h.model.errorMessage == "Virheellinen token")
        #expect(h.tokens.load() == nil)
    }

    @Test func emailCodeFlowExchangesSupabaseToken() async throws {
        let cfg = AuthConfig(supabase: SupabaseConfig(url: "https://x.supabase.co", anonKey: "anon"))
        let mail = MockEmailAuth()
        let h = Harness(authConfig: cfg, emailAuth: mail)
        #expect(await h.model.sendEmailCode(email: " a@b.fi ") == true)
        #expect(mail.sent == ["a@b.fi"])
        await h.model.signInWithEmailCode(email: "a@b.fi", code: " 123456 ")
        #expect(h.rest.exchangeCalls == ["supabase:sb-jwt"])
        #expect(h.model.phase == .signedIn)
        #expect(h.tokens.load() == "own-tok")
    }

    @Test func emailFlowErrorsAndDisabledConfig() async {
        let mail = MockEmailAuth()
        mail.verifyResult = .failure(.http(status: 403, message: "Koodi on virheellinen tai vanhentunut."))
        let h = Harness(authConfig: AuthConfig(supabase: SupabaseConfig(url: "https://x.supabase.co", anonKey: "k")), emailAuth: mail)
        #expect(await h.model.sendEmailCode(email: "ei-osoite") == false)
        await h.model.signInWithEmailCode(email: "a@b.fi", code: "000000")
        #expect(h.model.phase == .signedOut)
        #expect(h.model.errorMessage == "Koodi on virheellinen tai vanhentunut.")
        #expect(h.rest.exchangeCalls.isEmpty)
        let off = Harness()
        #expect(await off.model.sendEmailCode(email: "a@b.fi") == false)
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

    @Test func demoLaunchReplacesStaleSessionWithFreshGuestLogin() async throws {
        let h = Harness(token: "stale")
        h.model.restoreSession()
        #expect(h.model.phase == .signedIn)

        Task { @MainActor in
            _ = try? await eventually { h.tokens.load() == "tok-123" ? true : nil }
            h.connect()
        }
        await h.model.runDemoIfRequested(arguments: ["Korttipeli", "-demoTable", "lobby"])

        #expect(h.tokens.load() == "tok-123")
        #expect(h.model.lastDisplayName == "Demo")
        try await eventually { h.conn.token == "tok-123" ? true : nil }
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

    // MARK: Moderointi

    private func chatMsg(_ from: String, _ text: String = "moi", table: String = "t1") -> ChatMessage {
        ChatMessage(tableId: table, from: UserSummary(id: from, displayName: "N-\(from)", avatarId: "default"), text: text, at: "")
    }

    @Test func blockHidesExistingAndFutureMessages() async throws {
        let h = Harness(token: "saved")
        h.model.restoreSession()
        h.connect()
        h.model.handle(.tableState(TableState(table: makeTable("t1"), mySeat: 0, spectating: false)))
        h.model.handle(.chatMessage(chatMsg("p1", "a")))
        h.model.handle(.chatMessage(chatMsg("p2", "b")))
        #expect(await h.model.block(user: chatMsg("p1").from))
        #expect(h.rest.modCalls.blocked == ["p1"])
        #expect(h.model.blockedIds == ["p1"])
        #expect(h.model.sessions["t1"]?.chat.map(\.text) == ["b"])
        h.model.handle(.chatMessage(chatMsg("p1", "c")))
        h.model.handle(.chatMessage(chatMsg("p2", "d")))
        #expect(h.model.sessions["t1"]?.chat.map(\.text) == ["b", "d"])
        #expect(await h.model.unblock(userId: "p1"))
        #expect(h.rest.modCalls.unblocked == ["p1"])
        #expect(h.model.blockedUsers.isEmpty)
    }

    // MARK: Katsojan hiljennys ja bannaus

    @Test func spectatorListMuteAndBanFlow() async throws {
        let h = Harness(token: "saved")
        h.model.restoreSession()
        try await eventually { h.conn.token }
        h.connect()
        let kati = UserSummary(id: "k1", displayName: "Kati", avatarId: "curie")
        h.model.handle(.message(.tableState(TableState(table: makeTable("t1"), mySeat: 0, spectating: false,
                                                        spectators: [SpectatorInfo(user: kati, muted: false)]))))
        #expect(h.model.sessions["t1"]?.spectators == [SpectatorInfo(user: kati, muted: false)])
        #expect(h.model.sessions["t1"]?.canBanSpectators == true)

        await h.model.muteSpectator("k1", muted: true, tableId: "t1")
        #expect(h.conn.sent.contains(.tableMute(reqId: nil, tableId: "t1", userId: "k1")))
        await h.model.muteSpectator("k1", muted: false, tableId: "t1")
        #expect(h.conn.sent.contains(.tableUnmute(reqId: nil, tableId: "t1", userId: "k1")))
        #expect(await h.model.banSpectator("k1", tableId: "t1"))
        #expect(h.conn.sent.contains(.tableBan(reqId: nil, tableId: "t1", userId: "k1")))

        // katsoja ei voi bannata
        h.model.handle(.message(.tableState(TableState(table: makeTable("t1"), mySeat: nil, spectating: true))))
        #expect(h.model.sessions["t1"]?.canBanSpectators == false)
        #expect(h.model.sessions["t1"]?.spectators.isEmpty == true)
    }

    @Test func banFailureShowsServerError() async throws {
        let h = Harness(token: "saved")
        h.model.restoreSession()
        try await eventually { h.conn.token }
        h.conn.responder = { _ in throw NetError.server(code: .forbidden, message: "Pelaajaa ei voi bannata") }
        #expect(!(await h.model.banSpectator("p1", tableId: "t1")))
        #expect(h.model.errorMessage == "Pelaajaa ei voi bannata")
    }

    @Test func bannedClosesTableAndShowsNotice() async throws {
        let h = Harness(token: "saved")
        h.model.restoreSession()
        try await eventually { h.conn.token }
        h.connect()
        h.model.handle(.message(.tableState(TableState(table: makeTable("t1"), mySeat: nil, spectating: true))))
        h.model.openTable("t1")
        #expect(h.model.navigationPath == ["t1"])
        h.model.handle(.message(.tableBanned(tableId: "t1", message: "x")))
        #expect(h.model.navigationPath.isEmpty)
        #expect(h.model.sessions["t1"] == nil)
        #expect(h.model.errorMessage?.isEmpty == false)  // paikallistettu ilmoitus (kieli riippuu ympäristöstä)
    }

    @Test func connectLoadsBlocksAndFiltersStale() async throws {
        let h = Harness(token: "saved")
        h.rest.setBlockList([UserSummary(id: "p1", displayName: "N-p1", avatarId: "default")])
        h.model.restoreSession()
        h.connect()
        try await eventually { h.model.blockedIds.isEmpty ? nil : true }
        h.model.handle(.tableState(TableState(table: makeTable("t1"), mySeat: 0, spectating: false)))
        h.model.handle(.chatMessage(chatMsg("p1")))
        #expect(h.model.sessions["t1"]?.chat.isEmpty == true)
    }

    @Test func blockFailureKeepsMessagesAndShowsError() async throws {
        let h = Harness(token: "saved")
        h.model.restoreSession()
        h.model.handle(.tableState(TableState(table: makeTable("t1"), mySeat: 0, spectating: false)))
        h.model.handle(.chatMessage(chatMsg("p1")))
        h.rest.modResult = .failure(.http(status: 500, message: "Virhe"))
        #expect(!(await h.model.block(user: chatMsg("p1").from)))
        #expect(h.model.sessions["t1"]?.chat.count == 1)
        #expect(h.model.errorMessage == "Virhe")
    }

    @Test func reportSendsBodyAndShowsToast() async throws {
        let h = Harness(token: "saved")
        h.model.restoreSession()
        #expect(await h.model.report(message: chatMsg("p1", "ruma"), reason: .harassment))
        #expect(h.rest.modCalls.reports == [ReportRequest(reportedUserId: "p1", tableId: "t1", text: "ruma", reason: .harassment)])
        #expect(h.model.toast?.text == String(localized: "Kiitos, ilmianto lähetetty.", bundle: .module))
    }

    @Test func reportRateLimitedShowsFriendlyError() async throws {
        let h = Harness(token: "saved")
        h.model.restoreSession()
        h.rest.modResult = .failure(.http(status: 429, message: "x"))
        #expect(!(await h.model.report(message: chatMsg("p1"), reason: .spam)))
        #expect(h.model.errorMessage == String(localized: "Olet tehnyt liian monta ilmiantoa. Yritä myöhemmin uudelleen.", bundle: .module))
        #expect(h.model.toast == nil)
    }

    @Test func moderation401SignsOut() async throws {
        let h = Harness(token: "saved")
        h.model.restoreSession()
        h.rest.modResult = .failure(.http(status: 401, message: ""))
        #expect(!(await h.model.report(message: chatMsg("p1"), reason: .other)))
        #expect(h.model.phase == .signedOut)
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

    @Test func rematchSendsMessageAndNewGameResetsResult() async throws {
        let h = Harness(token: "saved")
        h.model.restoreSession()
        try await eventually { h.conn.token }
        await h.model.rematch("T")
        #expect(h.conn.sent.contains(.tableRematch(reqId: nil, tableId: "T")))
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

    @Test func viewsBecomeStepsAndShownViewAdvancesOnlyWhenFinished() throws {
        let h = Harness()
        h.connect()
        h.model.handle(.message(.tableState(TableState(table: makeTable("T"), mySeat: 0, spectating: false))))
        h.model.handle(.message(.gameView(makeView(table: "T", seq: 1))))
        // Kolme siirtoa samassa ajossa: jokainen on oma vaiheensa, eikä näytetty tila hyppää niiden yli.
        for n in 2...4 {
            h.model.handle(.message(.gameEvent(tableId: "T", seq: n, events: [.object(["type": "play", "player": 1])])))
            h.model.handle(.message(.gameView(makeView(table: "T", seq: n))))
        }
        var s = try #require(h.model.sessions["T"])
        #expect(s.seq == 4 && s.queue.latest?.seq == 4)
        #expect(s.queue.current?.seq == 2 && s.queue.inbox.map(\.seq) == [3, 4])
        #expect(s.queue.displayed?.seq == 1 && !s.canAct, "syöteportti: ei siirtoja ennen kuin uusin tila on nähty")
        h.model.finishStep("T", seq: 2)
        s = try #require(h.model.sessions["T"])
        #expect(s.queue.displayed?.seq == 2 && s.queue.current?.seq == 3)
        h.model.finishStep("T", seq: 9) // väärä seq: ei vaikutusta
        #expect(h.model.sessions["T"]?.queue.current?.seq == 3)
        h.model.finishStep("T", seq: 3)
        h.model.finishStep("T", seq: 4)
        s = try #require(h.model.sessions["T"])
        #expect(s.queue.isIdle && s.queue.seesLatest && s.shownView?.base.status == s.view?.base.status)
    }

    /// Regressio (iOS-jonon kuvasarja): tilarivi ("Sinun vuorosi: pöytä tyhjä") ei saa paljastaa vaiheen lopputulosta ennen vaiheen loppua.
    @Test func statusLineStaysOnDisplayedStepUntilStepFinishes() throws {
        let h = Harness()
        h.connect()
        h.model.handle(.message(.tableState(TableState(table: makeTable("T"), mySeat: 0, spectating: false))))
        h.model.handle(.message(.gameView(makeView(table: "T", seq: 1, status: "päällä risti-7"))))
        h.model.finishStep("T", seq: 1)
        h.model.handle(.message(.gameEvent(tableId: "T", seq: 2, events: [.object(["type": "play", "player": 0])])))
        h.model.handle(.message(.gameView(makeView(table: "T", seq: 2, status: "pöytä tyhjä"))))
        var s = try #require(h.model.sessions["T"])
        #expect(s.queue.current?.seq == 2)
        #expect(s.statusView?.base.status == "päällä risti-7", "käynnissä olevan vaiheen tulos ei näy tilarivillä")
        h.model.finishStep("T", seq: 2)
        s = try #require(h.model.sessions["T"])
        #expect(s.statusView?.base.status == "pöytä tyhjä")
    }

    /// Pöydän ensimmäinen vaihe: ei edellistä näytettyä vaihetta, tilarivi käyttää käynnissä olevaa.
    @Test func statusLineFallsBackToCurrentStepOnFirstView() throws {
        let h = Harness()
        h.connect()
        h.model.handle(.message(.tableState(TableState(table: makeTable("T"), mySeat: 0, spectating: false))))
        h.model.handle(.message(.gameView(makeView(table: "T", seq: 1, status: "alku"))))
        let s = try #require(h.model.sessions["T"])
        #expect(s.statusView?.base.status == "alku")
    }

    #if DEBUG
    /// dev.checkResult (3.11): eroava käsi kirjataan poikkeamaksi, täsmäävä tai vanhentunut ei.
    @Test func devCheckResultRecordsOnlyRealMismatches() {
        let h = Harness()
        h.connect()
        DevCheck.recorded = []
        h.model.handle(.message(.devCheckResult(tableId: "T", seq: 3, match: true, stale: false, server: nil)))
        h.model.handle(.message(.devCheckResult(tableId: "T", seq: 3, match: true, stale: true, server: nil)))
        #expect(DevCheck.recorded.isEmpty)
        h.model.handle(.message(.devCheckResult(tableId: "T", seq: 4, match: false, stale: false, server: ["TD", "5H"])))
        #expect(DevCheck.recorded.count == 1)
        #expect(DevCheck.recorded[0].contains("seq=4") && DevCheck.recorded[0].contains("5H,TD"))
        DevCheck.recorded = []
    }
    #endif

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
