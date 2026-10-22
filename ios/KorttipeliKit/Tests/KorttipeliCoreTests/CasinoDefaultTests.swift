import Testing
import Foundation
@testable import KorttipeliCore

/// Moottorin testivektorit (engine/test/fixtures/casino-default-capture.json): sama oletusotto kuin `casinoDefaultMove`.
@Suite("Casino: tuplanapautuksen oletusotto (moottorin vektorit)")
struct CasinoDefaultTests {
    struct Vectors: Decodable {
        struct Cfg: Decodable { var mokkiMode: String; var mokkiInLastDeal: Bool; var faceCardsNumeric: Bool; var noMokkiAfter10: Bool? }
        struct Mv: Decodable { var type: String; var cards: [String]; var take: [String]? }
        struct Case: Decodable {
            var id: String; var game: String; var config: Cfg; var mokit: [Int]; var unit: Int; var nextUnit: Int
            var deckCount: Int; var table: [String]; var hand: [String]; var card: String; var moves: [Mv]; var expected: Int?
            var scoresAtDealStart: [Int]?
        }
        var cases: [Case]
    }

    static func cards(_ s: [String]) -> [Card] { s.map { Card($0)! } }

    static func input(_ c: Vectors.Case) -> CasinoDefault.Input {
        CasinoDefault.Input(
            laisto: c.game == "laistokasino", card: Card(c.card)!, hand: cards(c.hand), table: cards(c.table),
            moves: c.moves.map { CasinoDefault.Move(type: $0.type, cards: cards($0.cards), take: cards($0.take ?? [])) },
            config: CasinoDefault.Config(mokkiMode: CasinoDefault.MokkiMode(rawValue: c.config.mokkiMode) ?? .normal,
                                         mokkiInLastDeal: c.config.mokkiInLastDeal, noMokkiAfter10: c.config.noMokkiAfter10 ?? false,
                                         faceCardsNumeric: c.config.faceCardsNumeric),
            mokit: c.mokit, unit: c.unit, nextUnit: c.nextUnit, deckCount: c.deckCount, scoresAtDealStart: c.scoresAtDealStart)
    }

    @Test func allVectorsMatchTheEngine() throws {
        let v = try JSONDecoder().decode(Vectors.self, from: Fixture.data("casino-default-capture"))
        #expect(v.cases.count == 21)
        for c in v.cases {
            #expect(CasinoDefault.defaultMoveIndex(Self.input(c)) == c.expected, "\(c.id)")
        }
    }

    @Test func orderingIsIndependentOfMoveOrder() throws {
        let v = try JSONDecoder().decode(Vectors.self, from: Fixture.data("casino-default-capture"))
        for c in v.cases {
            guard let expected = c.expected else { continue }
            var rev = Self.input(c)
            rev.moves.reverse()
            let idx = CasinoDefault.defaultMoveIndex(rev)
            #expect(idx.map { rev.moves[$0] } == Self.input(c).moves[expected], "\(c.id)")
        }
    }
}
