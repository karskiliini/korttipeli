import XCTest

/// Livetestit oikeaa paikallista palvelinta vasten (ws://localhost:8080). Ohitetaan ilman `KP_LIVE=1`.
/// Käyttö: `KP_LIVE=1 KP_SHOTS=/tmp xcodebuild test -scheme Korttipeli -destination ... -only-testing:KorttipeliUITests`.
/// Kuvakaappaukset kirjoitetaan hakemistoon `KP_SHOTS` (oletus /tmp) nimellä kp-<nimi>.png.
@MainActor
final class LiveUITests: XCTestCase {
    var app: XCUIApplication!

    override func setUpWithError() throws {
        try XCTSkipUnless(ProcessInfo.processInfo.environment["KP_LIVE"] == "1" || FileManager.default.fileExists(atPath: "/tmp/kp-live-enabled"),
                          "Livetesti vaatii käynnissä olevan palvelimen")
        continueAfterFailure = true
    }

    func launch(_ demo: String, lang: String = "fi") {
        app = XCUIApplication()
        app.launchArguments = ["-demoTable", demo, "-AppleLanguages", "(\(lang))", "-AppleLocale", lang == "fi" ? "fi_FI" : "en_US"]
        app.launch()
    }

    func shot(_ name: String) {
        let dir = ProcessInfo.processInfo.environment["KP_SHOTS"] ?? "/tmp"
        let data = XCUIScreen.main.screenshot().pngRepresentation
        try? data.write(to: URL(fileURLWithPath: "\(dir)/kp-\(name).png"))
    }

    func wait(_ s: Double) { Thread.sleep(forTimeInterval: s) }

    static let nonMove: Set<String> = ["Lobby", "Valinnat", "Loki ja chat", "Tyhjennä valinta", "Back", "Takaisin"]

    func handCards() -> [XCUIElement] {
        app.otherElements.allElementsBoundByIndex.filter { $0.label.contains("-") && $0.frame.minY > 650 && $0.frame.width > 20 && $0.frame.width < 90 }
    }

    func moveButtons() -> [XCUIElement] {
        app.buttons.allElementsBoundByIndex.filter { !Self.nonMove.contains($0.label) && $0.frame.minY > 350 && $0.frame.minY < 700 }
    }

    /// Pelaa omat vuorot (käsikortti + ensimmäinen siirtopainike) kunnes käsi on tyhjä. Palauttaa true jos pöytäkorttivaihe saavutettiin.
    func playUntilHandEmpty(maxTurns: Int = 120) -> Bool {
        for _ in 0..<maxTurns {
            if app.staticTexts["Sinun vuorosi"].waitForExistence(timeout: 8) == false { wait(1); continue }
            let hand = handCards()
            if hand.isEmpty { return true }
            var played = false
            for c in hand {
                c.tap(); wait(0.3)
                if let b = moveButtons().first { b.tap(); played = true; break }
                if app.buttons["Tyhjennä valinta"].exists { app.buttons["Tyhjennä valinta"].tap() }
            }
            if !played, let b = moveButtons().first { b.tap() }
            wait(1.5)
        }
        return false
    }

    func testSwedish() {
        launch("paskahousu:ruotsalainen:2")
        wait(5); shot("ui-swe-1")
        let ready = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Valmis'")).element(boundBy: 0)
        if ready.waitForExistence(timeout: 3) { ready.tap() }
        wait(4)
        let reached = playUntilHandEmpty()
        print("REACHED", reached)
        wait(1); shot("ui-swe-4")
        guard reached else { return }
        let row = app.otherElements.matching(NSPredicate(format: "label BEGINSWITH 'Pöytä · paikka 1,'")).element(boundBy: 0)
        let cards = row.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS '-' AND NOT label BEGINSWITH 'Pöytä'"))
        print("TABLECARDS", cards.count)
        if cards.count > 0 { cards.element(boundBy: 0).tap(); wait(1); shot("ui-swe-5") }
        if cards.count > 1 { cards.element(boundBy: 1).tap(); wait(1); shot("ui-swe-6") }
        try? app.debugDescription.write(toFile: "/tmp/kp-ui-tree.txt", atomically: true, encoding: .utf8)
    }
}
