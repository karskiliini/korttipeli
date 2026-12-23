import Foundation
import Observation
import KorttipeliCore
import KorttipeliNet
import os

public enum AuthPhase: Equatable, Sendable {
    case signedOut
    case signedIn
}

public enum DefaultsKey {
    public static let serverURL = "serverURL"
    public static let displayName = "lastDisplayName"
    public static let avatarId = "lastAvatarId"
    /// Ilmoituslupa on jo kysytty (kysytään vasta ensimmäiseen pöytään liittyessä).
    public static let pushPrompted = "pushPrompted"
}

/// Sovelluksen tila: kirjautuminen, lobby ja avatut pöydät.
@MainActor
@Observable
public final class AppModel {
    // MARK: Tila
    public private(set) var phase: AuthPhase = .signedOut
    public private(set) var user: UserSummary?
    public private(set) var games: [GameInfo] = []
    public private(set) var tables: [String: TableSummary] = [:]
    public private(set) var connection: ConnectionState = .disconnected
    public private(set) var sessions: [String: TableSession] = [:]
    public private(set) var isBusy = false
    /// Näytettävä virheilmoitus (suomeksi).
    public var errorMessage: String?
    /// NavigationStack-polku: avattujen pöytien id:t.
    public var navigationPath: [String] = []
    /// Lobbyn peli­suodatin (nil = kaikki).
    public var gameFilter: String?
    public var showingCreateTable = false
    /// Näkyvillä oleva toast (table.notice).
    public private(set) var toast: Toast?
    private var toastCounter = 0
    /// Estetyt käyttäjät (GET /blocks); niiden chat-viestit piilotetaan.
    public private(set) var blockedUsers: [UserSummary] = []
    public var blockedIds: Set<String> { Set(blockedUsers.map(\.id)) }
    /// APNs-laitetoken heksana (kun saatu).
    public private(set) var pushDeviceToken: String?

    public var serverURLString: String {
        didSet { defaults.set(serverURLString, forKey: DefaultsKey.serverURL) }
    }

    // MARK: Riippuvuudet
    private let restFactory: @Sendable (ServerEndpoint) -> any RestAPI
    private let connectionFactory: @Sendable (ServerEndpoint) -> any GameConnection
    /// Käytössä olevat ulkoiset kirjautumistavat (Info.plist); oletus vain vieras.
    public let authConfig: AuthConfig
    private let emailAuthFactory: @Sendable (SupabaseConfig) -> any EmailAuthAPI
    private let tokenStore: any TokenStore
    private let defaults: UserDefaults
    private var connectionHandle: (any GameConnection)?
    private var eventTask: Task<Void, Never>?
    private var pendingDeepLink: String?
    private let push: any PushPlatform
    /// Viimeksi palvelimelle rekisteröity "laitetoken|sessiotoken" (ei toisteta turhaan).
    private var registeredPushKey: String?

    public init(
        restFactory: @escaping @Sendable (ServerEndpoint) -> any RestAPI = { URLSessionRestClient(endpoint: $0) },
        connectionFactory: @escaping @Sendable (ServerEndpoint) -> any GameConnection = { WebSocketClient(endpoint: $0) },
        tokenStore: any TokenStore = KeychainTokenStore(),
        defaults: UserDefaults = .standard,
        push: any PushPlatform = SystemPushPlatform(),
        authConfig: AuthConfig = .current,
        emailAuthFactory: @escaping @Sendable (SupabaseConfig) -> any EmailAuthAPI = { SupabaseAuthClient(config: $0) }
    ) {
        self.authConfig = authConfig
        self.emailAuthFactory = emailAuthFactory
        self.push = push
        self.restFactory = restFactory
        self.connectionFactory = connectionFactory
        self.tokenStore = tokenStore
        self.defaults = defaults
        self.serverURLString = defaults.string(forKey: DefaultsKey.serverURL) ?? ServerEndpoint.defaultString
    }

    // MARK: Johdetut

    public var isConnected: Bool { connection == .connected }
    public var lastDisplayName: String { defaults.string(forKey: DefaultsKey.displayName) ?? "" }
    public var lastAvatarId: String { defaults.string(forKey: DefaultsKey.avatarId) ?? Avatar.defaultAvatar.id }

    public var tableGroups: [TableGroup] {
        LobbyLayout.group(tables: Array(tables.values), games: games, filter: gameFilter, english: EventLoc.current.isEnglish)
    }

    public func game(_ id: String) -> GameInfo? { games.first { $0.id == id } }

    /// Pelin näyttönimi nykyisellä kielellä; tuntemattomalle pelille pöydän (suomenkielinen) nimi.
    func gameName(_ id: String, fallback: String) -> String {
        game(id)?.displayName(english: EventLoc.current.isEnglish) ?? fallback
    }

    private func endpoint() -> ServerEndpoint? { ServerEndpoint(serverURLString) }

    // MARK: Kirjautuminen

    /// Palauttaa tallennetun session käynnistyksessä.
    public func restoreSession() {
        guard phase == .signedOut, let token = tokenStore.load() else { return }
        guard let ep = endpoint() else { return }
        phase = .signedIn
        connect(endpoint: ep, token: token)
    }

    public func signInAsGuest(displayName: String, avatarId: String) async {
        let name = displayName.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !name.isEmpty else { errorMessage = String(localized: "Anna nimi.", bundle: .module); return }
        guard let ep = endpoint() else { errorMessage = NetError.badURL.errorDescription; return }
        isBusy = true
        defer { isBusy = false }
        do {
            let auth = try await restFactory(ep).guestLogin(displayName: name, avatarId: avatarId)
            tokenStore.save(auth.token)
            defaults.set(name, forKey: DefaultsKey.displayName)
            defaults.set(avatarId, forKey: DefaultsKey.avatarId)
            user = auth.user
            errorMessage = nil
            phase = .signedIn
            connect(endpoint: ep, token: auth.token)
        } catch {
            errorMessage = Self.describe(error, fallback: String(localized: "Kirjautuminen epäonnistui.", bundle: .module))
        }
    }

    /// Sign in with Apple: `identityToken` (JWT UTF-8-tavuina) vaihdetaan omaksi sessioksi.
    /// `authorizationCode` (UTF-8) lähetetään palvelimelle, jotta tilin poisto voi mitätöidä Apple-tunnuksen.
    /// `rawNonce` on pyynnössä (hashattuna) lähetetyn nonce-arvon alkuperäinen muoto; palvelin vertaa sitä tokenin `nonce`-claimiin.
    public func signInWithApple(identityToken: Data?, rawNonce: String?, authorizationCode: Data? = nil) async {
        guard let identityToken, let rawNonce, !rawNonce.isEmpty, let token = String(data: identityToken, encoding: .utf8), !token.isEmpty else {
            errorMessage = String(localized: "Apple-kirjautuminen epäonnistui.", bundle: .module)
            return
        }
        let code = authorizationCode.flatMap { String(data: $0, encoding: .utf8) }.flatMap { $0.isEmpty ? nil : $0 }
        await signInExternal(.apple, token: token, nonce: rawNonce, authorizationCode: code)
    }

    /// Lähettää kertakäyttökoodin sähköpostiin. Palauttaa true kun koodi on lähetetty.
    public func sendEmailCode(email: String) async -> Bool {
        guard let cfg = authConfig.supabase else { return false }
        let address = email.trimmingCharacters(in: .whitespacesAndNewlines)
        guard address.contains("@") else { errorMessage = String(localized: "Anna sähköpostiosoite.", bundle: .module); return false }
        isBusy = true
        defer { isBusy = false }
        do {
            try await emailAuthFactory(cfg).sendCode(email: address)
            errorMessage = nil
            return true
        } catch {
            errorMessage = Self.describe(error, fallback: String(localized: "Koodin lähetys epäonnistui.", bundle: .module))
            return false
        }
    }

    /// Tarkistaa sähköpostikoodin ja kirjautuu (Supabase access_token → /auth/exchange).
    public func signInWithEmailCode(email: String, code: String) async {
        guard let cfg = authConfig.supabase else { return }
        isBusy = true
        do {
            let token = try await emailAuthFactory(cfg).verifyCode(
                email: email.trimmingCharacters(in: .whitespacesAndNewlines),
                code: code.trimmingCharacters(in: .whitespacesAndNewlines))
            isBusy = false
            await signInExternal(.supabase, token: token, nonce: nil)
        } catch {
            isBusy = false
            errorMessage = Self.describe(error, fallback: String(localized: "Kirjautuminen epäonnistui.", bundle: .module))
        }
    }

    private func signInExternal(_ provider: ExternalProvider, token: String, nonce: String?, authorizationCode: String? = nil) async {
        guard let ep = endpoint() else { errorMessage = NetError.badURL.errorDescription; return }
        isBusy = true
        defer { isBusy = false }
        do {
            let auth = try await restFactory(ep).exchange(provider: provider, token: token, nonce: nonce, authorizationCode: authorizationCode)
            tokenStore.save(auth.token)
            defaults.set(auth.user.displayName, forKey: DefaultsKey.displayName)
            defaults.set(auth.user.avatarId, forKey: DefaultsKey.avatarId)
            user = auth.user
            errorMessage = nil
            phase = .signedIn
            connect(endpoint: ep, token: auth.token)
        } catch {
            errorMessage = Self.describe(error, fallback: String(localized: "Kirjautuminen epäonnistui.", bundle: .module))
        }
    }

    public func signOut() {
        let conn = connectionHandle
        eventTask?.cancel()
        eventTask = nil
        connectionHandle = nil
        Task { await conn?.stop() }
        tokenStore.clear()
        phase = .signedOut
        user = nil
        games = []
        tables = [:]
        sessions = [:]
        navigationPath = []
        connection = .disconnected
        pendingDeepLink = nil
        registeredPushKey = nil
        toast = nil
        blockedUsers = []
    }

    /// Poistaa tilin palvelimelta ja kirjaa ulos. Palauttaa true, kun tili poistui (tai sessio oli jo mitätöity, 401).
    /// Muu virhe: jäädään kirjautuneeksi ja näytetään virhe.
    @discardableResult
    public func deleteAccount() async -> Bool {
        guard let token = tokenStore.load(), let ep = endpoint() else { return false }
        isBusy = true
        defer { isBusy = false }
        do {
            try await restFactory(ep).deleteAccount(bearer: token)
        } catch NetError.http(let status, _, _) where status == 401 {
            // Sessio jo mitätöity: tili on poistettu tai vanhentunut.
        } catch {
            errorMessage = Self.describe(error, fallback: String(localized: "Tilin poisto epäonnistui.", bundle: .module))
            return false
        }
        defaults.removeObject(forKey: DefaultsKey.displayName)
        defaults.removeObject(forKey: DefaultsKey.avatarId)
        signOut()
        errorMessage = String(localized: "Tili poistettu.", bundle: .module)
        return true
    }

    /// Tallennettu token on mitätöity/vanhentunut: poista se ja palaa kirjautumiseen.
    func expireSession() {
        signOut()
        errorMessage = String(localized: "Istunto vanheni, kirjaudu uudelleen", bundle: .module)
    }

    /// Palvelinosoitteen vaihdon jälkeen: yhdistää uudelleen jos kirjautuneena.
    public func reconnect() {
        guard phase == .signedIn, let token = tokenStore.load(), let ep = endpoint() else { return }
        connect(endpoint: ep, token: token)
    }

    private func connect(endpoint ep: ServerEndpoint, token: String) {
        eventTask?.cancel()
        let old = connectionHandle
        Task { await old?.stop() }
        let conn = connectionFactory(ep)
        connectionHandle = conn
        let stream = conn.events
        eventTask = Task { [weak self] in
            for await event in stream {
                guard let self else { return }
                self.handle(event)
            }
        }
        Task { await conn.start(token: token) }
    }

    // MARK: Tapahtumat palvelimelta

    func handle(_ event: ConnectionEvent) {
        switch event {
        case .state(let s):
            connection = s
            if s == .connected { onConnected() }
        case .closed(let reason):
            connection = .disconnected
            switch reason {
            case .unauthorized:
                expireSession()
            case .replaced:
                // Ei automaattista uudelleenyhdistystä: toinen laite/ikkuna sulki tämän yhteyden.
                errorMessage = String(localized: "Yhteys suljettiin, koska tili on käytössä liian monessa paikassa. Yhdistä uudelleen asetuksista.", bundle: .module)
            }
        case .message(let m):
            handle(m)
        }
    }

    private func onConnected() {
        guard let conn = connectionHandle else { return }
        let open = navigationPath
        Task {
            _ = try? await conn.request(.lobbySubscribe(reqId: nil, gameType: nil))
            for id in open { try? await conn.send(.gameResync(reqId: nil, tableId: id)) }
        }
        if let id = pendingDeepLink {
            pendingDeepLink = nil
            openTable(id, resync: true)
        }
        // Jos lupa on jo kysytty, päivitä APNs-token joka käynnistyksellä.
        if defaults.bool(forKey: DefaultsKey.pushPrompted) { push.registerForRemoteNotifications() }
        registerPushIfPossible()
        Task { await loadBlocks() }
    }

    func handle(_ message: ServerMessage) {
        switch message {
        case .welcome(let w):
            user = w.user
            games = w.games
        case .lobbySnapshot(let list):
            tables = Dictionary(list.map { ($0.id, $0) }, uniquingKeysWith: { $1 })
            for t in list where sessions[t.id] != nil { sessions[t.id]?.table = t }
        case .lobbyTable(let t):
            tables[t.id] = t
            if sessions[t.id] != nil { sessions[t.id]?.table = t }
        case .lobbyTableRemoved(let id):
            tables.removeValue(forKey: id)
        case .tableState(let s):
            var session = sessions[s.table.id] ?? TableSession(tableId: s.table.id)
            session.table = s.table
            // Uuden pelin odotustila (paikkoja vapaana): edellisen pelin tulos ei enää koske pöytää.
            if s.table.status == .waiting { session.result = nil }
            session.mySeat = s.mySeat
            session.spectating = s.spectating
            session.spectators = s.spectators
            sessions[s.table.id] = session
            if tables[s.table.id] != nil { tables[s.table.id] = s.table }
        case .gameView(let g):
            var session = sessions[g.tableId] ?? TableSession(tableId: g.tableId)
            // Uusi peli samassa pöydässä (table.rematch): seq alkaa alusta, edellisen pelin tulos ja tapahtumat pois.
            if g.seq == 0 && session.seq > 0 { session.result = nil; session.events = [] }
            session.view = g.view
            session.seq = g.seq
            session.turn = g.turn
            session.autoMoveArrival = g.turn.autoMoveAt == nil ? nil : Date()
            if g.view.base.phase == "finished", let r = g.view.base.result { session.result = r }
            session.message = nil
            // Animaatiojono: näkymä luokitellaan vaiheeksi (tai pikakelaukseksi) ja jono käynnistyy, jos se on levossa.
            session.queue.receiveView(seq: g.seq, view: g.view, turn: g.turn)
            session.queue.startNext(now: Date())
            sessions[g.tableId] = session
        case .gameEvent(let id, let seq, let events):
            guard var session = sessions[id] else { return }
            session.events.append(contentsOf: events)
            session.eventCount += events.count
            if session.events.count > 200 { session.events.removeFirst(session.events.count - 200) }
            session.queue.receiveEvents(seq: seq, events: events)
            sessions[id] = session
        case .gameOver(let id, let result):
            var session = sessions[id] ?? TableSession(tableId: id)
            session.result = result
            sessions[id] = session
        case .chatMessage(let m):
            guard !blockedIds.contains(m.from.id) else { break }
            sessions[m.tableId]?.chat.append(m)
        case .tableBanned(let id, _, _):
            // Bannattu: poistu pöydästä (lobbyyn) ja kerro syy.
            closeTable(id)
            errorMessage = String(localized: "Sinut on poistettu pöydästä, etkä voi liittyä siihen uudelleen.", bundle: .module)
        case .tableNotice(let n):
            sessions[n.tableId]?.notices.append(n)
            showToast(for: n)
        case .error(_, _, let text, let srvMsg):
            let shown = EngineText.text(srvMsg, fallback: text)
            errorMessage = shown.isEmpty ? String(localized: "Palvelinvirhe.", bundle: .module) : shown
        case .devCheckResult(let id, let seq, let match, let stale, let server):
            #if DEBUG
            if let text = DevCheck.mismatchText(tableId: id, seq: seq, match: match, stale: stale, server: server) { DevCheck.record(text) }
            #endif
        case .ok, .pong, .unknown:
            break
        }
    }

    // MARK: Toiminnot

    public func openTable(_ id: String, resync: Bool = false) {
        if sessions[id] == nil { sessions[id] = TableSession(tableId: id) }
        if navigationPath.last != id { navigationPath.append(id) }
        guard resync, let conn = connectionHandle else { return }
        Task {
            do {
                _ = try await conn.request(.gameResync(reqId: nil, tableId: id))
            } catch NetError.server(let code, _, _) where code == .notSeated || code == .notFound {
                // ei omalla paikalla: seurataan katsojana
                _ = try? await conn.request(.tableSpectate(reqId: nil, tableId: id))
            } catch {}
        }
    }

    private func run(_ message: ClientMessage, failure: String) async -> RequestReply? {
        guard let conn = connectionHandle else { errorMessage = NetError.notConnected.errorDescription; return nil }
        do {
            let reply = try await conn.request(message)
            return reply
        } catch {
            errorMessage = Self.describe(error, fallback: failure)
            return nil
        }
    }

    /// Perustaa pöydän ja avaa sen. Palauttaa pöydän id:n.
    @discardableResult
    public func createTable(_ request: CreateTableRequest) async -> String? {
        guard let reply = await run(.tableCreate(reqId: nil, request), failure: String(localized: "Pöydän perustaminen epäonnistui.", bundle: .module)),
              let id = reply.tableId else { return nil }
        openTable(id)
        await requestPushPermissionIfNeeded()
        return id
    }

    public func join(_ tableId: String, seat: Int? = nil) async {
        if await run(.tableJoin(reqId: nil, tableId: tableId, seat: seat), failure: String(localized: "Liittyminen epäonnistui.", bundle: .module)) != nil {
            openTable(tableId)
            await requestPushPermissionIfNeeded()
        }
    }

    public func spectate(_ tableId: String) async {
        if await run(.tableSpectate(reqId: nil, tableId: tableId), failure: String(localized: "Seuraaminen epäonnistui.", bundle: .module)) != nil {
            openTable(tableId)
        }
    }

    public func leave(_ tableId: String) async {
        if await run(.tableLeave(reqId: nil, tableId: tableId), failure: String(localized: "Poistuminen epäonnistui.", bundle: .module)) != nil {
            closeTable(tableId)
        }
    }

    /// Uusi peli samalla porukalla ja säännöillä (pelin päätyttyä).
    public func rematch(_ tableId: String) async {
        _ = await run(.tableRematch(reqId: nil, tableId: tableId), failure: String(localized: "Uuden pelin aloitus epäonnistui.", bundle: .module))
    }

    public func startTable(_ tableId: String) async {
        _ = await run(.tableStart(reqId: nil, tableId: tableId), failure: String(localized: "Pelin aloitus epäonnistui.", bundle: .module))
    }

    public func addBot(_ tableId: String) async {
        _ = await run(.tableAddBot(reqId: nil, tableId: tableId, seat: nil), failure: String(localized: "Botin lisäys epäonnistui.", bundle: .module))
    }

    /// Näkymä kertoo, että käynnissä oleva vaihe on valmis: jono etenee ja käynnistää seuraavan heti.
    func finishStep(_ tableId: String, seq: Int) {
        guard var session = sessions[tableId], session.queue.current?.seq == seq else { return }
        session.queue.finish()
        session.queue.startNext(now: Date())
        sessions[tableId] = session
    }

    /// Käynnistää seuraavan vaiheen, jos jono on levossa mutta inboxissa on vaiheita (näkymä avattiin myöhemmin).
    func startStepIfIdle(_ tableId: String) {
        guard var session = sessions[tableId], session.queue.startNext(now: Date()) != nil else { return }
        sessions[tableId] = session
    }

    /// Taustalta paluu (`scenePhase == .active`): jos inboxissa on yli yksi vaihe, kurotaan kiinni pikakelauksella (3.7).
    func fastForwardIfBacklogged(_ tableId: String) {
        guard var session = sessions[tableId], session.queue.inbox.count > 1 else { return }
        session.queue.fastForwardIfBacklogged()
        sessions[tableId] = session
    }

    #if DEBUG
    /// DEBUG (animaatiojono.md 3.11): lähettää näytetyn käden palvelimelle vertailtavaksi (palvelin kirjaa eron `KP_DEV_CHECKS=1`).
    func sendDevCheck(_ tableId: String, seq: Int, hand: [String]) {
        guard let conn = connectionHandle else { return }
        Task { try? await conn.send(.devCheck(reqId: nil, tableId: tableId, seq: seq, hand: hand)) }
    }
    #endif

    public func closeTable(_ tableId: String) {
        navigationPath.removeAll { $0 == tableId }
        sessions.removeValue(forKey: tableId)
    }

    /// Lähettää siirron pöydän viimeisimmällä seq:llä.
    public func sendMove(_ move: LabeledMove, tableId: String) async {
        guard let session = sessions[tableId] else { return }
        let msg = ClientMessage.gameMove(reqId: nil, tableId: tableId, move: move.move, seq: session.seq)
        guard let conn = connectionHandle else { sessions[tableId]?.message = NetError.notConnected.errorDescription; return }
        do {
            _ = try await conn.request(msg)
        } catch {
            sessions[tableId]?.message = Self.describe(error, fallback: String(localized: "Siirto epäonnistui.", bundle: .module))
            if case NetError.server(let code, _, _) = error, code == .staleMove {
                try? await conn.send(.gameResync(reqId: nil, tableId: tableId))
            }
        }
    }

    /// Yrittää laitonta siirtoa palvelimella (ei vaikuta tilaan) ja palauttaa estävän säännön viestin (`eng.rule.*`);
    /// nil, jos selitystä ei saatu. Kutsutaan vain siirrolle, jonka asiakas tietää laittomaksi.
    public func explainIllegal(move: JSONValue, tableId: String) async -> Msg? {
        guard let session = sessions[tableId], let conn = connectionHandle else { return nil }
        do {
            _ = try await conn.request(.gameMove(reqId: nil, tableId: tableId, move: move, seq: session.seq))
        } catch NetError.server(let code, _, let msg) where code == .illegalMove {
            return msg
        } catch {}
        return nil
    }

    /// Lähettää kootun siirron, jota ei ehkä ole laillisten siirtojen otoksessa (Tractor). Palauttaa hylkäävän säännön viestin;
    /// muut virheet näkyvät pöydän viestirivillä kuten `sendMove`ssa. `showsRule`: myös sääntö viestiriville (popupit pois päältä).
    public func attemptMove(_ move: JSONValue, tableId: String, showsRule: Bool = false) async -> Msg? {
        guard let session = sessions[tableId] else { return nil }
        guard let conn = connectionHandle else { sessions[tableId]?.message = NetError.notConnected.errorDescription; return nil }
        sessions[tableId]?.message = nil
        do {
            _ = try await conn.request(.gameMove(reqId: nil, tableId: tableId, move: move, seq: session.seq))
        } catch NetError.server(let code, _, let msg?) where code == .illegalMove {
            if showsRule { sessions[tableId]?.message = EngineText.text(msg, fallback: "") }
            return msg
        } catch {
            sessions[tableId]?.message = Self.describe(error, fallback: String(localized: "Siirto epäonnistui.", bundle: .module))
            if case NetError.server(let code, _, _) = error, code == .staleMove {
                try? await conn.send(.gameResync(reqId: nil, tableId: tableId))
            }
        }
        return nil
    }

    // MARK: Toast

    private func showToast(for notice: TableNotice) {
        guard let text = NoticeText.text(for: notice) else { return }
        showToast(text, tableId: notice.tableId)
    }

    private func showToast(_ text: String, tableId: String?) {
        toastCounter += 1
        toast = Toast(id: toastCounter, tableId: tableId, text: text)
    }

    public func dismissToast(id: Int? = nil) {
        if id == nil || toast?.id == id { toast = nil }
    }

    // MARK: Push-ilmoitukset

    /// Kysyy ilmoitusluvan vain kerran: kun käyttäjä liittyy ensimmäiseen pöytään.
    func requestPushPermissionIfNeeded() async {
        guard !defaults.bool(forKey: DefaultsKey.pushPrompted) else { return }
        defaults.set(true, forKey: DefaultsKey.pushPrompted)
        if await push.requestAuthorization() { push.registerForRemoteNotifications() }
    }

    public func didRegisterForRemoteNotifications(deviceToken: Data) {
        pushDeviceToken = PushPayload.hexString(deviceToken)
        registerPushIfPossible()
    }

    public func didFailToRegisterForRemoteNotifications(error: any Error) {
        // Tyypillinen kehityksessä ilman allekirjoitusta / Apple Developer -tiimiä: ei kaadeta.
        pushLog.error("APNs-rekisteröinti epäonnistui: \(error.localizedDescription)")
    }

    /// Lähettää laitetokenin palvelimelle (POST /push/register), kun token ja sessio ovat tiedossa.
    func registerPushIfPossible() {
        guard phase == .signedIn, let device = pushDeviceToken, let bearer = tokenStore.load(), let ep = endpoint() else { return }
        let lang = EventLoc.current.lang   // ilmoitusten kieli palvelimella; uusi rekisteröinti kun kieli vaihtuu
        let key = device + "|" + bearer + "|" + lang
        guard key != registeredPushKey else { return }
        registeredPushKey = key
        let rest = restFactory(ep)
        Task { [weak self] in
            do {
                try await rest.registerPush(token: device, environment: .current, lang: lang, bearer: bearer)
            } catch {
                guard let self else { return }
                self.registeredPushKey = nil
                if case NetError.http(let status, _, _) = error, status == 401 {
                    self.expireSession()
                } else {
                    pushLog.error("Push-rekisteröinti epäonnistui: \(error.localizedDescription)")
                }
            }
        }
    }

    /// Etualalla saapuva ilmoitus: ei bannerin näyttöä, jos samaa pöytää katsotaan.
    public func shouldPresentForeground(tableId: String?) -> Bool {
        guard let tableId else { return true }
        return navigationPath.last != tableId
    }

    /// Hiljentää (tai poistaa hiljennyksen) katsojalta vain omassa näkymässä; palvelin ei jaa hänen viestejään.
    public func muteSpectator(_ userId: String, muted: Bool, tableId: String) async {
        let msg: ClientMessage = muted ? .tableMute(reqId: nil, tableId: tableId, userId: userId) : .tableUnmute(reqId: nil, tableId: tableId, userId: userId)
        _ = await run(msg, failure: String(localized: "Hiljennys epäonnistui.", bundle: .module))
    }

    /// Bannaa katsojan pöydästä (vain pöydässä istuva pelaaja). Palauttaa true, kun bannaus onnistui.
    @discardableResult
    public func banSpectator(_ userId: String, tableId: String) async -> Bool {
        await run(.tableBan(reqId: nil, tableId: tableId, userId: userId), failure: String(localized: "Bannaus epäonnistui.", bundle: .module)) != nil
    }

    /// Lähettää chat-viestin pöytään.
    public func sendChat(_ text: String, tableId: String) async {
        _ = await run(.chatSend(reqId: nil, tableId: tableId, text: text), failure: String(localized: "Viestin lähetys epäonnistui.", bundle: .module))
    }

    // MARK: Moderointi (App Store 1.2)

    /// Suorittaa autentikoidun REST-kutsun; 401 → istunto vanhenee. Palauttaa nil kun kutsu onnistui,
    /// muuten virheen (jo käsiteltynä 401:n osalta, jolloin `expired` on true).
    private func authed(_ call: (any RestAPI, String) async throws -> Void) async -> Error? {
        guard let token = tokenStore.load(), let ep = endpoint() else { return NetError.notConnected }
        do {
            try await call(restFactory(ep), token)
            return nil
        } catch NetError.http(let status, _, _) where status == 401 {
            expireSession()
            return NetError.http(status: 401, message: "")
        } catch {
            return error
        }
    }

    /// Hakee estolistan palvelimelta (yhdistämisen jälkeen ja asetuksia avattaessa). Hiljainen virheille.
    public func loadBlocks() async {
        var list: [UserSummary]?
        let err = await authed { rest, token in list = try await rest.blocks(bearer: token) }
        guard err == nil, let list else { return }
        blockedUsers = list
        for id in sessions.keys { hideBlockedChat(in: id) }
    }

    private func hideBlockedChat(in tableId: String) {
        let ids = blockedIds
        sessions[tableId]?.chat.removeAll { ids.contains($0.from.id) }
    }

    /// Ilmoittaa chat-viestin. Palauttaa true, kun ilmianto lähti.
    @discardableResult
    public func report(message m: ChatMessage, reason: ReportReason) async -> Bool {
        let req = ReportRequest(reportedUserId: m.from.id, tableId: m.tableId, text: m.text, reason: reason)
        let err = await authed { rest, token in try await rest.report(req, bearer: token) }
        if let err {
            if case NetError.http(401, _, _) = err { return false }
            if case NetError.http(429, _, _) = err {
                errorMessage = String(localized: "Olet tehnyt liian monta ilmiantoa. Yritä myöhemmin uudelleen.", bundle: .module)
            } else {
                errorMessage = Self.describe(err, fallback: String(localized: "Ilmiannon lähetys epäonnistui.", bundle: .module))
            }
            return false
        }
        showToast(String(localized: "Kiitos, ilmianto lähetetty.", bundle: .module), tableId: m.tableId)
        return true
    }

    /// Estää viestin lähettäjän ja piilottaa hänen viestinsä heti. Palauttaa true, kun esto onnistui.
    @discardableResult
    public func block(user: UserSummary) async -> Bool {
        let err = await authed { rest, token in try await rest.block(userId: user.id, bearer: token) }
        if let err {
            if case NetError.http(401, _, _) = err { return false }
            errorMessage = Self.describe(err, fallback: String(localized: "Estäminen epäonnistui.", bundle: .module))
            return false
        }
        if !blockedUsers.contains(where: { $0.id == user.id }) { blockedUsers.append(user) }
        for id in sessions.keys { hideBlockedChat(in: id) }
        showToast(String(localized: "Käyttäjä estetty.", bundle: .module), tableId: nil)
        return true
    }

    /// Poistaa eston. Aiemmin piilotetut viestit eivät palaa.
    @discardableResult
    public func unblock(userId: String) async -> Bool {
        let err = await authed { rest, token in try await rest.unblock(userId: userId, bearer: token) }
        if let err {
            if case NetError.http(401, _, _) = err { return false }
            errorMessage = Self.describe(err, fallback: String(localized: "Eston poisto epäonnistui.", bundle: .module))
            return false
        }
        blockedUsers.removeAll { $0.id == userId }
        return true
    }

    // MARK: Deep link

    /// `korttipeli://table/<id>` → avaa pöytä (kirjautumisen ja yhteyden jälkeen).
    @discardableResult
    public func handle(url: URL) -> Bool {
        guard url.scheme?.lowercased() == "korttipeli" else { return false }
        var parts = url.pathComponents.filter { $0 != "/" }
        if let host = url.host(), !host.isEmpty { parts.insert(host, at: 0) }
        guard parts.count >= 2, parts[0] == "table" else { return false }
        let id = parts[1]
        if phase == .signedIn, isConnected {
            openTable(id, resync: true)
        } else {
            pendingDeepLink = id
            if phase == .signedOut { restoreSession() }
        }
        return true
    }

    static func describe(_ error: Error, fallback: String, loc: EventLoc = .current) -> String {
        // Palvelimen rakenteinen viesti (srv.*) käännetään asiakkaan kielellä; muuten palvelimen suomenkielinen teksti.
        switch error as? NetError {
        case .server(_, let m, let srvMsg?), .http(_, let m, let srvMsg?):
            return EngineText.text(srvMsg, fallback: m, loc: loc)
        default: break
        }
        if let e = error as? NetError, let d = e.errorDescription { return d }
        return fallback
    }
}
