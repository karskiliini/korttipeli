import Foundation

/// Hahmokohtainen voitto-/häviöreaktio (docs/characters.md): liiketyyppi + pieni rekvisiitta-kupla avatarin päällä.
/// Idle on kaikille yhteinen. Tuntematon tai puuttuva avatarId -> yleinen reaktio (`generic`).

/// Liiketyyppi (kaikki toteutettu `ReactionMotion`issa).
enum ReactionMotionStyle: Equatable, Sendable {
    case spin    // pomppu + pyörähdys + suurennus (yleinen voitto)
    case hop     // pelkkä pomppu
    case shake   // sivusuuntainen tärinä (yleinen häviö)
    case bow     // kumarrus / nyökkäys (kallistus ja takaisin)
    case rise    // pieni nytkähdys, rekvisiitta lentää ylös
}

/// Rekvisiitta kuplassa avatarin yläpuolella.
enum ReactionProp: Equatable, Sendable {
    case emoji(String)
    /// Lokalisoitu lyhyt teksti; arvo on String Catalog -avain (fi).
    case text(String)
}

struct CharacterReaction: Equatable, Sendable {
    var motion: ReactionMotionStyle
    var prop: ReactionProp?
}

struct CharacterReactionPair: Sendable {
    var win: CharacterReaction
    var lose: CharacterReaction
}

enum CharacterReactions {
    /// Yleinen reaktio (fallback): ei rekvisiittaa.
    static func generic(_ kind: AvatarReaction) -> CharacterReaction {
        kind == .lose ? CharacterReaction(motion: .shake, prop: nil) : CharacterReaction(motion: .spin, prop: nil)
    }

    /// Hahmon reaktio; tuntematon/puuttuva id tai ei-kertaluonteinen reaktio -> yleinen.
    static func reaction(avatarId: String?, kind: AvatarReaction) -> CharacterReaction {
        guard kind.isOneShot, let id = avatarId, let pair = table[id] else { return generic(kind) }
        return kind == .win ? pair.win : pair.lose
    }

    private static func r(_ m: ReactionMotionStyle, _ p: ReactionProp) -> CharacterReaction {
        CharacterReaction(motion: m, prop: p)
    }

    // Jokainen rivi alkaa `"<id>": CharacterReactionPair(` (web/test/characterReactions.test.ts lukee id:t tästä).
    static let table: [String: CharacterReactionPair] = [
        "napoleon": CharacterReactionPair(win: r(.hop, .emoji("🗺️")), lose: r(.bow, .emoji("🎩"))),
        "kleopatra": CharacterReactionPair(win: r(.hop, .emoji("🪙")), lose: r(.shake, .emoji("💦"))),
        "sibelius": CharacterReactionPair(win: r(.rise, .emoji("🦢🦢")), lose: r(.bow, .emoji("☕"))),
        "einstein": CharacterReactionPair(win: r(.hop, .text("E=mc²")), lose: r(.shake, .emoji("😛"))),
        "da-vinci": CharacterReactionPair(win: r(.bow, .emoji("🖼️")), lose: r(.shake, .emoji("🖌️"))),
        "mozart": CharacterReactionPair(win: r(.bow, .emoji("🎼")), lose: r(.rise, .emoji("💨"))),
        "canth": CharacterReactionPair(win: r(.hop, .emoji("📕")), lose: r(.shake, .emoji("🧴"))),
        "curie": CharacterReactionPair(win: r(.hop, .emoji("🧪")), lose: r(.shake, .emoji("🌫️"))),
        "elisabet": CharacterReactionPair(win: r(.hop, .emoji("⚜️")), lose: r(.bow, .emoji("👑"))),
        "kivi": CharacterReactionPair(win: r(.rise, .emoji("🧢")), lose: r(.shake, .text("Ei, ei, ei!"))),
        "shakespeare": CharacterReactionPair(win: r(.bow, .emoji("🎭")), lose: r(.bow, .text("Olla vai ei…"))),
        "tesla": CharacterReactionPair(win: r(.spin, .emoji("⚡")), lose: r(.shake, .emoji("✨"))),
        "mannerheim": CharacterReactionPair(win: r(.bow, .emoji("🫡")), lose: r(.shake, .emoji("😳"))),
    ]
}
