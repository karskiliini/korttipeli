#if DEBUG
import SwiftUI
import KorttipeliCore

enum TableFixtures {
    static func summary(game: String, name: String, seats: Int, bots: Set<Int> = [1, 2, 3]) -> TableSummary {
        TableSummary(id: "fx", gameType: game, gameName: name,
                     seats: (0..<seats).map { i in
                         bots.contains(i) ? SeatInfo(index: i, isBot: true)
                                          : SeatInfo(index: i, user: UserSummary(id: "u\(i)", displayName: i == 0 ? "Marski" : "Pelaaja \(i)",
                                                                                 avatarId: Avatar.all[i % Avatar.all.count].id), connected: true)
                     },
                     status: .playing, turnTimeoutSec: 60, number: 1, createdAt: "2026-10-14T00:00:00Z")
    }

    static func moves(_ list: [(String, [String])]) -> [LabeledMove] {
        list.map { label, cards in
            var o: [String: JSONValue] = ["type": "play"]
            if !cards.isEmpty { o["cards"] = .array(cards.map { .string($0) }) } else { o["type"] = "pickUp" }
            return LabeledMove(move: .object(o), label: label)
        }
    }

    static func paskahousu(spectator: Bool = false) -> TableSession {
        var s = TableSession(tableId: "fx")
        s.table = summary(game: "paskahousu", name: "Paskahousu", seats: 4)
        s.mySeat = spectator ? nil : 0
        s.spectating = spectator
        let base = BaseView(
            game: "paskahousu", viewer: spectator ? .spectator : .seat(0), numPlayers: 4, activePlayers: [0],
            players: [PlayerView(handCount: 7, hand: spectator ? nil : ["3C", "7H", "7S", "9D", "JH", "QS", "AC"]),
                      PlayerView(handCount: 5), PlayerView(handCount: 6, info: ["nostot": 2]), PlayerView(handCount: 7, score: 3)],
            piles: [PileView(id: "deck", label: "Pakka", count: 17),
                    PileView(id: "pile", label: "Pino", cards: ["4D", "8S", "9H"], count: 3)],
            status: "Pelaa 9 tai isompi")
        s.view = ClientView(base: base, legalMoves: moves([("Pelaa ♦9", ["9D"]), ("Pelaa ♥J", ["JH"]), ("Pelaa ♠Q", ["QS"]),
                                                          ("Pelaa ♣A", ["AC"]), ("Ota pino", [])]))
        s.turn = TurnInfo(activeSeats: [0], deadline: ISO8601DateFormatter().string(from: Date().addingTimeInterval(42)))
        s.events = [.object(["type": "play", "player": 3, "cards": .array(["8S"])]), .object(["type": "pickUp", "player": 2])]
        s.chat = [ChatMessage(tableId: "fx", from: UserSummary(id: "u1", displayName: "Pelaaja 1", avatarId: "mozart"), text: "Hei!", at: "")]
        return s
    }

    static func ristiseiska() -> TableSession {
        var s = TableSession(tableId: "fx")
        s.table = summary(game: "ristiseiska", name: "Ristiseiska", seats: 3, bots: [1, 2])
        s.mySeat = 0
        let rows = [PileView(id: "row-C", label: "Risti", cards: ["5C", "6C", "7C", "8C", "9C"], count: 5),
                    PileView(id: "row-D", label: "Ruutu", cards: ["6D", "7D"], count: 2),
                    PileView(id: "row-H", label: "Hertta", cards: [], count: 0),
                    PileView(id: "row-S", label: "Pata", cards: ["QS", "KS"], count: 2)]
        s.view = ClientView(base: BaseView(game: "ristiseiska", viewer: .seat(0), numPlayers: 3, activePlayers: [0],
                                           players: [PlayerView(handCount: 6, hand: ["2C", "4C", "TC", "7H", "AD", "JS"]),
                                                     PlayerView(handCount: 8), PlayerView(handCount: 9)],
                                           piles: rows, status: "Sinun vuorosi"),
                            legalMoves: moves([("Pelaa ♣10", ["TC"]), ("Pelaa ♥7", ["7H"])]))
        s.turn = TurnInfo(activeSeats: [0])
        return s
    }

    static func finished() -> TableSession {
        var s = paskahousu()
        s.result = GameResult(winners: [0, 1, 2], losers: [3], scores: [0, 1, 2, 3], summary: "Pelaaja 3 on paskahousu")
        return s
    }
}

#Preview("Paskahousu, 4 pelaajaa") { TableView(session: TableFixtures.paskahousu()).frame(width: 420, height: 760) }
#Preview("Ristiseiska, rivit") { TableView(session: TableFixtures.ristiseiska()).frame(width: 420, height: 760) }
#Preview("Katsoja") { TableView(session: TableFixtures.paskahousu(spectator: true)).frame(width: 420, height: 700) }
#Preview("Peli päättynyt") { TableView(session: TableFixtures.finished()).frame(width: 420, height: 760) }
#endif
