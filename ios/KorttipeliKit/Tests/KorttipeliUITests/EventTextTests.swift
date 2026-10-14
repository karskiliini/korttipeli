import Testing
import Foundation
import KorttipeliCore
@testable import KorttipeliUI

private func names(_ i: Int) -> String { "P\(i + 1)" }

private func ev(_ type: String, _ extra: [String: JSONValue] = [:]) -> JSONValue {
    var o: [String: JSONValue] = ["type": .string(type)]
    for (k, v) in extra { o[k] = v }
    return .object(o)
}

private func text(_ game: String, _ e: JSONValue) -> String? {
    EventText.line(game: game, event: e, name: names)
}

@Suite("Pelikohtaiset tapahtumatekstit")
struct EventTextTests {
    @Test func paskahousu() {
        #expect(text("paskahousu", ev("burn", ["player": 0, "count": 4])) == "Pino kaatui!")
        #expect(text("paskahousu", ev("pickUp", ["player": 1, "count": 6])) == "P2 nosti pinon")
        #expect(text("paskahousu", ev("draw", ["player": 0, "count": 2])) == "P1 nosti 2 korttia")
        #expect(text("paskahousu", ev("out", ["player": 2])) == "P3 pääsi pois")
    }

    @Test func paskahousuPrivateDrawHidesCards() {
        let e = ev("drawn", ["player": 0, "cards": .array([.string("7H")]), "visibleTo": .array([.int(0)])])
        #expect(text("paskahousu", e) == "P1 nosti kortteja")
    }

    @Test func ristikontra() {
        #expect(text("ristikontra", ev("trickWon", ["player": 1, "cards": .array([.string("7H"), .string("KS")]), "points": 10]))
                == "P2 voitti tikin: ♥7 ♠K (10 p)")
        #expect(text("ristikontra", ev("play", ["player": 0, "card": "AD", "fromDeck": true])) == "P1 pelasi pakasta ♦A")
        #expect(text("ristikontra", ev("gameOver", ["summary": "Joukkue A voitti"])) == "Peli päättyi: Joukkue A voitti")
    }

    @Test func ristiseiska() {
        #expect(text("ristiseiska", ev("aceEnd", ["player": 0, "end": "high"])) == "P1 asetti ässän suureksi")
        #expect(text("ristiseiska", ev("win", ["player": 2])) == "P3 voitti kierroksen")
    }

    @Test func seiskanvaihto() {
        #expect(text("seiskanvaihto", ev("seven", ["player": 0, "cards": .array([.string("7D")]), "suit": "H"]))
                == "P1 vaihtoi maaksi hertta")
        #expect(text("seiskanvaihto", ev("play", ["player": 1, "cards": .array([.string("9C")])])) == "P2 pelasi ♣9")
        #expect(text("seiskanvaihto", ev("reverse", ["player": 0])) == "P1 vaihtoi kierroksen suunnan")
    }

    @Test func marjapussi() {
        #expect(text("marjapussi", ev("declare", ["player": 2, "suit": "S", "kind": "trump"])) == "P3 ilmoitti valtin: pata")
        #expect(text("marjapussi", ev("ask", ["player": 0, "kind": "half", "suit": "H"])) == "P1 kysyi maan hertta toista puolta")
        #expect(text("marjapussi", ev("answer", ["player": 1, "suit": .null])) == "P2 vastasi: ei")
        #expect(text("marjapussi", ev("trick", ["winner": 3, "cards": .array([.string("AH"), .string("TH")])]))
                == "P4 voitti tikin: ♥A ♥10")
    }

    @Test func ramina() {
        #expect(text("ramina", ev("decision", ["player": 0, "decision": "rest"])) == "P1 huilaa")
        #expect(text("ramina", ev("burn", ["player": 1, "lostScore": 5])) == "P2 paloi ja menetti 5 pistettä")
        #expect(text("ramina", ev("win", ["player": 2, "pot": 3])) == "P3 voitti pelin, potti 3")
        #expect(text("ramina", ev("voidDeal")) == "Jako mitätöitiin, kukaan ei osallistunut")
    }

    @Test func kasinoAndLaistokasino() {
        let capture = ev("capture", ["player": 0, "card": "7H", "take": .array([.string("7S")])])
        #expect(text("kasino", capture) == "P1 otti ♥7 (♠7)")
        #expect(text("laistokasino", ev("trail", ["player": 1, "card": "2C"])) == "P2 jätti pöytään ♣2")
        #expect(text("kasino", ev("build", ["player": 0, "card": "4H", "value": 9, "multi": false])) == "P1 teki rakennuksen 9 ♥4")
        #expect(text("kasino", ev("buildIncrease", ["player": 1, "card": "2C", "value": 11])) == "P2 korotti rakennuksen arvoon 11 ♣2")
        #expect(text("kasino", ev("mokki",["player": 0, "mokit": .array([])])) == "P1 teki mökin")
    }

    @Test func unknownTypeUsesGenericFormat() {
        #expect(text("paskahousu", ev("mystery", ["player": 0])) == "P1 mystery")
        #expect(text("paskahousu", ev("play", ["player": 0, "cards": .array([.string("7H")])])) == "P1 pelasi ♥7")
    }

    @Test func unknownGameUsesGenericFormat() {
        #expect(text("tuntematon", ev("burn", ["player": 0, "count": 4])) == "P1 poltti pinon ×4")
        #expect(text("tuntematon", ev("play", ["player": 1, "card": "9S"])) == "P2 pelasi ♠9")
    }

    @Test func eventWithoutTypeYieldsNil() {
        #expect(text("paskahousu", .object(["player": .int(0)])) == nil)
    }

    @Test func linesKeepLastEvents() {
        let events = [ev("burn", ["player": 0]), ev("out", ["player": 1]), ev("pickUp", ["player": 2])]
        #expect(EventText.lines(game: "paskahousu", events: events, limit: 2, name: names)
                == ["P2 pääsi pois", "P3 nosti pinon"])
    }
}
