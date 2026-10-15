import CoreGraphics
import KorttipeliCore

/// Liukuvalinta (SPEC §10): painaa kortin päällä, liu'uttaa viereisten samanarvoisten korttien yli ja päästää irti →
/// liukuman aikana valitut kortit lyödään kerralla. Puhdas logiikka; näkymä (TableView.handView) vain syöttää sijainnit.
enum SwipeSelection {
    /// Käsiviuhkan kortti x-koordinaatin kohdalla (viuhkan oma koordinaatisto, kortti i alkaa x = i*step, leveys cardWidth).
    /// Päällimmäinen (suurin indeksi) kortti voittaa limityksessä – sama kortti, johon napautus osuisi. Ei korttia → nil.
    static func cardIndex(atX x: CGFloat, count: Int, step: CGFloat, cardWidth: CGFloat) -> Int? {
        guard count > 0, x >= 0 else { return nil }
        let i = step > 0 ? min(count - 1, Int((x / step).rounded(.down))) : count - 1
        return x <= CGFloat(i) * step + cardWidth ? i : nil
    }

    /// Liukuman valinta: aloituskortti + kaikki samanarvoiset kortit aloituksen ja nykyisen kohdan välillä (suljettu väli).
    /// Eriarvoiset kortit ohitetaan mutta liuku jatkuu niiden yli. Paluu taaksepäin supistaa valintaa.
    static func swept(hand: [Card], start: Int, current: Int, moves: [LabeledMove]? = nil) -> Set<Int> {
        guard hand.indices.contains(start) else { return [] }
        let rank = hand[start].rank
        let lo = max(0, min(start, current)), hi = min(hand.count - 1, max(start, current))
        var selected: Set<Int> = [start]
        for i in lo...hi where i != start && hand[i].rank == rank {
            let candidate = selected.union([i])
            guard let moves else {
                selected = candidate
                continue
            }
            let cards = candidate.sorted().map { hand[$0] }
            if moves.contains(where: { contains(cards, in: MoveSelection.cards(of: $0)) }) {
                selected = candidate
            }
        }
        return selected
    }

    private static func contains(_ chosen: [Card], in moveCards: [Card]) -> Bool {
        var left = moveCards.map(\.code)
        for card in chosen {
            guard let i = left.firstIndex(of: card.code) else { return false }
            left.remove(at: i)
        }
        return true
    }

    /// Onko liukuvalinta käytössä: oma vuoro, lyöntejä on, ei kasino/laisto (vain yksi kortti kerrallaan)
    /// eikä aloituskortti himmennetty (ei lyötävissä).
    static func isEnabled(singleSelectGame: Bool, myTurn: Bool, moves: [LabeledMove], card: Card?) -> Bool {
        guard !singleSelectGame, myTurn, MoveSelection.hasCardMoves(moves), let card else { return false }
        return !MoveSelection.isDimmed(card, moves: moves, myTurn: myTurn)
    }

    enum Outcome: Equatable {
        /// Yksi kortti tai ei mitään liu'utettu: ei muutosta (napautus hoitaa yksittäisen valinnan).
        case ignore
        /// Laillinen siirto täsmälleen näillä korteilla → lyö.
        case play(LabeledMove)
        /// Joukko ei ole laillinen: valinta pidetään ennallaan ja näytetään sama sääntö-toast kuin himmennetyn kortin
        /// napautuksessa (johdonmukaisuus: laiton joukko ei koskaan päädy valituksi, kuten toggledSelection takaa).
        case rejected([Card])
    }

    static func outcome(hand: [Card], swept: Set<Int>, moves: [LabeledMove]) -> Outcome {
        guard swept.count > 1 else { return .ignore }
        let cards = swept.sorted().compactMap { hand.indices.contains($0) ? hand[$0] : nil }
        if let m = MoveSelection.quickPlayMove(cards: cards, in: moves) { return .play(m) }
        return .rejected(cards)
    }
}
