import SwiftUI
import KorttipeliCore

/// Valittujen korttien ja laillisten siirtojen yhdistäminen (puhdas logiikka).
enum MoveSelection {
    static func cards(of move: LabeledMove) -> [Card] {
        (move.move["cards"]?.arrayValue ?? []).compactMap { $0.stringValue.flatMap(Card.init) }
    }

    private static func sorted(_ cards: [Card]) -> [String] { cards.map(\.code).sorted() }

    /// Sama korttimultijoukko järjestyksestä riippumatta.
    static func sameCards(_ a: [Card], _ b: [Card]) -> Bool { sorted(a) == sorted(b) }

    /// Ei valintaa → siirrot ilman kortteja; muuten siirrot, joiden kortit == valinta.
    static func matching(_ moves: [LabeledMove], selected: [Card]) -> [LabeledMove] {
        if selected.isEmpty { return moves.filter { cards(of: $0).isEmpty } }
        return moves.filter { sameCards(cards(of: $0), selected) }
    }

    static func hasCardMoves(_ moves: [LabeledMove]) -> Bool { moves.contains { !cards(of: $0).isEmpty } }

    /// Kortit, jotka esiintyvät jossain laillisessa siirrossa.
    static func playableCards(_ moves: [LabeledMove]) -> Set<Card> {
        Set(moves.flatMap { cards(of: $0) })
    }

    /// Himmennetäänkö kortti: vain omalla vuorolla ja kun laillisia siirtoja on.
    static func isDimmed(_ card: Card, moves: [LabeledMove], myTurn: Bool) -> Bool {
        guard myTurn, !moves.isEmpty else { return false }
        return !playableCards(moves).contains(card)
    }

    /// Siirto, jonka voi pelata kortin kaksoisnapautuksella: täsmälleen yksi siirto, jonka kortit == [kortti].
    static func quickMove(for card: Card, in moves: [LabeledMove]) -> LabeledMove? {
        let m = moves.filter { sameCards(cards(of: $0), [card]) }
        return m.count == 1 ? m[0] : nil
    }
}

/// Korttien indeksiteksti (asetus: suomalaiset indeksit ässä 1, J 11, Q 12, K 13).
enum CardIndex {
    static let storageKey = "finnishCardIndex"
    static let fourColorKey = "fourColorDeck"

    /// Tyyliopas: 2 väriä (punainen/musta) tai nelivärinen pakka (♠ musta, ♥ punainen, ♦ sininen, ♣ vihreä).
    static func suitColor(_ suit: Suit, fourColor: Bool) -> Color {
        if fourColor {
            switch suit {
            case .spades: return Color(hex: 0x1A1A1A)
            case .hearts: return Color(hex: 0xC62828)
            case .diamonds: return Color(hex: 0x1E5BB8)
            case .clubs: return Color(hex: 0x1F7A3A)
            }
        }
        return suit.isRed ? Color(hex: 0xC62828) : Color(hex: 0x1A1A1A)
    }

    static func rankText(_ card: Card, finnish: Bool) -> String {
        finnish ? String(card.rank) : card.rankLabel
    }

    /// Kuvakortit saavat keskelle ison kirjaimen.
    static func faceLetter(_ card: Card) -> String? {
        switch card.rank { case 11: return "J"; case 12: return "Q"; case 13: return "K"; default: return nil }
    }
}
