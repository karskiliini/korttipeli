import Foundation

/// Paikkamerkkiavatarit (SPEC §4): historiallisia hahmoja, kunnes kuvitus valmistuu (vaihe 4).
public struct Avatar: Hashable, Sendable, Identifiable {
    public let id: String
    public let name: String
    public let symbol: String       // SF Symbol
    public let colorHex: UInt32     // 0xRRGGBB

    public var initials: String { Avatar.initials(of: name) }

    public static let all: [Avatar] = [
        Avatar(id: "napoleon", name: "Napoleon", symbol: "crown.fill", colorHex: 0x1F4E9C),
        Avatar(id: "kleopatra", name: "Kleopatra", symbol: "sparkles", colorHex: 0xB8860B),
        Avatar(id: "sibelius", name: "Sibelius", symbol: "music.note", colorHex: 0x2E7D6B),
        Avatar(id: "einstein", name: "Einstein", symbol: "atom", colorHex: 0x7A4FB5),
        Avatar(id: "da-vinci", name: "Da Vinci", symbol: "paintpalette.fill", colorHex: 0xC0562B),
        Avatar(id: "mozart", name: "Mozart", symbol: "pianokeys", colorHex: 0xB03A6B),
    ]

    public static let defaultAvatar = all[0]

    public static func find(_ id: String) -> Avatar? { all.first { $0.id == id } }

    /// Nimikirjaimet (enintään kaksi), esim. "Da Vinci" → "DV", "Testi" → "T".
    public static func initials(of name: String) -> String {
        let parts = name.split(whereSeparator: { $0 == " " || $0 == "-" }).prefix(2)
        let s = parts.compactMap { $0.first }.map { String($0).uppercased() }.joined()
        return s.isEmpty ? "?" : s
    }
}
