import Testing
import Foundation
import KorttipeliCore
@testable import KorttipeliUI

private func move(_ type: String, cards: [String] = [], extra: [String: JSONValue] = [:], label: String = "") -> LabeledMove {
    var o: [String: JSONValue] = ["type": .string(type)]
    if !cards.isEmpty { o["cards"] = .array(cards.map { .string($0) }) }
    for (k, v) in extra { o[k] = v }
    return LabeledMove(move: .object(o), label: label.isEmpty ? type : label)
}

@Suite("Pöydän asettelu")
struct TableLayoutTests {
    @Test func centerAvoidsSideSeats() {
        let table = CGSize(width: 410, height: 450), box = CGSize(width: 94, height: 114)
        let c3 = TableLayout.centerSize(table: table, seatBox: box, seatCount: 3)
        #expect(c3.width <= table.width - 2 * box.width)
        #expect(TableLayout.centerSize(table: table, seatBox: box, seatCount: 2).width == table.width * 0.62)
    }

    @Test func cardSizesScaleWithScreen() {
        let phone = TableLayout.handCardWidth(available: 374), pad = TableLayout.handCardWidth(available: 800)
        #expect(phone >= 64 && phone < pad && pad <= 120)
        #expect(TableLayout.handCardWidth(available: 200) == 64)
        let small = TableLayout.cardWidth(forTable: CGSize(width: 230, height: 260))
        let big = TableLayout.cardWidth(forTable: CGSize(width: 900, height: 600))
        #expect(small >= 44 && small < big && big <= 104)
        #expect(TableLayout.handHeight(cardWidth: 100) == 170)
    }

    @Test func topSeatBubbleGoesBesideAvatar() {
        let size = CGSize(width: 390, height: 450), seat = CGSize(width: 92, height: 114)
        for n in 2...8 {
            for slot in 0..<n {
                let p = TableLayout.position(slot: slot, count: n, in: size, seatSize: seat)
                let placement = TableLayout.propPlacement(seatCenter: p, seatHeight: seat.height, needed: 26, tableWidth: size.width)
                // Paikan yläreuna huovassa: kupla ylös vain jos sen yläpuolella on tilaa.
                #expect((placement == .above) == (p.y - seat.height / 2 >= 26))
                // Sivulle siirretty kupla osoittaa keskustaa kohti (ei ruudun reunaa kohti).
                if placement == .left { #expect(p.x > size.width / 2) }
                if placement == .right { #expect(p.x <= size.width / 2 + 1) }
            }
        }
        // Ylin paikka (2 pelaajaa) on huovan reunassa -> kupla viereen; oma paikka alhaalla -> kupla ylös.
        let top = TableLayout.position(slot: 1, count: 2, in: size, seatSize: seat)
        #expect(TableLayout.propPlacement(seatCenter: top, seatHeight: seat.height, needed: 26, tableWidth: size.width) == .right)
        let me = TableLayout.position(slot: 0, count: 2, in: size, seatSize: seat)
        #expect(TableLayout.propPlacement(seatCenter: me, seatHeight: seat.height, needed: 26, tableWidth: size.width) == .above)
        // Oikean puoleinen yläpaikka (5 pelaajaa, slotti 2) -> kupla vasemmalle.
        let r5 = TableLayout.position(slot: 3, count: 5, in: size, seatSize: seat)
        if r5.y - seat.height / 2 < 26 {
            #expect(TableLayout.propPlacement(seatCenter: r5, seatHeight: seat.height, needed: 26, tableWidth: size.width) == .left)
        }
    }

    @Test func captureChooserStaysAboveOwnSeat() {
        // Pieni iPhone SE, iPhone ja iPad: valitsimen alareuna on oman paikan yläreunan yläpuolella eikä ylitä huovan yläreunaa.
        for size in [CGSize(width: 320, height: 330), CGSize(width: 390, height: 450), CGSize(width: 820, height: 700)] {
            let scale = TableLayout.seatScale(forTable: size, count: 4)
            let seatH = TableSeatView.size.height * scale
            let h = CaptureChooserView.height
            let y = TableLayout.captureChooserCenterY(tableHeight: size.height, seatHeight: seatH, chooserHeight: h)
            let mySeat = TableLayout.position(slot: 0, count: 4, in: size, seatSize: CGSize(width: 10, height: seatH))
            #expect(y + h / 2 <= mySeat.y - seatH / 2)
            #expect(y - h / 2 >= 0)
        }
    }

    @Test func reduceMotionOverride() {
        #expect(MotionPreference.resolve(system: true, arguments: [], environment: [:]))
        #expect(MotionPreference.resolve(system: false, arguments: ["-kpReduceMotion"], environment: [:]))
        #expect(MotionPreference.resolve(system: false, arguments: [], environment: ["KP_REDUCE_MOTION": "1"]))
        #expect(!MotionPreference.resolve(system: false, arguments: [], environment: ["KP_REDUCE_MOTION": "0"]))
    }

    @Test func rotationPutsMySeatFirst() {
        #expect(TableLayout.displayOrder(count: 4, mySeat: 2) == [2, 3, 0, 1])
        #expect(TableLayout.displayOrder(count: 3, mySeat: nil) == [0, 1, 2])
        #expect(TableLayout.displayOrder(count: 0, mySeat: 1).isEmpty)
        #expect(TableLayout.displayOrder(count: 3, mySeat: 9) == [0, 1, 2])
        #expect(TableLayout.slot(of: 0, count: 4, mySeat: 2) == 2)
    }

    @Test func mySlotIsBottomCentre() {
        let size = CGSize(width: 400, height: 300), seat = CGSize(width: 80, height: 100)
        let p0 = TableLayout.position(slot: 0, count: 5, in: size, seatSize: seat)
        #expect(abs(p0.x - 200) < 0.001 && abs(p0.y - 250) < 0.001)
        let top = TableLayout.position(slot: 1, count: 2, in: size, seatSize: seat)
        #expect(abs(top.x - 200) < 0.001 && abs(top.y - 50) < 0.001)
    }

    @Test func allSlotsInsideBoundsAndDistinct() {
        let size = CGSize(width: 400, height: 300), seat = CGSize(width: 80, height: 100)
        for n in 2...8 {
            var pts: [CGPoint] = []
            for s in 0..<n {
                let p = TableLayout.position(slot: s, count: n, in: size, seatSize: seat)
                #expect(p.x >= 40 - 0.01 && p.x <= 360 + 0.01 && p.y >= 50 - 0.01 && p.y <= 250 + 0.01)
                pts.append(p)
            }
            #expect(Set(pts.map { "\(Int($0.x.rounded()))/\(Int($0.y.rounded()))" }).count == n)
        }
        // seuraava slotti on vasemmalla (myötäpäivään)
        #expect(TableLayout.position(slot: 1, count: 4, in: size, seatSize: seat).x < 200)
    }

    @Test func fanAndHandStep() {
        let a = TableLayout.fanAngles(count: 5)
        #expect(a.count == 5 && abs(a[2]) < 1e-9 && abs(a[0] + a[4]) < 1e-9)
        #expect(TableLayout.fanAngles(count: 1) == [0] && TableLayout.fanAngles(count: 0).isEmpty)
        #expect((TableLayout.fanAngles(count: 40).last ?? 0) <= 15.0001)
        let few = TableLayout.handStep(count: 5, cardWidth: 60, available: 400)
        #expect(few.step == 60 * 0.62 && !few.scrolls)
        let tight = TableLayout.handStep(count: 14, cardWidth: 60, available: 400)
        #expect(!tight.scrolls && tight.step < 60 * 0.62 && tight.step >= 18)
        #expect(TableLayout.handStep(count: 60, cardWidth: 60, available: 400).scrolls)
    }

    @Test func uniqueIDsForDuplicates() {
        let c = Card("7H")!
        #expect(TableLayout.uniqueIDs([c, Card("8S")!, c]) == ["7H#0", "8S#0", "7H#1"])
    }

    @Test func seatDisplayFromViewAndTable() {
        let table = TableSummary(id: "t", gameType: "paskahousu", gameName: "Paskahousu",
                                 seats: [SeatInfo(index: 0, user: UserSummary(id: "a", displayName: "Aino", avatarId: "mozart"), connected: true),
                                         SeatInfo(index: 1, isBot: true),
                                         SeatInfo(index: 2, user: UserSummary(id: "b", displayName: "Bo", avatarId: "x"), connected: false, autopilot: true)],
                                 status: .playing, createdAt: "2026-10-14T00:00:00Z")
        let base = BaseView(game: "paskahousu", viewer: .seat(0), numPlayers: 3, activePlayers: [2],
                            players: [PlayerView(handCount: 3, hand: ["7H", "8S", "AC"]),
                                      PlayerView(handCount: 4, score: 12, info: ["mökit": 2, "kaatui": true, "ei": false]),
                                      PlayerView(handCount: 0)])
        let s = SeatDisplay.make(table: table, base: base, activeSeats: [2], mySeat: 0)
        #expect(s.count == 3)
        #expect(s[0].isMe && s[0].name == "Aino" && s[0].handCount == 3)
        #expect(s[1].isBot && s[1].name == EventLoc.current.string("Botti") && s[1].scoreText == "12" && s[1].infoLines == ["kaatui", "mökit: 2"])
        #expect(s[2].isActive && s[2].autopilot && !s[2].connected)
    }

    @Test func botSeatShowsServerAvatar() {
        let table = TableSummary(id: "t", gameType: "kasino", gameName: "Kasino",
                                 seats: [SeatInfo(index: 0, user: UserSummary(id: "a", displayName: "Aino", avatarId: "mozart"), connected: true),
                                         SeatInfo(index: 1, isBot: true, connected: true, botAvatarId: "tesla"),
                                         SeatInfo(index: 2, isBot: true, connected: true)],
                                 status: .playing, createdAt: "2026-10-14T00:00:00Z")
        let s = SeatDisplay.make(table: table, base: nil, activeSeats: [], mySeat: 0)
        #expect(s[0].avatarId == "mozart")
        #expect(s[1].avatarId == "tesla" && s[1].name == EventLoc.current.string("Botti \(1)"))
        #expect(s[2].name == EventLoc.current.string("Botti \(2)"))   // kaksi bottia: nimet numeroidaan
        #expect(s[2].avatarId == nil)               // vanha palvelin: varakuvake
        #expect(Avatar.find("tesla") != nil)
    }

    @Test func serverAvatarIdsAreKnownCharacters() {
        // sama lista kuin shared/protocol AVATAR_IDS
        let ids = ["napoleon", "kleopatra", "sibelius", "einstein", "da-vinci", "mozart",
                   "canth", "curie", "elisabet", "kivi", "shakespeare", "tesla", "mannerheim"]
        #expect(Set(Avatar.all.map(\.id)) == Set(ids))
    }

    @Test func pileSplitKeepsVariantPilesRegular() throws {
        let json = #"""
        [{"id":"deck","label":"Pakka","cards":[],"count":10},
         {"id":"table-0","label":"Pöytä · paikka 1","cards":["7H","8S","KD"],"count":3},
         {"id":"hidden-0","label":"Piilo · paikka 1","cards":[],"count":3},
         {"id":"build-1","label":"Rakennus 9, paikka 2","cards":["4C","5D"],"count":2},
         {"id":"row-C","label":"Risti","cards":["5C"],"count":1}]
        """#
        let piles = try JSONDecoder().decode([PileView].self, from: Data(json.utf8))
        let (rows, regular) = TableLayout.splitPiles(piles)
        #expect(rows.map(\.id) == ["row-C"])
        #expect(regular.map(\.id) == ["deck", "table-0", "hidden-0", "build-1"])
        let hidden = piles[2]
        #expect(hidden.visibleCards.isEmpty && hidden.count == 3)   // piirtyy selkinä (PileStackView: count - näkyvät)
        #expect(piles[1].visibleCards.count == 3 && piles[1].count - piles[1].visibleCards.count == 0)
        #expect(piles[3].visibleCards.map(\.code) == ["4C", "5D"])
    }

    @Test func paskahousuRemovedPileIsFaceDown() throws {
        // Poistopakka (kaadetut): sivuun erilleen, selkinä ja ilman tarkkaa lukumäärää.
        let json = #"""
        [{"id":"pile","label":"Pino","cards":["4H","6H"],"count":2},
         {"id":"removed","label":"Poistetut","cards":[],"count":6}]
        """#
        let piles = try JSONDecoder().decode([PileView].self, from: Data(json.utf8))
        let (rows, regular) = TableLayout.splitPiles(piles)
        #expect(rows.isEmpty && regular.map(\.id) == ["pile", "removed"])
        // Poistopino pysyy keskialueella (ei omaa paikkaa istumapaikan päällä); nostopakan jälkeen heti.
        #expect(TableLayout.centerOrder(regular, game: "paskahousu").map(\.id) == ["removed", "pile"])
        let withDeck = [PileView(id: "deck", label: "Pakka", count: 20)] + regular
        #expect(TableLayout.centerOrder(withDeck, game: "paskahousu").map(\.id) == ["deck", "removed", "pile"])
        #expect(TableLayout.centerOrder(withDeck, game: "kasino").map(\.id) == ["deck", "pile", "removed"])
        #expect(!TableLayout.showsPileCount(game: "paskahousu", pileID: "removed"))
        #expect(TableLayout.showsPileCount(game: "kasino", pileID: "removed"))
        let removed = piles[1]
        #expect(removed.visibleCards.isEmpty)
        #expect(removed.count - removed.visibleCards.count == 6)   // PileStackView: backStack(6)
        #expect(piles[0].visibleCards.map(\.code) == ["4H", "6H"])
    }

    @Test func turnTimer() {
        let now = Date(timeIntervalSince1970: 1_000_000)
        let iso = ISO8601DateFormatter().string(from: now.addingTimeInterval(30))
        #expect(TurnTimer.remaining(deadline: iso, now: now) == 30)
        #expect(TurnTimer.remaining(deadline: iso, now: now.addingTimeInterval(99)) == 0)
        #expect(TurnTimer.remaining(deadline: nil, now: now) == nil)
        #expect(TurnTimer.parse("2026-10-14T06:00:00.250Z") != nil)
        #expect(TurnTimer.progress(remaining: 15, total: 60) == 0.25)
        #expect(TurnTimer.progress(remaining: 15, total: 0) == 1)
        #expect(TurnTimer.text(75) == "1:15" && TurnTimer.text(9.2) == "10 s")
    }

    @Test func eventLines() {
        let play: JSONValue = .object(["type": "play", "player": 1, "cards": .array(["7H", "7S"])])
        #expect(EventLog.line(play, loc: .finnish, name: { "P\($0)" }) == "P1 pelasi ♥7 ♠7")
        let cap: JSONValue = .object(["type": "capture", "player": 0, "card": "TD", "take": .array(["5C", "5H"])])
        #expect(EventLog.line(cap, loc: .finnish, name: { "P\($0)" }) == "P0 otti ♦10 (♣5 ♥5)")
        let draw: JSONValue = .object(["type": "draw", "player": 2, "count": 3])
        #expect(EventLog.line(draw, loc: .finnish, name: { "P\($0)" }) == "P2 nosti ×3")
        let events = (0..<8).map { JSONValue.object(["type": "pass", "player": .int($0)]) }
        #expect(EventLog.lines(events, limit: 5, loc: .finnish, name: { "P\($0)" }).count == 5)
        #expect(EventLog.line(.object([:]), loc: .finnish, name: { _ in "" }) == nil)
    }
}

@Suite("Siirtovalinta")
struct MoveSelectionTests {
    let moves = [
        move("play", cards: ["7H"], label: "Pelaa ♥7"),
        move("play", cards: ["7H", "7S"], label: "Pelaa ♥7 ♠7"),
        move("seven", cards: ["7H"], extra: ["suit": "S"], label: "Seiska, maa pata"),
        move("seven", cards: ["7H"], extra: ["suit": "C"], label: "Seiska, maa risti"),
        move("play", cards: ["KD"], label: "Pelaa ♦K"),
        move("pickUp", label: "Ota pino"),
        move("tryDeck", label: "Kokeile pakkaa"),
    ]
    let h = { (s: String) in Card(s)! }

    @Test func noSelectionShowsCardlessMoves() {
        #expect(MoveSelection.matching(moves, selected: []).map(\.label) == ["Ota pino", "Kokeile pakkaa"])
    }

    @Test func selectionMatchesRegardlessOfOrder() {
        let m = MoveSelection.matching(moves, selected: [h("7S"), h("7H")])
        #expect(m.map(\.label) == ["Pelaa ♥7 ♠7"])
        #expect(MoveSelection.matching(moves, selected: [h("7H")]).count == 3)   // play + 2 × seven
        #expect(MoveSelection.matching(moves, selected: [h("2C")]).isEmpty)
    }

    @Test func dimming() {
        #expect(!MoveSelection.isDimmed(h("7H"), moves: moves, myTurn: true))
        #expect(MoveSelection.isDimmed(h("2C"), moves: moves, myTurn: true))
        #expect(!MoveSelection.isDimmed(h("2C"), moves: moves, myTurn: false))
        #expect(!MoveSelection.isDimmed(h("2C"), moves: [], myTurn: true))
        #expect(MoveSelection.playableCards(moves) == [h("7H"), h("7S"), h("KD")])
        #expect(MoveSelection.hasCardMoves(moves) && !MoveSelection.hasCardMoves([moves[5]]))
    }

    @Test func quickMoveOnlyWhenUnique() {
        #expect(MoveSelection.quickMove(for: h("KD"), in: moves)?.label == "Pelaa ♦K")
        #expect(MoveSelection.quickMove(for: h("7H"), in: moves) == nil)   // kolme yhden kortin siirtoa
        #expect(MoveSelection.quickMove(for: h("7S"), in: moves) == nil)   // vain parina
    }

    @Test func paskahousuTableAndHiddenMovesShowAsButtons() throws {
        let json = #"""
        [{"move":{"type":"playTable","card":"7H"},"label":"Lyö pöytäkortti ♥7"},
         {"move":{"type":"playTable","card":"KD"},"label":"Lyö pöytäkortti ♦K"}]
        """#
        let tm = try JSONDecoder().decode([LabeledMove].self, from: Data(json.utf8))
        #expect(MoveSelection.cards(of: tm[0]).isEmpty)
        #expect(MoveSelection.tableCards(of: tm[0]) == [h("7H")])
        // ilman valintaa pöytäkorttisiirrot eivät näy painikkeina; valinta suodattaa
        #expect(MoveSelection.matching(tm, selected: []).isEmpty)
        #expect(MoveSelection.hasCardMoves(tm))
        #expect(MoveSelection.matching(tm, selected: [], selectedTable: [h("KD")]).map(\.label) == ["Lyö pöytäkortti ♦K"])
        #expect(MoveSelection.playableTableCards(tm) == [h("7H"), h("KD")])
        #expect(MoveSelection.quickTableMove(for: h("KD"), in: tm)?.label == "Lyö pöytäkortti ♦K")
        let hidden = [move("playHidden", extra: ["slot": 0], label: "Käännä piilokortti 1"),
                      move("playHidden", extra: ["slot": 2], label: "Käännä piilokortti 3")]
        #expect(MoveSelection.matching(hidden, selected: []).map(\.label) == ["Käännä piilokortti 1", "Käännä piilokortti 3"])
        #expect(MoveSelection.quickMove(for: h("7H"), in: tm) == nil)
        #expect(!MoveSelection.isDimmed(h("7H"), moves: tm, myTurn: false))
    }

    @Test func autoAcceptHintOnlyWhenChallengeAndAcceptLegal() {
        #expect(MoveSelection.showsAutoAcceptHint([move("challenge"), move("accept")]))
        #expect(!MoveSelection.showsAutoAcceptHint([move("challenge")]))
        #expect(!MoveSelection.showsAutoAcceptHint([move("accept")]))
        #expect(!MoveSelection.showsAutoAcceptHint([]))
    }

    @Test func paskahousuMultiTableCardMoveShowsAsButton() throws {
        let json = #"""
        [{"move":{"type":"playTable","card":"9H"},"label":"Lyö pöytäkortti ♥9"},
         {"move":{"type":"playTable","tableCards":["9H","9S"]},"label":"Lyö pöytäkortit ♥9, ♠9"}]
        """#
        let tm = try JSONDecoder().decode([LabeledMove].self, from: Data(json.utf8))
        #expect(MoveSelection.matching(tm, selected: []).isEmpty)
        #expect(MoveSelection.matching(tm, selected: [], selectedTable: [h("9S"), h("9H")]).map(\.label) == ["Lyö pöytäkortit ♥9, ♠9"])
        #expect(MoveSelection.matching(tm, selected: [], selectedTable: [h("9H")]).map(\.label) == ["Lyö pöytäkortti ♥9"])
        #expect(MoveSelection.matching(tm, selected: [], selectedTable: [h("9S")]).isEmpty)   // ei laillinen yksin
        #expect(MoveSelection.matching(tm, selected: [h("9H")], selectedTable: [h("9H")]).isEmpty)   // käsi + pöytä ei sekoitu
        #expect(MoveSelection.quickMove(for: h("9H"), in: tm) == nil)
        #expect(MoveSelection.quickTableMove(for: h("9H"), in: tm)?.label == "Lyö pöytäkortti ♥9")
        #expect(MoveSelection.quickTableMove(for: h("9S"), in: tm) == nil)
        #expect(MoveSelection.selectedTableCards([2, 0, 5], pile: [h("9H"), h("3C"), h("9S")]) == [h("9H"), h("9S")])
    }

    @Test func offTurnChallengerCanActButIsNotOnTurn() {
        var s = TableSession(tableId: "t")
        s.mySeat = 0
        s.turn = TurnInfo(activeSeats: [1, 0], turnSeats: [1])
        #expect(s.canAct && !s.isMyTurn)
        s.turn = TurnInfo(activeSeats: [0])               // vanha palvelin: ei turnSeats-kenttää
        #expect(s.canAct && s.isMyTurn)
        s.turn = TurnInfo(activeSeats: [1])
        #expect(!s.canAct && !s.isMyTurn)
    }

    @Test func kasinoCaptureCarriesTakeSeparately() {
        let kasino = [move("capture", cards: ["TD"], extra: ["take": .array(["5C", "5H"])], label: "Ota 5+5"),
                      move("trail", cards: ["TD"], label: "Jätä pöytään")]
        #expect(MoveSelection.cards(of: kasino[0]) == [h("TD")])
        #expect(MoveSelection.quickMove(for: h("TD"), in: kasino) == nil)
        #expect(MoveSelection.matching(kasino, selected: [h("TD")]).count == 2)
    }

    @Test func spreadGridNeverOverlapsAndShrinksWithCount() {
        // 390 pt leveä keskialue, 60 pt kortit: 5 saraketta, 20 korttia -> pienennetty ja rivitetty, ei päällekkäin.
        let g = TableLayout.spreadGrid(count: 12, cardWidth: 60, available: 340)
        #expect(g.columns == 5 && g.rows == 3)
        #expect(TableLayout.spreadGrid(count: 0, cardWidth: 60, available: 340) == (0, 0))
        #expect(TableLayout.spreadScale(count: 8) == 1)
        #expect(TableLayout.spreadScale(count: 20) < TableLayout.spreadScale(count: 10))
        let cw = 60 * TableLayout.spreadScale(count: 20)
        let g2 = TableLayout.spreadGrid(count: 20, cardWidth: cw, available: 340)
        #expect(CGFloat(g2.columns) * (cw + 5) - 5 <= 340)
    }

    @Test func capturedPileSitsBesideSeatAndUsesStableScatterWithoutExactCount() {
        let tableWidth: CGFloat = 390
        let seat = CGPoint(x: tableWidth / 2, y: 390)
        let seatSize = CGSize(width: 92, height: 114)
        let pile = TableLayout.capturedPilePosition(
            seat: seat,
            seatSize: seatSize,
            pileSize: CGSize(width: 42, height: 58),
            tableWidth: tableWidth
        )
        #expect(abs(pile.x - seat.x) >= seatSize.width / 2)
        #expect(pile.x >= 21 && pile.x <= tableWidth - 21)

        #expect(CapturedPileLayout.layers(count: 0) == 0)
        #expect(CapturedPileLayout.layers(count: 9) == 9)
        #expect(CapturedPileLayout.layers(count: 30) == 12)
        let a = CapturedPileLayout.scatter(seed: "taken-0", index: 4)
        let b = CapturedPileLayout.scatter(seed: "taken-0", index: 4)
        #expect(a == b)
        #expect(abs(a.x) <= 5 && abs(a.y) <= 5 && abs(a.degrees) <= 8)
    }

    @Test func singleSumCaptureIsOfferedAsChoice() {
        let ten = move("capture", cards: ["TS"], extra: ["take": .array(["4H", "6S"])], label: "Ota 6+4")
        let opts = CaptureChoice.options(for: h("TS"), in: [ten, move("trail", cards: ["TS"], label: "Pöytään")])
        #expect(opts.count == 1 && CaptureChoice.isActive(opts, hasTrail: true))
        #expect(CaptureChoice.isActive(opts, hasTrail: false))
        #expect(!CaptureChoice.isActive([], hasTrail: false))
    }

    @Test func claimChoicesGroupBluffPlaysByRank() {
        let chars = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "T", "J", "Q", "K"]
        var moves = chars.reversed().map { move("play", cards: ["5H"], extra: ["claim": .string($0)], label: "Lyö ilmoita \($0)") }
        let pick = move("pickUp", label: "Nosta pino")
        moves.append(pick)
        let g = MoveSelection.claimChoices(moves)
        #expect(g.claims.map(\.rank) == Array(1...13))
        #expect(g.claims[9].move.label == "Lyö ilmoita T" && MoveSelection.claimRank(of: g.claims[0].move) == 1)
        #expect(g.others == [pick])
    }

    @Test func claimChoicesLeaveFewOrPlainMovesAlone() {
        let few = ["A", "5", "K"].map { move("play", cards: ["5H"], extra: ["claim": .string($0)]) }
        #expect(MoveSelection.claimChoices(few).claims.isEmpty && MoveSelection.claimChoices(few).others == few)
        let plain = (0..<6).map { move("play", cards: ["\($0 + 2)H"]) }       // ei claim-kenttää: tavallinen paskahousu
        #expect(MoveSelection.claimChoices(plain).claims.isEmpty && MoveSelection.claimChoices(plain).others == plain)
        #expect(MoveSelection.claimRank(of: move("challenge")) == nil)
    }

    @Test func claimRankText() {
        #expect(CardIndex.rankText(rank: 1, finnish: false) == "A" && CardIndex.rankText(rank: 1, finnish: true) == "1")
        #expect(CardIndex.rankText(rank: 10, finnish: false) == "10" && CardIndex.rankText(rank: 13, finnish: false) == "K")
    }

    @Test func cardIndexText() {
        #expect(CardIndex.rankText(h("AS"), finnish: true) == "1" && CardIndex.rankText(h("AS"), finnish: false) == "A")
        #expect(CardIndex.rankText(h("KS"), finnish: true) == "13" && CardIndex.rankText(h("QH"), finnish: true) == "12")
        #expect(CardIndex.rankText(h("TC"), finnish: false) == "10")
        #expect(CardIndex.faceLetter(h("JD")) == "J" && CardIndex.faceLetter(h("9D")) == nil)
        #expect(h("QH").finnishName == "hertta-rouva")
    }
}
