import SwiftUI
import KorttipeliCore

/// Mökin merkintä ottopakassa (rules/casino.md): jokainen voimassa oleva mökki = yksi kuvapuoli ylös käännetty kortti pakassa.
/// Mökin tekeminen kääntää kortin näkyviin, purkautuminen kääntää sen takaisin nurin. Puhdas tila johdetaan `mokki`-tapahtumista.
struct MokkiMarks: Equatable, Sendable {
    /// Yksikkö (paikka tai parikasinossa seat % 2) -> merkkikortit järjestyksessä.
    private(set) var cards: [Int: [Card]] = [:]
    /// Jaon mökit yksiköittäin (viimeisimmästä mokki-tapahtumasta); tyhjä = ei mökkejä.
    private(set) var mokit: [Int] = []
    private var lastPlayed: Card?

    static func unit(seat: Int, partnership: Bool) -> Int { partnership ? seat % 2 : seat }

    mutating func apply(events: [JSONValue], partnership: Bool) {
        for e in events {
            switch e["type"]?.stringValue {
            case "capture":
                lastPlayed = (e["cards"]?.arrayValue?.first ?? e["card"])?.stringValue.flatMap(Card.init) ?? lastPlayed
            case "mokki":
                guard let p = e["player"]?.intValue else { continue }
                if let m = e["mokit"]?.arrayValue { mokit = m.compactMap(\.intValue) }
                if e["made"]?.boolValue == true, let c = lastPlayed {
                    cards[Self.unit(seat: p, partnership: partnership), default: []].append(c)
                }
                for u in (e["cancelled"]?.arrayValue ?? []).compactMap(\.intValue) where !(cards[u] ?? []).isEmpty {
                    cards[u]?.removeLast()
                }
            case "newDeal", "newRound", "dealScore", "roundScore", "gameEnd", "gameOver":
                reset()
            default: break
            }
        }
    }

    mutating func reset() { cards = [:]; mokit = []; lastPlayed = nil }

    func marks(unit: Int) -> [Card] { cards[unit] ?? [] }

    /// Ilmoitetaanko "Mökki!" (mökki tehtiin, ei vain purettu).
    static func hasMade(_ events: [JSONValue]) -> Bool {
        events.contains { $0["type"]?.stringValue == "mokki" && $0["made"]?.boolValue != false }
    }
}

/// Merkkikortti pakan päällä: kääntyy kuvapuoli ylös tehtäessä ja takaisin nurin purkautuessa (`flip`-siirtymä).
struct MokkiMarkCard: View {
    let card: Card
    let width: CGFloat
    var finnishIndex = false
    let tilt: Double

    var body: some View {
        CardFaceView(card: card, width: width, finnishIndex: finnishIndex)
            .rotationEffect(.degrees(90 + tilt))
            .shadow(color: .yellow.opacity(0.8), radius: 3)
    }
}

/// Käännön siirtymä: kulma 0 = kuvapuoli, 180 = selkä.
struct FlipFace: ViewModifier {
    var angle: Double
    func body(content: Content) -> some View {
        content
            .rotation3DEffect(.degrees(angle), axis: (x: 0, y: 1, z: 0))
            .opacity(angle > 90 ? 0 : 1)
    }
}
extension AnyTransition {
    static var cardFlip: AnyTransition { .modifier(active: FlipFace(angle: 180), identity: FlipFace(angle: 0)) }
}

/// Casinon oletusotto tuplanapautukselle: kokoaa syötteen pöydän näkymästä (portti `casinoDefaultMove`).
enum CasinoDefaultContext {
    static func input(game: String, card: Card, moves: [LabeledMove], hand: [Card], table: [Card], config: VariantConfig,
                      mokit: [Int], mySeat: Int, numPlayers: Int, deckCount: Int, unitScores: [Int]?) -> (CasinoDefault.Input, [LabeledMove])? {
        let candidates = moves.filter { ["capture", "trail"].contains($0.move["type"]?.stringValue ?? "") }
        let partnership = config["partnership"]?.boolValue ?? false
        let units = partnership ? 2 : max(1, numPlayers)
        let mk = (0..<units).map { mokit.indices.contains($0) ? mokit[$0] : 0 }
        let laisto = game == "laistokasino"
        let cfg = CasinoDefault.Config(
            mokkiMode: CasinoDefault.MokkiMode(rawValue: config["mokkiMode"]?.stringValue ?? "normal") ?? .normal,
            mokkiInLastDeal: config["mokkiInLastDeal"]?.boolValue ?? false,
            noMokkiAfter10: config["noMokkiAfter10"]?.boolValue ?? false,
            faceCardsNumeric: laisto ? true : (config["faceCardsNumeric"]?.boolValue ?? true))
        let cm = candidates.map { m in
            CasinoDefault.Move(type: m.move["type"]?.stringValue ?? "", cards: MoveSelection.cards(of: m),
                               take: (m.move["take"]?.arrayValue ?? []).compactMap { $0.stringValue.flatMap(Card.init) })
        }
        let input = CasinoDefault.Input(
            laisto: laisto, card: card, hand: hand, table: table, moves: cm, config: cfg, mokit: mk,
            unit: MokkiMarks.unit(seat: mySeat, partnership: partnership),
            nextUnit: MokkiMarks.unit(seat: (mySeat + 1) % max(1, numPlayers), partnership: partnership),
            deckCount: deckCount, scoresAtDealStart: unitScores)
        return (input, candidates)
    }

    static func move(game: String, card: Card, moves: [LabeledMove], hand: [Card], table: [Card], config: VariantConfig,
                     mokit: [Int], mySeat: Int?, numPlayers: Int, deckCount: Int, unitScores: [Int]?) -> LabeledMove? {
        guard let mySeat, let (input, candidates) = input(game: game, card: card, moves: moves, hand: hand, table: table, config: config,
                                                          mokit: mokit, mySeat: mySeat, numPlayers: numPlayers, deckCount: deckCount,
                                                          unitScores: unitScores),
              let i = CasinoDefault.defaultMoveIndex(input) else { return nil }
        return candidates[i]
    }
}
