import Testing
import Foundation
import KorttipeliCore
@testable import KorttipeliUI

private func tryMove(_ c: String) -> LabeledMove {
    LabeledMove(move: .object(["type": "tryRedKing", "cards": .array([.string(c)])]), label: "Yritä pelata ruutu-kuningas")
}
private func playMove(_ c: String) -> LabeledMove {
    LabeledMove(move: .object(["type": "play", "cards": .array([.string(c)])]), label: "Pelaa \(c)")
}
private func rejected(revealed: JSONValue) -> JSONValue {
    .object(["type": "redKingRejected", "player": 1, "card": "KD", "revealed": revealed])
}

@Suite("Ristikontra: punaisen kurkon hylkäys")
struct RedKingRejectionTests {
    @Test func forbiddenKingSelectsAndSendsTryRedKing() {
        let moves = [tryMove("KD"), playMove("7S")]
        let kd = Card("KD")!
        #expect(MoveSelection.playableCards(moves).contains(kd))
        #expect(!MoveSelection.isDimmed(kd, moves: moves, myTurn: true))
        #expect(MoveSelection.matching(moves, selected: [kd]).map { $0.move["type"]?.stringValue } == ["tryRedKing"])
        #expect(MoveSelection.quickMove(for: kd, in: moves)?.move["type"]?.stringValue == "tryRedKing")
        // Ilman valintaa ei erillistä "yritä"-painiketta.
        #expect(MoveSelection.matching(moves, selected: []).isEmpty)
    }

    @Test func parsesRevealedWithSeat() throws {
        let e = rejected(revealed: .object(["card": "KH", "seat": 1, "team": 1]))
        let r = try #require(RedKingRejection.parse(e))
        #expect(r.player == 1 && r.card == Card("KD")! && r.revealed == Card("KH")!)
        #expect(r.revealedSeat == 1 && r.revealedTeam == 1 && r.revealPileID == "won1")
    }

    @Test func parsesRevealedStillInTrick() throws {
        let r = try #require(RedKingRejection.parse(rejected(revealed: .object(["card": "KH", "seat": .null, "team": .null]))))
        #expect(r.revealed == Card("KH")! && r.revealedSeat == nil && r.revealPileID == nil)
        #expect(RedKingRejection.parse(.object(["type": "play", "card": "KD"])) == nil)
    }

    @Test func latestPicksNewest() throws {
        let a = rejected(revealed: .object(["card": "KH", "seat": 0, "team": 0]))
        let b = JSONValue.object(["type": "redKingRejected", "player": 2, "card": "KH", "revealed": .object(["card": "KD", "seat": 3, "team": 1])])
        let r = try #require(RedKingRejection.latest(in: [a, .object(["type": "play"]), b]))
        #expect(r.player == 2)
        #expect(RedKingRejection.latest(in: [.object(["type": "play"])]) == nil)
    }

    @Test func timelineFlipsOpenHoldsAndCloses() {
        typealias T = RedKingTimeline
        #expect(T.flipAngle(0, reduceMotion: false) == 0)
        #expect(!T.showsFace(T.flipOpenStart, reduceMotion: false))
        #expect(T.flipAngle(T.flipOpenEnd, reduceMotion: false) == 180)
        // Kuvapuoli näkyvissä vähintään 1,5 s ja enintään 2,2 s (kulma > 90°).
        let step = 0.01
        let faceTime = stride(from: 0.0, to: T.total, by: step).filter { T.showsFace($0, reduceMotion: false) }.count
        #expect(Double(faceTime) * step >= 1.5 && Double(faceTime) * step <= 2.2)
        #expect(T.flipAngle(T.flipCloseEnd, reduceMotion: false) == 0)
        #expect(T.flipAngle(T.total, reduceMotion: false) == 0)
        #expect(!T.isFinished(T.total - 0.01, reduceMotion: false) && T.isFinished(T.total, reduceMotion: false))
    }

    @Test func timelineLiftAndShake() {
        typealias T = RedKingTimeline
        #expect(T.lift(0, reduceMotion: false) == 0)
        #expect(T.lift(T.riseEnd, reduceMotion: false) == 1)
        #expect(T.lift(T.holdEnd, reduceMotion: false) == 1)
        #expect(T.lift(T.returnEnd, reduceMotion: false) == 0)   // kortti palaa käteen
        #expect(T.shake(0.7, reduceMotion: false) != 0)
        #expect(T.shake(T.shakeEnd, reduceMotion: false) == 0)
    }

    @Test func reduceMotionIsStatic() {
        typealias T = RedKingTimeline
        for t in stride(from: 0.0, to: T.reducedTotal, by: 0.2) {
            #expect(T.shake(t, reduceMotion: true) == 0)
            #expect(T.lift(t, reduceMotion: true) == 1)
            #expect(T.flipAngle(t, reduceMotion: true) == 180)   // kuvapuoli suoraan, ei käännösliikettä
            #expect(T.showsLabel(t, reduceMotion: true))
        }
        #expect(T.isFinished(T.reducedTotal, reduceMotion: true))
        #expect(T.reducedTotal >= 1.5)
    }
}

@Suite("Ristikontra: hylätyn kortin sijoitus")
struct RedKingAttemptPositionTests {
    @Test func attemptCardSitsBesideSeatTowardsCenterLine() {
        let w: CGFloat = 400
        let bottom = TableLayout.redKingAttemptPosition(seat: CGPoint(x: 200, y: 700), seatWidth: 100, tableWidth: w)
        #expect(bottom.x > 200 + 50 && bottom.y == 700) // keskilinjalla oikealle, ei avatarin päälle
        let left = TableLayout.redKingAttemptPosition(seat: CGPoint(x: 60, y: 400), seatWidth: 100, tableWidth: w)
        #expect(left.x > 60 + 50)
        let right = TableLayout.redKingAttemptPosition(seat: CGPoint(x: 340, y: 400), seatWidth: 100, tableWidth: w)
        #expect(right.x < 340 - 50)
    }
}
