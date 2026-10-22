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

private func text(_ game: String, _ e: JSONValue, loc: EventLoc = .finnish) -> String? {
    EventText.line(game: game, event: e, loc: loc, name: names)
}

private func en(_ game: String, _ e: JSONValue) -> String? { text(game, e, loc: .english) }

@Suite("Pelikohtaiset tapahtumatekstit")
struct EventTextTests {
    @Test func paskahousu() {
        #expect(text("paskahousu", ev("burn", ["player": 0, "count": 4])) == "Pino kaatui!")
        #expect(text("paskahousu", ev("pickUp", ["player": 1, "count": 6])) == "P2 nosti pinon")
        #expect(text("paskahousu", ev("draw", ["player": 0, "count": 2])) == "P1 nosti 2 korttia")
        #expect(text("paskahousu", ev("out", ["player": 2])) == "P3 pääsi pois")
    }

    @Test func paskahousuAloittaja() {
        let e = ev("starter", ["player": 1, "card": .string("2H")])
        let fi = text("paskahousu", e) ?? ""
        #expect(fi.hasPrefix("P2 aloittaa (pienin punainen kortti):") && fi.contains("2"))
        let enText = en("paskahousu", e) ?? ""
        #expect(enText.hasPrefix("P2 starts (lowest red card):"))
    }

    @Test func paskahousuValepaska() {
        let one = ev("play", ["player": 0, "count": 1, "claim": .string("K"), "faceDown": .bool(true)])
        #expect(text("paskahousu", one) == "P1 löi 1 kortin kuvapuoli alas: K")
        #expect(en("paskahousu", one) == "P1 played 1 card face down: K")
        let two = ev("play", ["player": 1, "count": 2, "claim": .string("T"), "faceDown": .bool(true)])
        #expect(text("paskahousu", two) == "P2 löi 2 korttia kuvapuoli alas: 10")
        #expect(en("paskahousu", two) == "P2 played 2 cards face down: 10")
        let ch = ev("challenge", ["player": 1, "target": 0])
        #expect(text("paskahousu", ch) == "P2 epäili pelaajan P1 ilmoitusta: Valetta!")
        #expect(en("paskahousu", ch) == "P2 challenged P1's claim: Bluff!")
        #expect(text("paskahousu", ev("challenge", ["player": 1])) == "P2 epäili: Valetta!")
        #expect(en("paskahousu", ev("challenge", ["player": 1])) == "P2 challenged: Bluff!")
        let outCh = ev("challenge", ["player": 2, "target": 0, "outOfTurn": .bool(true)])
        #expect(text("paskahousu", outCh) == "P3 epäili vuoron ulkopuolelta pelaajan P1 ilmoitusta: Valetta!")
        #expect(en("paskahousu", outCh) == "P3 challenged P1's claim out of turn: Bluff!")
        #expect(text("paskahousu", ev("challenge", ["player": 2, "outOfTurn": .bool(true)])) == "P3 epäili vuoron ulkopuolelta: Valetta!")
        #expect(en("paskahousu", ev("challenge", ["player": 2, "outOfTurn": .bool(true)])) == "P3 challenged out of turn: Bluff!")
        #expect(text("paskahousu", ev("accept", ["player": 1])) == "P2 ei epäillyt")
        #expect(en("paskahousu", ev("accept", ["player": 1])) == "P2 did not challenge")
        let lie = ev("reveal", ["player": 0, "cards": .array([.string("7H")]), "claim": .string("K"), "lie": .bool(true)])
        #expect(text("paskahousu", lie) == "P1 jäi kiinni valheesta: ♥7")
        #expect(en("paskahousu", lie) == "P1 was caught lying: ♥7")
        let truth = ev("reveal", ["player": 0, "cards": .array([.string("7H")]), "claim": .string("7"), "lie": .bool(false)])
        #expect(text("paskahousu", truth) == "P1 puhui totta: ♥7")
        #expect(en("paskahousu", truth) == "P1 told the truth: ♥7")
    }

    @Test func paskahousuTableCardSwap() {
        let swap = ev("swap", ["player": 0, "cards": .array([.string("7H"), .string("KS")])])
        #expect(text("paskahousu", swap) == "P1 vaihtoi ♥7 ↔ ♠K")
        #expect(en("paskahousu", swap) == "P1 swapped ♥7 ↔ ♠K")
        #expect(text("paskahousu", ev("swap", ["player": 0])) == "P1 vaihtoi pöytäkortin")
        #expect(en("paskahousu", ev("swap", ["player": 0])) == "P1 swapped a table card")
        #expect(text("paskahousu", ev("ready", ["player": 1])) == "P2 on valmis")
        #expect(en("paskahousu", ev("ready", ["player": 1])) == "P2 is ready")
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

    @Test func ristikontraRedKingRejected() {
        let rev: JSONValue = .object(["card": "KH", "seat": 1, "team": 1])
        let e = ev("redKingRejected", ["player": 1, "card": "KD", "revealed": rev])
        #expect(text("ristikontra", e) == "P2 yritti pelata ♦K – ei sallittu: ♥K on jo pelattu")
        #expect(en("ristikontra", e) == "P2 tried to play ♦K – not allowed: ♥K has already been played")
        let bare = ev("redKingRejected", ["player": 0, "card": "KD"])
        #expect(text("ristikontra", bare) == "P1 yritti pelata ♦K – ei sallittu")
        #expect(en("ristikontra", bare) == "P1 tried to play ♦K – not allowed")
        #expect(text("ristikontra", ev("redKingRejected", ["player": 0])) == "P1 yritti pelata punaisen kurkon – ei sallittu")
        #expect(en("ristikontra", ev("redKingRejected", ["player": 0])) == "P1 tried to play a red king – not allowed")
    }

    @Test func ristiseiska() {
        #expect(text("ristiseiska", ev("aceEnd", ["player": 0, "end": "high", "value": 14])) == "P1 valitsi ässän arvoksi 14")
        #expect(text("ristiseiska", ev("close", ["player": 0, "suit": "H", "side": "low"])) == "Maan hertta alapuoli sulkeutui")
        #expect(text("ristiseiska", ev("give", ["player": 1, "to": 2])) == "P2 antoi kortin pelaajalle P3")
        #expect(text("ristiseiska", ev("take", ["player": 2, "from": 1])) == "P3 otti kortin pelaajalta P2")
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
        #expect(EventText.lines(game: "paskahousu", events: events, limit: 2, loc: .finnish, name: names)
                == ["P2 pääsi pois", "P3 nosti pinon"])
    }

    @Test func englishLocale() {
        #expect(en("paskahousu", ev("burn", ["player": 0])) == "The pile was burned!")
        #expect(en("paskahousu", ev("pickUp", ["player": 1])) == "P2 picked up the pile")
        #expect(en("paskahousu", ev("play", ["player": 0, "card": "7H"])) == "P1 played ♥7")
        #expect(en("paskahousu", ev("draw", ["player": 0, "count": 1])) == "P1 drew 1 card")
        #expect(en("paskahousu", ev("draw", ["player": 0, "count": 3])) == "P1 drew 3 cards")
        #expect(en("paskahousu", ev("draw", ["player": 0])) == "P1 drew a card")
        #expect(en("paskahousu", ev("drawn", ["visibleTo": .array([.int(0)])])) == "Someone drew cards")
        #expect(en("ristikontra", ev("trickWon", ["player": 1, "cards": .array([.string("7H"), .string("KS")]), "points": 10]))
                == "P2 won the trick: ♥7 ♠K (10 pts)")
        #expect(en("ristiseiska", ev("aceEnd", ["player": 0, "end": "low", "value": 1])) == "P1 chose the ace value 1")
        #expect(en("seiskanvaihto", ev("seven", ["player": 0, "suit": "H"])) == "P1 changed the suit to hearts")
        #expect(en("seiskanvaihto", ev("lappuPenalty", ["player": 0, "count": 2])) == "P1 got 2 cards as a slip penalty")
        #expect(en("seiskanvaihto", ev("reshuffle", ["count": 1])) == "The deck was reshuffled (1 card)")
        #expect(en("seiskanvaihto", ev("finish", ["winners": .array([.int(0), .int(2)])])) == "Out: P1, P3")
        #expect(en("marjapussi", ev("declare", ["player": 2, "suit": "S", "kind": "trump"])) == "P3 declared trump: spades")
        #expect(en("marjapussi", ev("answer", ["player": 1, "suit": .null])) == "P2 answered: no")
        #expect(en("marjapussi", ev("trick", ["cards": .array([.string("AH")])])) == "Someone won the trick: ♥A")
        #expect(en("ramina", ev("burn", ["player": 1, "lostScore": 1])) == "P2 burned and lost 1 point")
        #expect(en("ramina", ev("burn", ["player": 1, "lostScore": 5])) == "P2 burned and lost 5 points")
        #expect(en("ramina", ev("chip", ["player": 0, "reason": "x", "pot": 4])) == "P1 paid into the pot (x), pot: 4")
        #expect(en("ramina", ev("trump", ["suit": "D"])) == "Trump: diamonds")
        #expect(en("ramina", ev("voidDeal")) == "Deal voided, nobody took part")
        #expect(en("kasino", ev("capture", ["player": 0, "card": "7H", "take": .array([.string("7S")])])) == "P1 took ♥7 (♠7)")
        #expect(en("kasino", ev("build", ["player": 0, "card": "4H", "value": 9, "multi": true])) == "P1 made a multiple build of 9 ♥4")
        #expect(en("kasino", ev("mokki", ["player": 0])) == "P1 made a sweep")
        #expect(en("kasino", ev("newDeal", ["deckCount": 44])) == "New deal (44 cards in the deck)")
        #expect(en("kasino", ev("dealScore", ["points": 7])) == "Deal points: 7")
        #expect(en("kasino", ev("gameEnd")) == "Game over")
        // Yleinen varamuoto
        #expect(en("tuntematon", ev("burn", ["player": 0, "count": 4])) == "P1 burned the pile ×4")
    }

    @Test func englishDiffersFromFinnishForEveryEvent() {
        let cases: [(String, JSONValue)] = [
            ("paskahousu", ev("out", ["player": 0])), ("ristikontra", ev("gameOver")),
            ("ristiseiska", ev("continue", ["player": 0])), ("seiskanvaihto", ev("pass", ["player": 0])),
            ("marjapussi", ev("deal_end")), ("ramina", ev("lonePlayer", ["player": 0, "score": 3])),
            ("kasino", ev("sweepRest", ["player": 0])), ("kasino", ev("roundScore")),
        ]
        for (g, e) in cases {
            #expect(text(g, e) != en(g, e))
        }
    }
}
