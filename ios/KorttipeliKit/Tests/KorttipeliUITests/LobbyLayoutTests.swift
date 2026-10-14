import Testing
import KorttipeliCore
@testable import KorttipeliUI

@Suite("Lobby-ryhmittely")
struct LobbyLayoutTests {
    @Test func unknownGamesAppendedAndSorted() {
        let tables = [makeTable("a", game: "uusi", name: "Uusi peli", number: 4),
                      makeTable("b", number: 3), makeTable("c", number: nil)]
        let groups = LobbyLayout.group(tables: tables, games: makeGames(), filter: nil)
        #expect(groups.map(\.gameType) == ["paskahousu", "uusi"])
        #expect(groups[0].tables.map(\.id) == ["b", "c"])      // numeroitu ennen numeroimatonta
        #expect(groups[1].gameName == "Uusi peli")
        #expect(LobbyLayout.group(tables: tables, games: makeGames(), filter: "uusi").count == 1)
        #expect(LobbyLayout.group(tables: [], games: makeGames(), filter: nil).isEmpty)
    }

    @Test func tableSummaryHelpers() {
        let t = makeTable("x", number: 3, seats: 4, filled: 2)
        #expect(t.filledSeats == 2 && t.freeSeats == 2)
        #expect(t.title == "Paskahousu, pöytä 3")
    }
}
