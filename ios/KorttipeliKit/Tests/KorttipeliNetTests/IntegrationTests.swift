import Foundation
import Testing
import KorttipeliCore
import KorttipeliNet

/// Savutesti oikeaa palvelinta vasten. Ohitetaan, ellei KORTTIPELI_SERVER ole asetettu,
/// esim. KORTTIPELI_SERVER=http://127.0.0.1:18931
private let serverURL = ProcessInfo.processInfo.environment["KORTTIPELI_SERVER"]

@Suite("Integraatio (oikea palvelin)", .enabled(if: serverURL != nil, "KORTTIPELI_SERVER puuttuu"))
struct IntegrationTests {
    @Test func guestCreatesBotTableAndGetsView() async throws {
        let endpoint = try #require(ServerEndpoint(serverURL ?? ""))
        let rest = URLSessionRestClient(endpoint: endpoint)

        let games = try await rest.games()
        #expect(games.contains { $0.id == "paskahousu" })
        let auth = try await rest.guestLogin(displayName: "Swift-testi", avatarId: "sibelius")
        #expect(auth.user.avatarId == "sibelius")

        let client = WebSocketClient(endpoint: endpoint)
        let events = EventCollector(client.events)
        await client.start(token: auth.token)
        try await eventually(timeout: 10) { await events.states.contains(.connected) ? true : nil }
        try await eventually { await events.messages.contains { if case .welcome = $0 { true } else { false } } ? true : nil }

        _ = try await client.request(.lobbySubscribe(reqId: nil, gameType: nil))
        let paska = try #require(games.first { $0.id == "paskahousu" })
        let reply = try await client.request(.tableCreate(reqId: nil, CreateTableRequest(
            gameType: "paskahousu", variantConfig: paska.configSchema.defaultConfig(), seats: 2,
            visibility: .private, turnTimeoutSec: 0, fillWithBots: true)))
        let tableId = try #require(reply.tableId)

        let view: GameViewMessage = try await eventually(timeout: 10) {
            for case .gameView(let g) in await events.messages where g.tableId == tableId { return g }
            return nil
        }
        #expect(view.view.base.game == "paskahousu")
        #expect(view.view.base.players.count == 2)
        #expect(view.view.base.players[0].hand?.count == 5)

        // jos on oma vuoro, tehdään ensimmäinen laillinen siirto oikealla seq:llä
        if let move = view.view.legalMoves.first {
            let r = try await client.request(.gameMove(reqId: nil, tableId: tableId, move: move.move, seq: view.seq))
            // request heittää error-vastauksesta; ok saa kaiuttaa pöydän id:n.
            #expect(r.tableId == nil || r.tableId == tableId)
        }
        await client.stop()
    }
}
