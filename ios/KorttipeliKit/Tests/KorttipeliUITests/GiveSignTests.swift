import Testing
import Foundation
import CoreGraphics
import KorttipeliCore
@testable import KorttipeliUI

private func view(game: String = "ristiseiska", n: Int, pendingFor: Int?, phase: String = "playing") -> BaseView {
    BaseView(game: game, numPlayers: n, phase: phase, pendingFor: pendingFor)
}

@Suite("Risti-seiska: antamisen merkki")
struct GiveSignTests {
    @Test func giverIsPreviousSeatOfRequester() {
        let v = view(n: 4, pendingFor: 2)
        #expect(GiveSignLogic.sign(base: v, mySeat: 1) == GiveSign(giver: 1, receiver: 2, role: .giver))
        #expect(GiveSignLogic.sign(base: v, mySeat: 2)?.role == .receiver)
        #expect(GiveSignLogic.sign(base: v, mySeat: 3)?.role == .other)
        #expect(GiveSignLogic.sign(base: v, mySeat: nil)?.role == .other)
    }

    @Test func wrapsAroundTable() {
        let v = view(n: 3, pendingFor: 0)
        #expect(GiveSignLogic.sign(base: v, mySeat: 2)?.giver == 2)
        #expect(GiveSignLogic.sign(base: v, mySeat: 2)?.role == .giver)
    }

    @Test func twoPlayers() {
        let v = view(n: 2, pendingFor: 1)
        #expect(GiveSignLogic.sign(base: v, mySeat: 0)?.role == .giver)
        #expect(GiveSignLogic.sign(base: v, mySeat: 1)?.role == .receiver)
    }

    @Test func notShownWhenNobodyHasToGive() {
        #expect(GiveSignLogic.sign(base: view(n: 4, pendingFor: nil), mySeat: 0) == nil)
        #expect(GiveSignLogic.sign(base: view(n: 4, pendingFor: 1, phase: "finished"), mySeat: 0) == nil)
        #expect(GiveSignLogic.sign(base: view(game: "paskahousu", n: 4, pendingFor: 1), mySeat: 0) == nil)
        #expect(GiveSignLogic.sign(base: nil, mySeat: 0) == nil)
        #expect(GiveSignLogic.sign(base: view(n: 4, pendingFor: 9), mySeat: 0) == nil)
    }

    @Test func compactOnlyOnNarrowWidths() {
        #expect(GiveSignLogic.isCompact(width: 375))   // iPhone SE
        #expect(GiveSignLogic.isCompact(width: 400))
        #expect(!GiveSignLogic.isCompact(width: 768))
        #expect(!GiveSignLogic.isCompact(width: 0))
    }

    @Test func arrowGoesFromGiverTowardsReceiverAndCurves() {
        let size = CGSize(width: 800, height: 500)
        let giver = CGPoint(x: 400, y: 450), receiver = CGPoint(x: 400, y: 50)   // alhaalla -> ylhäällä
        let g = GiveSignLogic.geometry(giver: giver, receiver: receiver, table: size)
        #expect(g.start.y > g.end.y)                                      // nuoli osoittaa kohti vastaanottajaa (ylös)
        #expect(abs(g.ctrl.x - 400) > 20)                                 // kaartuu sivuun suoralta
        #expect(abs(g.handAngle) > 170)                                   // vastaanottajan käsi (ylhäällä) osoittaa alas, antajaa kohti
        #expect(g.hand.y > receiver.y && g.hand.y < giver.y)             // käsi vastaanottajan ja antajan välissä
        #expect(g.head.count == 3 && g.head[0] == g.end)
    }

    @Test func hintTextsPerRole() {
        let name: (Int) -> String = { "P\($0)" }
        let giver = GiveSignLogic.hint(GiveSign(giver: 0, receiver: 1, role: .giver), name: name)
        #expect(giver.contains("P1"))
        #expect(GiveSignLogic.hint(GiveSign(giver: 0, receiver: 1, role: .receiver), name: name).contains("P0"))
        let other = GiveSignLogic.hint(GiveSign(giver: 0, receiver: 1, role: .other), name: name)
        #expect(other.contains("P0") && other.contains("P1"))
    }

    @Test func hintLocalizedInBothLanguages() {
        let fi = EventLoc.finnish.string(String.LocalizationValue("Anna kortti – valitse käsistäsi kortti, jonka annat \("X")"))
        let en = EventLoc.english.string(String.LocalizationValue("Anna kortti – valitse käsistäsi kortti, jonka annat \("X")"))
        #expect(fi.hasPrefix("Anna kortti") && en.hasPrefix("Give a card"))
    }
}
