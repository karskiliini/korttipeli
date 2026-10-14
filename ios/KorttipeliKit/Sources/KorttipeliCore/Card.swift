import Foundation

public enum Suit: String, Sendable, Hashable, CaseIterable {
    case clubs = "C", diamonds = "D", hearts = "H", spades = "S"

    public var symbol: String {
        switch self {
        case .clubs: return "♣"
        case .diamonds: return "♦"
        case .hearts: return "♥"
        case .spades: return "♠"
        }
    }

    /// Suomenkielinen nimi perusmuodossa ("hertta").
    public var name: String {
        switch self {
        case .clubs: return "risti"
        case .diamonds: return "ruutu"
        case .hearts: return "hertta"
        case .spades: return "pata"
        }
    }

    public var isRed: Bool { self == .diamonds || self == .hearts }
}

/// Kortti merkkijonosta "7H": arvo (A23456789TJQK) + maa (C/D/H/S). Vastaa engine/src/core/cards.ts:ää.
public struct Card: Hashable, Sendable, CustomStringConvertible {
    public static let rankChars = Array("A23456789TJQK")
    private static let rankNames = ["ässä", "2", "3", "4", "5", "6", "7", "8", "9", "10", "jätkä", "rouva", "kuningas"]

    /// 1 (ässä) … 13 (kuningas).
    public let rank: Int
    public let suit: Suit

    public init(rank: Int, suit: Suit) {
        precondition((1...13).contains(rank))
        self.rank = rank
        self.suit = suit
    }

    public init?(_ code: String) {
        let chars = Array(code)
        guard chars.count == 2,
              let idx = Card.rankChars.firstIndex(of: chars[0]),
              let suit = Suit(rawValue: String(chars[1])) else { return nil }
        self.rank = idx + 1
        self.suit = suit
    }

    public var code: String { String(Card.rankChars[rank - 1]) + suit.rawValue }
    public var description: String { code }

    /// Arvon lyhyt teksti kortissa: A, 2…10, J, Q, K.
    public var rankLabel: String {
        let ch = Card.rankChars[rank - 1]
        return ch == "T" ? "10" : String(ch)
    }

    /// "♥7", "♠10".
    public var symbolLabel: String { suit.symbol + rankLabel }

    public var rankName: String { Card.rankNames[rank - 1] }

    /// Suomenkielinen nimi, esim. "hertta-7", "pata-kuningas" (sama muoto kuin palvelimen tilariveillä).
    public var finnishName: String { "\(suit.name)-\(rankName)" }
}
