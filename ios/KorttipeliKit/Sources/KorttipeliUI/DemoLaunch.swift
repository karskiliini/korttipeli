#if DEBUG
import Foundation
import KorttipeliCore

/// Vain DEBUG-buildeihin: käynnistysargumentti `-demoTable <peli|lobby>[:<esiasetus>[:<paikkoja>]]`
/// kirjautuu vieraana, perustaa boteilla täytetyn pöydän ja avaa sen (kuvakaappauksia varten).
enum DemoLaunch {
    struct Spec: Equatable {
        var game: String
        var preset: String?
        var seats: Int?

        init?(_ raw: String) {
            let parts = raw.split(separator: ":", omittingEmptySubsequences: false).map(String.init)
            guard let g = parts.first, !g.isEmpty else { return nil }
            game = g
            preset = parts.count > 1 && !parts[1].isEmpty ? parts[1] : nil
            seats = parts.count > 2 ? Int(parts[2]) : nil
        }
    }

    /// `-demoTurnTimeout <sekuntia>`: vuoroaika demopöydälle (palvelimen table.notice-muistutus kuvakaappauksiin).
    static func turnTimeoutSec(arguments: [String] = ProcessInfo.processInfo.arguments) -> Int {
        guard let i = arguments.firstIndex(of: "-demoTurnTimeout"), i + 1 < arguments.count else { return 0 }
        return Int(arguments[i + 1]) ?? 0
    }

    static func spec(arguments: [String] = ProcessInfo.processInfo.arguments) -> Spec? {
        guard let i = arguments.firstIndex(of: "-demoTable"), i + 1 < arguments.count else { return nil }
        return Spec(arguments[i + 1])
    }
}

extension AppModel {
    /// Kirjautuu (tarvittaessa), odottaa yhteyttä ja pelilistaa, perustaa pöydän ja avaa sen.
    func runDemoIfRequested() async {
        guard let spec = DemoLaunch.spec() else { return }
        UserDefaults.standard.set(true, forKey: DefaultsKey.pushPrompted) // ei ilmoituslupakyselyä kuvakaappauksiin
        if phase == .signedOut { await signInAsGuest(displayName: "Demo", avatarId: lastAvatarId) }
        for _ in 0..<100 where !(isConnected && !games.isEmpty) { try? await Task.sleep(for: .milliseconds(100)) }
        if spec.game == "lobby" { return } // vain kirjautuminen: lobbyn kuvakaappaus
        guard let game = game(spec.game) else { errorMessage = "Demo: tuntematon peli \(spec.game)"; return }
        let preset = game.presets.first { $0.id == spec.preset }
        let seats = min(max(spec.seats ?? 4, game.minPlayers), game.maxPlayers)
        await createTable(CreateTableRequest(gameType: game.id, variantConfig: game.config(applying: preset), seats: seats,
                                             visibility: .private, turnTimeoutSec: DemoLaunch.turnTimeoutSec(), fillWithBots: true))
    }
}
#endif
