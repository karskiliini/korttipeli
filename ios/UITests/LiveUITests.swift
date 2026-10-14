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

    /// Valepaska: kuvapuoli alas ilmoitetulla arvolla, Valetta!-painike vuoron ulkopuolella, ilmoitetun kaadon automaattinen accept.
    func testValepaska() {
        launch("paskahousu:valepaska:3")
        wait(4); shot("vp-1")
        let bluff = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Valetta'")).element(boundBy: 0)
        let accept = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Hyväksy'")).element(boundBy: 0)
        let myTurnLabel = app.staticTexts["Sinun vuorosi"]
        var playedFaceDown = false, sawBluffButton = false, bluffTapped = false
        var burnClaimed = false, autoAccepted = false
        let end = Date().addingTimeInterval(150)
        var turn = 0
        while Date() < end, !(playedFaceDown && bluffTapped && autoAccepted) {
            if !myTurnLabel.exists {
                // (b) vuoron ulkopuolella: Valetta!-painike heti kun joku on lyönyt (ikkuna on lyhyt, kysely tiheään)
                if bluff.exists {
                    sawBluffButton = true
                    if !bluffTapped, playedFaceDown {
                        shot("vp-outofturn"); bluff.tap(); bluffTapped = true; wait(1.5); shot("vp-after-bluff"); continue
                    }
                }
                wait(0.15); continue
            }
            turn += 1
            if accept.exists {
                // (c) ilmoitettu kaato odottaa: ei kosketa mihinkään, palvelimen pitää hyväksyä 4 s kuluttua
                shot("vp-burn-pending")
                let t0 = Date()
                var gone = false
                while Date().timeIntervalSince(t0) < 9 { if !accept.exists { gone = true; break }; wait(0.25) }
                autoAccepted = gone && Date().timeIntervalSince(t0) > 2.5
                print("AUTOACCEPT gone=\(gone) after \(Date().timeIntervalSince(t0))")
                shot("vp-after-autoaccept")
                XCTAssertTrue(gone, "Ilmoitettu kaato ei hyväksytty automaattisesti")
                continue
            }
            let hand = handCards()
            if hand.isEmpty { wait(0.5); continue }
            hand[0].tap(); wait(0.4)
            if turn <= 2 { shot("vp-selected-\(turn)") }
            let plays = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Lyö'")).allElementsBoundByIndex
            // Kolmannella vuorolla ilmoitetaan kaataja (10), jos mahdollista
            let pick = (turn == 3 ? plays.first { $0.label.hasSuffix("ilmoita 10") } : nil) ?? plays.first
            if let b = pick {
                XCTAssertTrue(b.label.contains("kuvapuoli alas, ilmoita"), "Siirron teksti: \(b.label)")
                if b.label.hasSuffix("ilmoita 10") { burnClaimed = true }
                b.tap(); playedFaceDown = true; wait(0.3); shot("vp-played-\(turn)")
            } else if app.buttons["Nosta pino"].exists {
                app.buttons["Nosta pino"].tap()
            }
            wait(0.6)
        }
        print("VP playedFaceDown=\(playedFaceDown) sawBluff=\(sawBluffButton) tapped=\(bluffTapped) burnClaimed=\(burnClaimed) autoAccepted=\(autoAccepted)")
        XCTAssertTrue(playedFaceDown, "Oma kuvapuoli alas -lyönti")
        XCTAssertTrue(sawBluffButton, "Valetta!-painike vuoron ulkopuolella")
        XCTAssertTrue(bluffTapped, "Valetta! painettu")
        XCTAssertTrue(autoAccepted, "Ilmoitetun kaadon automaattinen accept")
        try? app.debugDescription.write(toFile: "/tmp/kp-vp-tree.txt", atomically: true, encoding: .utf8)
    }
}
