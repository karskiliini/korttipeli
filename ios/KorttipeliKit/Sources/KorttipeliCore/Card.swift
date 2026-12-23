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
/// Jokerit (vain Tractor): "XR" punainen (suurin) ja "XB" musta. Niiden arvo on 15 ja 14 kuten moottorissa, eikä niillä ole maata:
/// `suit` on jokerilla pelkkä värin paikanpitäjä, joten kutsuja tarkistaa ensin `isJoker`in.
public struct Card: Hashable, Sendable, CustomStringConvertible {
    public static let rankChars = Array("A23456789TJQK")
    private static let rankNames = ["ässä", "2", "3", "4", "5", "6", "7", "8", "9", "10", "jätkä", "rouva", "kuningas"]

    public static let jokerRed = Card(jokerRank: 15, suit: .hearts)
    public static let jokerBlack = Card(jokerRank: 14, suit: .spades)

    /// 1 (ässä) … 13 (kuningas); musta jokeri 14, punainen 15.
    public let rank: Int
    public let suit: Suit

    public init(rank: Int, suit: Suit) {
        precondition((1...13).contains(rank))
        self.rank = rank
        self.suit = suit
    }

    private init(jokerRank: Int, suit: Suit) {
        self.rank = jokerRank
        self.suit = suit
    }

    public init?(_ code: String) {
        if code == "XR" { self = .jokerRed; return }
        if code == "XB" { self = .jokerBlack; return }
        let chars = Array(code)
        guard chars.count == 2,
              let idx = Card.rankChars.firstIndex(of: chars[0]),
              let suit = Suit(rawValue: String(chars[1])) else { return nil }
        self.rank = idx + 1
        self.suit = suit
    }

    public var isJoker: Bool { rank > 13 }
    /// Punainen kortti (maan tai jokerin väri).
    public var isRed: Bool { suit.isRed }

    public var code: String { isJoker ? (isRed ? "XR" : "XB") : String(Card.rankChars[rank - 1]) + suit.rawValue }
    public var description: String { code }

    /// Arvon lyhyt teksti kortissa: A, 2…10, J, Q, K.
    public var rankLabel: String {
        if isJoker { return "★" }
        let ch = Card.rankChars[rank - 1]
        return ch == "T" ? "10" : String(ch)
    }

    /// "♥7", "♠10".
    public var symbolLabel: String { isJoker ? finnishName : suit.symbol + rankLabel }

    public var rankName: String { isJoker ? "jokeri" : Card.rankNames[rank - 1] }

    /// Suomenkielinen nimi, esim. "hertta-7", "pata-kuningas" (sama muoto kuin palvelimen tilariveillä).
    public var finnishName: String {
        if isJoker { return isRed ? "punainen jokeri" : "musta jokeri" }
        return "\(suit.name)-\(rankName)"
    }
}
