import Foundation
import KorttipeliCore

/// Avatarin reaktio (docs/characters.md: idle / voitto / häviö).
public enum AvatarReaction: Equatable, Sendable {
    case none
    /// Hento hengitys/keinunta vuorossa olevalle.
    case idle
    /// Pomppu + pyörähdys + kultainen säihke.
    case win
    /// Tärinä + punastus/harmaannus (häviö, paskahousu, Porvooseen).
    case lose

    /// Kertaluonteinen reaktio (ei jatkuva idle).
    var isOneShot: Bool { self == .win || self == .lose }
}

/// Puhdas logiikka: pelitapahtumat ja tulos -> reaktio paikkaa kohti.
enum ReactionMapper {
    /// Kuinka kauan kertaluonteinen reaktio näytetään.
    static let duration: TimeInterval = 1.8

    /// Yksittäisen tapahtuman reaktio: (paikka, reaktio) tai nil.
    static func reaction(game: String, event: JSONValue) -> (seat: Int, reaction: AvatarReaction)? {
        guard let type = event["type"]?.stringValue, let seat = event["player"]?.intValue else { return nil }
        switch (game, type) {
        case ("paskahousu", "pickUp"): return (seat, .lose)      // pinon nosto = Porvooseen
        case ("paskahousu", "out"): return (seat, .win)          // pääsi pois
        case ("ramina", "burn"): return (seat, .lose)
        case ("ramina", "win"), ("ristiseiska", "win"): return (seat, .win)
        case ("seiskanvaihto", "lappuPenalty"): return (seat, .lose)
        default: return nil
        }
    }

    /// Tapahtumaerän reaktiot. Myöhempi tapahtuma korvaa aiemman samalta paikalta.
    static func reactions(game: String, events: [JSONValue]) -> [Int: AvatarReaction] {
        var out: [Int: AvatarReaction] = [:]
        for e in events { if let r = reaction(game: game, event: e) { out[r.seat] = r.reaction } }
        return out
    }

    /// Pelin lopputulos: voittajat voittavat, häviäjät häviävät.
    static func reactions(result: GameResult) -> [Int: AvatarReaction] {
        var out: [Int: AvatarReaction] = [:]
        for s in result.losers { out[s] = .lose }
        for s in result.winners { out[s] = .win }
        return out
    }

    /// Paikan näytettävä reaktio: kertaluonteinen ohittaa idlen; idle vain vuorossa olevalle.
    static func displayed(transient: AvatarReaction?, isActive: Bool) -> AvatarReaction {
        if let t = transient, t.isOneShot { return t }
        return isActive ? .idle : .none
    }
}

/// Jokaiselle reaktiotapahtumalle uniikki liipaisin paikkaa kohti, jotta peräkkäinen sama reaktio
/// (esim. kaksi voittoa) käynnistää animaation uudelleen vaikka reaktioarvo ei muutu.
struct ReactionTokens: Equatable {
    private(set) var counter = 0
    private(set) var tokens: [Int: Int] = [:]

    mutating func bump<S: Sequence>(_ seats: S) where S.Element == Int {
        for s in seats { counter += 1; tokens[s] = counter }
    }

    subscript(seat: Int) -> Int { tokens[seat] ?? 0 }
}

/// Animaation liipaisin: muuttuu kun reaktio tai tapahtuman token muuttuu.
struct ReactionTrigger: Equatable {
    var reaction: AvatarReaction
    var token: Int
}
