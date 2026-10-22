#if DEBUG
import Foundation
import os

/// DEBUG-tarkistusten kirjaus (docs/animaatiojono.md 3.11): poikkeamat kirjataan `Logger`illa; testit voivat lukea ne `recorded`ista.
enum DevCheck {
    static let log = Logger(subsystem: "fi.korttipeli", category: "devcheck")
    /// Kirjatut poikkeamat (testeille ja kuvasarjan jälkitarkistukselle).
    @MainActor static var recorded: [String] = []

    /// Palvelimen `dev.checkResult`: eroavan käden kuvaus, tai nil kun käsi täsmää / `seq` oli vanhentunut.
    static func mismatchText(tableId: String, seq: Int, match: Bool, stale: Bool, server: [String]?) -> String? {
        guard !match, !stale else { return nil }
        return "[KP-DEV] server hand mismatch table=\(tableId) seq=\(seq) server=\((server ?? []).sorted().joined(separator: ","))"
    }

    @MainActor static func record(_ text: String) {
        recorded.append(text)
        log.warning("\(text, privacy: .public)")
    }
}
#endif
