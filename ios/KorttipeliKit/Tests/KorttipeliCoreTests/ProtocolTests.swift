import Foundation
import Testing
@testable import KorttipeliCore

@Suite("Protokollan dekoodaus (oikean palvelimen JSON)")
struct ProtocolDecodeTests {
    @Test func labeledMovePreservesPresentationDetails() throws {
        let json = #"{"move":{"type":"capture","cards":["JH"],"take":["JS"]},"label":"Ota","details":{"captureGroups":[["JS"]],"captureValue":11,"mokki":true}}"#
        let move = try JSONDecoder().decode(LabeledMove.self, from: Data(json.utf8))
        let encoded = String(decoding: try JSONEncoder().encode(move), as: UTF8.self)
        #expect(encoded.contains("captureGroups"))
        #expect(encoded.contains("\"mokki\":true"))
    }

    @Test func moderationTypesCodeAsServerContract() throws {
        let enc = JSONEncoder(); enc.outputFormatting = [.sortedKeys]
        let r = ReportRequest(reportedUserId: "u2", tableId: "t1", text: "x", reason: .harassment)
        #expect(String(decoding: try enc.encode(r), as: UTF8.self) == #"{"reason":"harassment","reportedUserId":"u2","tableId":"t1","text":"x"}"#)
        #expect(ReportReason.allCases.map(\.rawValue) == ["offensive", "harassment", "spam", "other"])
        let b = try JSONDecoder().decode(BlocksResponse.self, from: Data(#"{"blocked":[{"id":"u2","displayName":"Ville","avatarId":"mozart"}]}"#.utf8))
        #expect(b.blocked == [UserSummary(id: "u2", displayName: "Ville", avatarId: "mozart")])
        #expect(String(decoding: try enc.encode(BlockRequest(userId: "u2")), as: UTF8.self) == #"{"userId":"u2"}"#)
    }

    @Test func welcome() throws {
        let msg = try ProtocolCoding.decodeServer(Fixture.data("welcome"))
        guard case .welcome(let w) = msg else { Issue.record("ei welcome"); return }
        #expect(w.protocolVersion == 1)
        #expect(w.user.displayName == "Testi")
        #expect(w.user.avatarId == "napoleon")
        #expect(w.games.count >= 4)
        let pas = try #require(w.games.first { $0.id == "paskahousu" })
        #expect(pas.name == "Paskahousu")
        #expect(pas.minPlayers == 2 && pas.maxPlayers == 8)
        #expect(pas.presets.map(\.id).contains("perinteinen"))
        // skeemakenttien järjestys säilyy palvelimen mukaisena
        #expect(Array(pas.configSchema.order.prefix(3)) == ["handSize", "aceIsHigh14", "hardTwo"])
        let hs = try #require(pas.configSchema.properties["handSize"])
        #expect(hs.type == .integer)
        #expect(hs.enum == [.int(5), .int(6)])
        #expect(hs.enumTitles == ["5 korttia", "6 korttia"])
        #expect(hs.default == .int(5))
        let mm = try #require(pas.configSchema.properties["multiCardMaxRank"])
        #expect(mm.minimum == 3 && mm.maximum == 15)
    }

    @Test func gamesRestOrderAndReadOnly() throws {
        let games = try ProtocolCoding.decodeGames(Fixture.data("games"))
        #expect(games.count >= 4)
        let laisto = try #require(games.first { $0.id == "laistokasino" })
        let ro = laisto.configSchema.properties.values.filter(\.readOnly)
        #expect(!ro.isEmpty)
        for g in games {
            #expect(g.configSchema.order.count == g.configSchema.properties.count)
            #expect(Set(g.configSchema.order) == Set(g.configSchema.properties.keys))
        }
    }

    @Test func lobbyTable() throws {
        let msg = try ProtocolCoding.decodeServer(Fixture.data("lobby_table"))
        guard case .lobbyTable(let t) = msg else { Issue.record("ei lobby.table"); return }
        #expect(t.gameType == "paskahousu")
        #expect(t.seats.count == 3)
        #expect(t.filledSeats == 1 && t.freeSeats == 2)
        #expect(t.status == .waiting)
        #expect(t.visibility == .public)
        #expect(t.number == 1)
        #expect(t.configSummary.first == "Kädessä kortteja: 5 korttia")
        #expect(t.variantConfig["hardTwo"] == .bool(true))
        #expect(t.seats[0].user?.displayName == "Testi")
        #expect(t.seats[1].isEmpty)
    }

    @Test func tableState() throws {
        let msg = try ProtocolCoding.decodeServer(Fixture.data("table_state"))
        guard case .tableState(let s) = msg else { Issue.record("ei table.state"); return }
        #expect(s.mySeat == 0)
        #expect(!s.spectating)
        #expect(s.table.id.count > 10)
    }

    @Test func gameViewWithoutMoves() throws {
        let msg = try ProtocolCoding.decodeServer(Fixture.data("game_view"))
        guard case .gameView(let g) = msg else { Issue.record("ei game.view"); return }
        #expect(g.seq == 0)
        #expect(g.turn.activeSeats == [1])
        #expect(g.turn.deadline == nil)
        let base = g.view.base
        #expect(base.game == "paskahousu")
        #expect(base.viewer == .seat(0))
        #expect(base.phase == "playing")
        #expect(base.numPlayers == 3 && base.players.count == 3)
        #expect(base.players[0].hand == ["5H", "5S", "9D", "JD", "QC"])
        #expect(base.players[1].hand == nil)
        #expect(base.players[1].handCount == 5)
        #expect(base.players[0].info?["ulkona"] == .bool(false))
        #expect(base.piles.map(\.id) == ["deck", "pile", "removed"])
        #expect(base.piles[0].label == "Pakka" && base.piles[0].count == 37)
        #expect(base.status == "Paikan 2 vuoro: pöytä tyhjä")
        #expect(g.view.legalMoves.isEmpty)
        // pelikohtaiset kentät säilyvät raakana
        #expect(g.view.raw["current"] == .int(1))
        #expect(g.view.raw["dead"] == .bool(false))
    }

    @Test func turnInfoTurnSeatsOptional() throws {
        let withTurn = try JSONDecoder().decode(TurnInfo.self, from: Data(#"{"activeSeats":[1,0],"turnSeats":[1],"deadline":null}"#.utf8))
        #expect(withTurn.activeSeats == [1, 0] && withTurn.effectiveTurnSeats == [1])
        let old = try JSONDecoder().decode(TurnInfo.self, from: Data(#"{"activeSeats":[2],"deadline":null}"#.utf8))
        #expect(old.turnSeats == nil && old.effectiveTurnSeats == [2])
    }

    @Test func gameViewWithMoves() throws {
        let msg = try ProtocolCoding.decodeServer(Fixture.data("game_view_moves"))
        guard case .gameView(let g) = msg else { Issue.record("ei game.view"); return }
        #expect(g.seq == 2)
        #expect(g.view.legalMoves.count == 2)
        #expect(g.view.legalMoves[0].label == "Kokeile pakasta")
        #expect(g.view.legalMoves[0].move == .object(["type": "tryDeck"]))
        #expect(g.view.legalMoves[1].move["type"] == "pickUp")
    }

    @Test func gameEvent() throws {
        let msg = try ProtocolCoding.decodeServer(Fixture.data("game_event"))
        guard case .gameEvent(_, let seq, let events) = msg else { Issue.record("ei game.event"); return }
        #expect(seq == 1)
        #expect(events.count == 2)
        #expect(events[0]["type"] == "play")
        #expect(events[0]["cards"] == .array(["9S"]))
    }

    @Test func tolerantDecoding() throws {
        // tuntematon viestityyppi
        let unk = try ProtocolCoding.decodeServer(Data(#"{"type":"jotain.uutta","x":1}"#.utf8))
        #expect(unk == .unknown(type: "jotain.uutta"))
        // tuntemattomia kenttiä ja puuttuvia valinnaisia kenttiä
        let json = #"""
        {"type":"lobby.table","extra":true,"table":{"id":"t1","gameType":"kasino","gameName":"Kasino",
        "variantConfig":{},"configSummary":[],"seats":[{"index":0,"user":null,"isBot":false,"connected":false,"uusi":5}],
        "visibility":"public","status":"jokinUusi","spectatorCount":0,"turnTimeoutSec":0,
        "createdBy":"u","createdAt":"x","tulevaisuus":{"a":1}}}
        """#
        guard case .lobbyTable(let t) = try ProtocolCoding.decodeServer(Data(json.utf8)) else { Issue.record(); return }
        #expect(t.status == .waiting)       // tuntematon tila → oletus
        #expect(t.number == nil)
        #expect(t.spectatorDelayMoves == 0)
        #expect(t.seats[0].autopilot == false)
        #expect(t.seats[0].botAvatarId == nil)      // vanha palvelin: kenttä puuttuu
        let botJson = #"{"index":1,"user":null,"isBot":true,"connected":true,"botAvatarId":"tesla"}"#
        let bot = try JSONDecoder().decode(SeatInfo.self, from: Data(botJson.utf8))
        #expect(bot.isBot && bot.botAvatarId == "tesla")
        let again = try JSONDecoder().decode(SeatInfo.self, from: JSONEncoder().encode(bot))
        #expect(again == bot)
        // tuntematon virhekoodi ja ilmoituslaji
        let err = try ProtocolCoding.decodeServer(Data(#"{"type":"error","reqId":"a","code":"uusi_koodi","message":"Hups"}"#.utf8))
        #expect(err == .error(reqId: "a", code: .unknown, message: "Hups"))
        let notice = try ProtocolCoding.decodeServer(Data(#"{"type":"table.notice","tableId":"t","kind":"autopilot_on","seat":2,"message":"m"}"#.utf8))
        guard case .tableNotice(let n) = notice else { Issue.record(); return }
        #expect(n.kind == .autopilotOn && n.seat == 2)
    }

    @Test func serverMsgFieldsDecodeAndRoundTrip() throws {
        func dec(_ s: String) throws -> ServerMessage { try ProtocolCoding.decodeServer(Data(s.utf8)) }
        let err = try dec(#"{"type":"error","reqId":"a","code":"not_found","message":"Pöytää ei löydy","msg":{"key":"srv.table.notFound"}}"#)
        #expect(err == .error(reqId: "a", code: .notFound, message: "Pöytää ei löydy", msg: Msg(key: "srv.table.notFound")))
        let stale = try dec(#"{"type":"error","code":"stale_move","message":"x","msg":{"key":"srv.game.stale","params":{"seq":3,"current":5}}}"#)
        guard case .error(_, _, _, let m?) = stale else { Issue.record("msg puuttuu"); return }
        #expect(m.key == "srv.game.stale" && m.params["seq"]?.intValue == 3)
        let notice = try dec(#"{"type":"table.notice","tableId":"t","kind":"turn_reminder","seat":1,"message":"m","msg":{"key":"srv.notice.turnReminder"}}"#)
        guard case .tableNotice(let n) = notice else { Issue.record(); return }
        #expect(n.msg == Msg(key: "srv.notice.turnReminder"))
        let banned = try dec(#"{"type":"table.banned","tableId":"t","message":"x","msg":{"key":"srv.table.bannedNotice"}}"#)
        #expect(banned == .tableBanned(tableId: "t", message: "x", msg: Msg(key: "srv.table.bannedNotice")))
        // vanha palvelin: ei msg-kenttää
        #expect(try dec(#"{"type":"error","code":"internal","message":"x"}"#) == .error(reqId: nil, code: .internal, message: "x", msg: nil))
        for original in [err, stale, notice, banned] {
            let again = try ProtocolCoding.decodeServer(try JSONEncoder().encode(original))
            #expect(again == original)
        }
    }

    @Test func simpleServerMessages() throws {
        func dec(_ s: String) throws -> ServerMessage { try ProtocolCoding.decodeServer(Data(s.utf8)) }
        #expect(try dec(#"{"type":"ok","reqId":"r1","tableId":"abc"}"#) == .ok(reqId: "r1", tableId: "abc"))
        #expect(try dec(#"{"type":"ok","reqId":"r1"}"#) == .ok(reqId: "r1", tableId: nil))
        #expect(try dec(#"{"type":"pong"}"#) == .pong)
        #expect(try dec(#"{"type":"lobby.tableRemoved","tableId":"x"}"#) == .lobbyTableRemoved(tableId: "x"))
        #expect(try dec(#"{"type":"lobby.snapshot","tables":[]}"#) == .lobbySnapshot([]))
        let over = try dec(#"{"type":"game.over","tableId":"t","result":{"winners":[0],"losers":[1],"scores":[3,1.5],"summary":"Paikka 2 on paskahousu","details":{"a":1}}}"#)
        guard case .gameOver(_, let r) = over else { Issue.record(); return }
        #expect(r.winners == [0] && r.losers == [1] && r.scores == [3, 1.5])
        #expect(r.details?["a"] == .int(1))
        let spectator = try dec(#"{"type":"game.view","tableId":"t","seq":4,"view":{"game":"x","viewer":"spectator","numPlayers":2,"phase":"finished","result":null,"activePlayers":[],"players":[],"piles":[],"legalMoves":[]},"turn":{"activeSeats":[],"deadline":"2026-10-14T10:00:00.000Z"}}"#)
        guard case .gameView(let g) = spectator else { Issue.record(); return }
        #expect(g.view.base.viewer == .spectator)
        #expect(g.turn.deadline != nil)
    }
}

@Suite("Protokollan koodaus ja kierrokset")
struct ProtocolRoundTripTests {
    private func json(_ m: ClientMessage) throws -> [String: Any] {
        try JSONSerialization.jsonObject(with: ProtocolCoding.encodeClient(m)) as! [String: Any]
    }

    @Test func clientMessageShapes() throws {
        let hello = try json(.hello(reqId: "r1", protocolVersion: 1))
        #expect(hello["type"] as? String == "hello" && hello["reqId"] as? String == "r1" && hello["protocolVersion"] as? Int == 1)

        let sub = try json(.lobbySubscribe(reqId: nil, gameType: nil))
        #expect(sub["type"] as? String == "lobby.subscribe")
        #expect(sub["reqId"] == nil && sub["gameType"] == nil)

        let create = try json(.tableCreate(reqId: "q1", CreateTableRequest(
            gameType: "paskahousu", variantConfig: ["handSize": 6, "hardTwo": true], seats: 3,
            visibility: .private, turnTimeoutSec: 60, fillWithBots: true)))
        #expect(create["type"] as? String == "table.create")
        #expect(create["gameType"] as? String == "paskahousu")
        #expect(create["seats"] as? Int == 3)
        #expect(create["visibility"] as? String == "private")
        #expect(create["turnTimeoutSec"] as? Int == 60)
        #expect(create["fillWithBots"] as? Bool == true)
        #expect(create["devScenario"] == nil)
        let scen = try json(.tableCreate(reqId: nil, CreateTableRequest(gameType: "paskahousu", variantConfig: [:], seats: 2, devScenario: "paskahousu-hidden")))
        #expect(scen["devScenario"] as? String == "paskahousu-hidden")
        let cfg = create["variantConfig"] as? [String: Any]
        #expect(cfg?["handSize"] as? Int == 6 && cfg?["hardTwo"] as? Bool == true)

        let move = try json(.gameMove(reqId: "q2", tableId: "t", move: .object(["type": "play", "cards": .array(["5H", "5S"])]), seq: 7))
        #expect(move["type"] as? String == "game.move" && move["seq"] as? Int == 7 && move["tableId"] as? String == "t")
        #expect((move["move"] as? [String: Any])?["type"] as? String == "play")
        #expect((move["move"] as? [String: Any])?["cards"] as? [String] == ["5H", "5S"])

        let join = try json(.tableJoin(reqId: nil, tableId: "t", seat: nil))
        #expect(join["seat"] == nil)
    }

    @Test func spectatorModerationMessagesMatchServerContract() throws {
        let mute = try json(.tableMute(reqId: "r", tableId: "t1", userId: "u9"))
        #expect(mute["type"] as? String == "table.mute" && mute["tableId"] as? String == "t1" && mute["userId"] as? String == "u9")
        #expect(try json(.tableUnmute(reqId: nil, tableId: "t1", userId: "u9"))["type"] as? String == "table.unmute")
        let ban = try json(.tableBan(reqId: nil, tableId: "t1", userId: "u9"))
        #expect(ban["type"] as? String == "table.ban" && ban["reqId"] == nil)
    }

    @Test func tableStateDecodesSpectatorsAndBanned() throws {
        let fixture = try JSONSerialization.jsonObject(with: Fixture.data("table_state")) as! [String: Any]
        var withSpectators = fixture
        withSpectators["spectators"] = [["user": ["id": "u9", "displayName": "Kati", "avatarId": "curie"], "muted": true]]
        let data = try JSONSerialization.data(withJSONObject: withSpectators)
        guard case .tableState(let s) = try ProtocolCoding.decodeServer(data) else { Issue.record("ei table.state"); return }
        #expect(s.spectators == [SpectatorInfo(user: UserSummary(id: "u9", displayName: "Kati", avatarId: "curie"), muted: true)])
        // vanha palvelin: kenttä puuttuu -> tyhjä lista
        guard case .tableState(let old) = try ProtocolCoding.decodeServer(Fixture.data("table_state")) else { Issue.record("ei table.state"); return }
        #expect(old.spectators.isEmpty)

        let banned = try ProtocolCoding.decodeServer(Data(#"{"type":"table.banned","tableId":"t1","message":"x"}"#.utf8))
        #expect(banned == .tableBanned(tableId: "t1", message: "x"))
        #expect(try ProtocolCoding.decodeServer(JSONEncoder().encode(banned)) == banned)
    }

    @Test func clientMessageRoundTrip() throws {
        let all: [ClientMessage] = [
            .hello(reqId: "a", protocolVersion: 1),
            .lobbySubscribe(reqId: "b", gameType: "kasino"),
            .lobbyUnsubscribe(reqId: nil),
            .tableCreate(reqId: "c", CreateTableRequest(gameType: "kasino", variantConfig: ["x": 1], seats: 2, visibility: .public, turnTimeoutSec: 0, fillWithBots: false, spectatorDelayMoves: 3, devScenario: "s")),
            .tableJoin(reqId: "d", tableId: "t", seat: 2),
            .tableLeave(reqId: "e", tableId: "t"),
            .tableSpectate(reqId: "f", tableId: "t"),
            .tableAddBot(reqId: "g", tableId: "t", seat: nil),
            .tableStart(reqId: "h", tableId: "t"),
            .tableRematch(reqId: "r", tableId: "t"),
            .gameMove(reqId: "i", tableId: "t", move: .object(["type": "pickUp"]), seq: 3),
            .gameResync(reqId: "j", tableId: "t"),
            .chatSend(reqId: "k", tableId: "t", text: "moi"),
            .tableMute(reqId: "l", tableId: "t", userId: "u1"),
            .tableUnmute(reqId: "m", tableId: "t", userId: "u1"),
            .tableBan(reqId: "n", tableId: "t", userId: "u1"),
            .ping(reqId: nil),
        ]
        for m in all {
            let data = try ProtocolCoding.encodeClient(m)
            #expect(try JSONDecoder().decode(ClientMessage.self, from: data) == m, "\(m.type)")
            #expect(m.withReqId("z").reqId == "z")
        }
    }

    @Test func serverMessageRoundTrip() throws {
        for name in ["welcome", "lobby_table", "table_state", "game_event", "game_view", "game_view_moves"] {
            let first = try ProtocolCoding.decodeServer(Fixture.data(name))
            let encoded = try JSONEncoder().encode(first)
            let second = try ProtocolCoding.decodeServer(encoded)
            // skeemajärjestys ei kulje enkoodauksen läpi (sanakirja) → verrataan muun sisällön osalta
            if case .welcome(var a) = first, case .welcome(var b) = second {
                for i in a.games.indices { a.games[i].configSchema.order = []; b.games[i].configSchema.order = [] }
                #expect(a == b)
            } else {
                #expect(first == second, "\(name)")
            }
        }
    }

    @Test func jsonValueNumbers() throws {
        let v = try JSONDecoder().decode(JSONValue.self, from: Data(#"{"a":1,"b":1.5,"c":true,"d":null,"e":[1,"x"]}"#.utf8))
        #expect(v["a"] == .int(1) && v["b"] == .double(1.5) && v["c"] == .bool(true) && v["d"] == .null)
        #expect(v["e"]?.arrayValue?.count == 2)
        #expect(v["a"]?.intValue == 1 && v["b"]?.intValue == nil)
    }
}
