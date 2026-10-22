import Foundation
import KorttipeliCore

/// Asiakkaan tila yhdelle avatulle pöydälle.
public struct TableSession: Equatable, Sendable {
    public var tableId: String
    public var table: TableSummary?
    public var mySeat: Int?
    public var spectating = false
    /// Pöydän katsojat (hiljennystila oman näkymän mukaan).
    public var spectators: [SpectatorInfo] = []
    public var view: ClientView?
    /// Viimeisimmän game.view'n seq; seuraava game.move lähetetään tällä.
    public var seq = 0
    public var turn = TurnInfo()
    /// Hetki, jolloin `turn.autoMoveAt` saapui (pakkosiirron laskuri ankkuroidaan siihen, ei asiakkaan ja palvelimen kellojen eroon).
    public var autoMoveArrival: Date?
    public var result: GameResult?
    public var events: [JSONValue] = []
    /// Kaikkien vastaanotettujen tapahtumien määrä (events-lista on rajattu, joten sen pituus ei kelpaa laukaisimeksi).
    public var eventCount = 0
    public var notices: [TableNotice] = []
    public var chat: [ChatMessage] = []
    /// Viimeisin siirron lähetysvirhe tms. näytettäväksi pöytänäkymässä.
    public var message: String?

    public init(tableId: String) { self.tableId = tableId }

    /// Pöydässä istuva pelaaja (ei katsoja) saa bannata katsojia.
    public var canBanSpectators: Bool { mySeat != nil && !spectating }

    /// Oma vuoro (vuoropaikka): korostus, "Sinun vuorosi", korttien himmennys.
    public var isMyTurn: Bool {
        guard let mySeat else { return false }
        return turn.effectiveTurnSeats.contains(mySeat)
    }

    /// Voiko tehdä siirron nyt: oma vuoro tai vuoron ulkopuolinen epäily (valepaska, Valetta!).
    public var canAct: Bool {
        guard let mySeat else { return false }
        return turn.activeSeats.contains(mySeat)
    }
}

/// Lobbyn ryhmittely pelin mukaan.
public struct TableGroup: Equatable, Sendable, Identifiable {
    public var gameType: String
    public var gameName: String
    public var tables: [TableSummary]
    public var id: String { gameType }
}

public enum LobbyLayout {
    /// Suodattaa (gameType) ja ryhmittelee pelin mukaan. Ryhmien järjestys: palvelimen pelilista,
    /// sitten tuntemattomat; pöydät: pöytänumero, sitten luontiaika.
    public static func group(tables: [TableSummary], games: [GameInfo], filter: String?, english: Bool = false) -> [TableGroup] {
        let filtered = tables.filter { filter == nil || $0.gameType == filter }
        let sorted = filtered.sorted {
            let a = $0.number ?? Int.max, b = $1.number ?? Int.max
            return a != b ? a < b : $0.createdAt < $1.createdAt
        }
        var order = games.map(\.id)
        for t in sorted where !order.contains(t.gameType) { order.append(t.gameType) }
        return order.compactMap { gid in
            let ts = sorted.filter { $0.gameType == gid }
            guard let first = ts.first else { return nil }
            return TableGroup(gameType: gid, gameName: games.first { $0.id == gid }?.displayName(english: english) ?? first.gameName, tables: ts)
        }
    }
}
