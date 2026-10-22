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

    /// Kaatoanimaatioiden kuvasarjojen DEV-skenaariot (docs/kaatoanimaatiot.md luku 6; palvelimen `server/src/devscenarios.ts`).
    static let burnScenarios: [String] = [
        "paskahousu-burn10", "paskahousu-burnace", "paskahousu-four", "paskahousu-four-multi", "paskahousu-four-draw", "paskahousu-four-all",
        "paskahousu-bot-burn", "paskahousu-trydeck-burn", "paskahousu-hidden-burn", "paskahousu-valepaska-burn",
        "paskahousu-out-four", "seiskanvaihto-reshuffle",
    ]

    /// `-demoScenario <nimi>`: palvelimen kehitysskenaario (esim. `paskahousu-hidden`, vaatii palvelimelle `KP_DEV_SCENARIOS=1`).
    static func scenario(arguments: [String] = ProcessInfo.processInfo.arguments) -> String? {
        guard let i = arguments.firstIndex(of: "-demoScenario"), i + 1 < arguments.count, !arguments[i + 1].isEmpty else { return nil }
        return arguments[i + 1]
    }

    static func spec(arguments: [String] = ProcessInfo.processInfo.arguments) -> Spec? {
        guard let i = arguments.firstIndex(of: "-demoTable"), i + 1 < arguments.count else { return nil }
        return Spec(arguments[i + 1])
    }
}

extension AppModel {
    /// Kirjautuu (tarvittaessa), odottaa yhteyttä ja pelilistaa, perustaa pöydän ja avaa sen.
    func runDemoIfRequested(arguments: [String] = ProcessInfo.processInfo.arguments) async {
        guard let spec = DemoLaunch.spec(arguments: arguments) else { return }
        UserDefaults.standard.set(true, forKey: DefaultsKey.pushPrompted) // ei ilmoituslupakyselyä kuvakaappauksiin
        // Demojen on oltava toistettavia myös silloin, kun Keychainissa on edellisen paikallispalvelimen token.
        // Muuten restoreSession() ehtii asettaa vaiheen signedIn-tilaan ja vanhentunut token ohittaa vieraskirjautumisen.
        signOut()
        await signInAsGuest(displayName: "Demo", avatarId: lastAvatarId)
        guard phase == .signedIn else { return }
        for _ in 0..<100 where !(isConnected && !games.isEmpty) { try? await Task.sleep(for: .milliseconds(100)) }
        if spec.game == "lobby" { return } // vain kirjautuminen: lobbyn kuvakaappaus
        guard let game = game(spec.game) else { errorMessage = "Demo: tuntematon peli \(spec.game)"; return }
        let preset = game.presets.first { $0.id == spec.preset }
        let seats = min(max(spec.seats ?? 4, game.minPlayers), game.maxPlayers)
        await createTable(CreateTableRequest(gameType: game.id, variantConfig: game.config(applying: preset), seats: seats,
                                             visibility: .private, turnTimeoutSec: DemoLaunch.turnTimeoutSec(), fillWithBots: true,
                                             devScenario: DemoLaunch.scenario(arguments: arguments)))
    }
}
#endif
