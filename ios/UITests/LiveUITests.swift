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
        // KP_SERVER=ws://localhost:18431: ohittaa oletuspalvelimen (UserDefaults-avain serverURL).
        if let server = ProcessInfo.processInfo.environment["KP_SERVER"] { app.launchArguments += ["-serverURL", server] }
        // KP_REDUCE_MOTION=1: pakottaa Reduce Motionin (DEBUG-ohitus, ks. MotionPreference).
        if ProcessInfo.processInfo.environment["KP_REDUCE_MOTION"] == "1" { app.launchArguments.append("-kpReduceMotion") }
        // KP_TURN_TIMEOUT=20: vuoroaika sekunteina (muistutus-notice puolen välin kohdalla, DEBUG).
        if let t = ProcessInfo.processInfo.environment["KP_TURN_TIMEOUT"] { app.launchArguments += ["-demoTurnTimeout", t] }
        // KP_DEMO_REACTIONS=1: voitto/häviö-reaktiot kaikille paikoille 3 s välein (DEBUG, ks. TableView).
        if ProcessInfo.processInfo.environment["KP_DEMO_REACTIONS"] == "1" { app.launchArguments.append("-kpDemoReactions") }
        app.launch()
    }

    func shot(_ name: String) {
        let dir = ProcessInfo.processInfo.environment["KP_SHOTS"] ?? "/tmp"
        let data = XCUIScreen.main.screenshot().pngRepresentation
        try? data.write(to: URL(fileURLWithPath: "\(dir)/kp-\(name).png"))
    }

    func wait(_ s: Double) { Thread.sleep(forTimeInterval: s) }

    static let nonMove: Set<String> = ["Log and chat", "Options", "Clear selection", "Lobby", "Valinnat", "Loki ja chat", "Tyhjennä valinta", "Back", "Takaisin"]

    /// Omat käsikortit napautuskoordinaatteina. Luetaan yhdestä snapshotista: elementtikohtainen kysely kilpailee
    /// päivittyvän näkymän kanssa ("No matches found for Element at index …").
    func handCards() -> [XCUICoordinate] {
        guard let root = try? app.snapshot() else { return [] }
        var frames: [CGRect] = []
        func walk(_ s: XCUIElementSnapshot) {
            let f = s.frame
            if s.elementType == .other, (s.label.contains("-") || s.label.contains(" of ")), f.minY > app.frame.height * 0.7, f.width > 20, f.width < 160 { frames.append(f) }
            s.children.forEach(walk)
        }
        walk(root)
        let origin = app.coordinate(withNormalizedOffset: .zero)
        return frames.map { origin.withOffset(CGVector(dx: $0.midX, dy: $0.midY)) }
    }

    func moveButtons() -> [XCUIElement] {
        app.buttons.allElementsBoundByIndex.filter { !Self.nonMove.contains($0.label) && $0.frame.minY > app.frame.height * 0.3 && $0.frame.minY < app.frame.height * 0.85 }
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

    /// Kielitarkistus: pelaa pöytää (fi/en) ja tallentaa kuvat sekä kaikki näkyvät tekstit/painikkeet tiedostoon
    /// kp-i18n-<nimi>.txt suomen vuotamisen etsimiseen. Käyttö: `TEST_RUNNER_KP_DEMO=ramina TEST_RUNNER_KP_LANG=en`.
    func testI18nTour() {
        let demo = ProcessInfo.processInfo.environment["KP_DEMO"] ?? "ristikontra"
        let lang = ProcessInfo.processInfo.environment["KP_LANG"] ?? "en"
        let tag = demo.replacingOccurrences(of: ":", with: "-") + "-" + lang
        launch(demo, lang: lang)
        wait(4)
        var seen = Set<String>()
        let end = Date().addingTimeInterval(Double(ProcessInfo.processInfo.environment["KP_TOUR_SECONDS"] ?? "") ?? 90)
        var i = 0
        while Date() < end {
            i += 1
            if let root = try? app.snapshot() {
                func walk(_ s: XCUIElementSnapshot) {
                    if !s.label.isEmpty { seen.insert("\(s.elementType.rawValue)\t\(s.label)") }
                    s.children.forEach(walk)
                }
                walk(root)
            }
            if i == 20, app.buttons["Log and chat"].exists || app.buttons["Loki ja chat"].exists {
                (app.buttons["Log and chat"].exists ? app.buttons["Log and chat"] : app.buttons["Loki ja chat"]).tap()
                wait(1); shot("i18n-\(tag)-log"); app.swipeDown(); wait(1)
            }
            if i % 3 == 1 { shot("i18n-\(tag)-\(String(format: "%02d", i))") }
            if app.staticTexts["Your turn"].exists || app.staticTexts["Sinun vuorosi"].exists {
                if let b = moveButtons().first { b.tap(); wait(0.5); continue }
                for c in handCards() {
                    c.tap(); wait(0.2)
                    if let b = moveButtons().first { b.tap(); break }
                    if let clear = app.buttons.matching(NSPredicate(format: "label IN {'Clear selection','Tyhjennä valinta'}")).allElementsBoundByIndex.first { clear.tap() }
                }
            }
            wait(0.5)
        }
        try? seen.sorted().joined(separator: "\n").write(toFile: "\(ProcessInfo.processInfo.environment["KP_SHOTS"] ?? "/tmp")/kp-i18n-\(tag).txt", atomically: true, encoding: .utf8)
    }

    /// Pelaa pelin loppuun (ensimmäinen siirtopainike / käsikortti + siirtopainike) ja tallentaa lopputulospaneelin
    /// kuvat sekä kaikki näkyvät tekstit (kp-result-<tag>.txt). Käyttö: `TEST_RUNNER_KP_DEMO=ristikontra TEST_RUNNER_KP_LANG=en`.
    /// Nopea loppu (ramina): `TEST_RUNNER_KP_TURN_TIMEOUT=1` (oma paikka siirtyy autopilotille 3 aikakatkaisun jälkeen)
    /// ja palvelin ilman bottiviivettä (`botDelayMs: 0`); `KP_DEMO=ramina:traditional:2` päättyy ~10 s:ssa.
    func testResultEnglish() {
        let demo = ProcessInfo.processInfo.environment["KP_DEMO"] ?? "ristikontra"
        let lang = ProcessInfo.processInfo.environment["KP_LANG"] ?? "en"
        let tag = demo.replacingOccurrences(of: ":", with: "-") + "-" + lang
        let over = lang == "en" ? "Game over" : "Peli päättyi"
        launch(demo, lang: lang)
        wait(4)
        let end = Date().addingTimeInterval(Double(ProcessInfo.processInfo.environment["KP_TOUR_SECONDS"] ?? "") ?? 600)
        var i = 0
        func dump(_ name: String) {
            guard let root = try? app.snapshot() else { return }
            var lines: [String] = []
            func walk(_ s: XCUIElementSnapshot) {
                if !s.label.isEmpty { lines.append("\(s.elementType.rawValue)\t\(s.label)") }
                s.children.forEach(walk)
            }
            walk(root)
            try? lines.joined(separator: "\n").write(toFile: "\(ProcessInfo.processInfo.environment["KP_SHOTS"] ?? "/tmp")/kp-result-\(tag)-\(name).txt", atomically: true, encoding: .utf8)
        }
        while Date() < end {
            i += 1
            if app.staticTexts[over].exists {
                wait(1); shot("result-\(tag)-1"); dump("1")
                app.swipeUp(); wait(0.5); shot("result-\(tag)-2"); dump("2")
                return
            }
            if i % 10 == 0 { shot("result-\(tag)-progress") }
            if app.staticTexts["Your turn"].exists || app.staticTexts["Sinun vuorosi"].exists {
                if let b = moveButtons().first { b.tap(); wait(0.5); continue }
                for c in handCards() {
                    c.tap(); wait(0.2)
                    if let b = moveButtons().first { b.tap(); break }
                    if let clear = app.buttons.matching(NSPredicate(format: "label IN {'Clear selection','Tyhjennä valinta'}")).allElementsBoundByIndex.first { clear.tap() }
                }
            }
            wait(0.5)
        }
        shot("result-\(tag)-timeout"); dump("timeout")
        XCTFail("Peli ei päättynyt ajassa")
    }

    /// Palvelimen table.notice (vuoromuistutus): ei pelaa, odottaa muistutusta ja kuvaa sekunnin välein.
    /// Käyttö: `TEST_RUNNER_KP_TURN_TIMEOUT=24 TEST_RUNNER_KP_LANG=en`. Kuvat: kp-notice-<kieli>-<n>.png.
    func testNotice() {
        let lang = ProcessInfo.processInfo.environment["KP_LANG"] ?? "en"
        launch(ProcessInfo.processInfo.environment["KP_DEMO"] ?? "ristikontra", lang: lang)
        wait(3)
        for i in 0..<30 { shot("notice-\(lang)-\(String(format: "%02d", i))"); wait(0.6) }
    }

    func testAnimTour() {
        launch(ProcessInfo.processInfo.environment["KP_DEMO"] ?? "paskahousu:ruotsalainen:2")
        wait(4); shot("anim-000")
        let ready = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Valmis'")).element(boundBy: 0)
        if ready.waitForExistence(timeout: 3) { ready.tap() }
        let end = Date().addingTimeInterval(Double(ProcessInfo.processInfo.environment["KP_TOUR_SECONDS"] ?? "") ?? 420)
        var i = 0
        while Date() < end {
            i += 1
            shot(String(format: "anim-%03d", i))
            if app.staticTexts["Sinun vuorosi"].exists {
                if app.buttons["Nosta pino"].exists { app.buttons["Nosta pino"].tap(); continue }
                // Ilman valintaa tarjolla oleva siirtopainike (esim. ramina: Pelaa/Huilaa) painetaan suoraan.
                if let b = moveButtons().first { b.tap(); wait(0.5); continue }
                let hand = handCards()
                for c in hand {
                    c.tap(); wait(0.2)
                    if let b = moveButtons().first { b.tap(); break }
                    if app.buttons["Tyhjennä valinta"].exists { app.buttons["Tyhjennä valinta"].tap() }
                }
                if let b = moveButtons().first, hand.isEmpty { b.tap() }
            }
            wait(0.5)
        }
    }

    /// Kasino 2 p.: ottovaihtoehdot valintanappeina, tuplanapautus = lyönti pöytään, lentävät kortit.
    func testKasino() {
        launch("kasino::2")
        wait(4); shot("kasino-0")
        var sawOptions = false, doubleTapped = false
        let end = Date().addingTimeInterval(Double(ProcessInfo.processInfo.environment["KP_TOUR_SECONDS"] ?? "") ?? 120)
        var i = 0
        while Date() < end {
            i += 1
            guard app.staticTexts["Sinun vuorosi"].waitForExistence(timeout: 6) else { continue }
            wait(1.2)
            let hand = handCards()
            guard let first = hand.first else { wait(1); continue }
            var chosen = first
            var opt = app.descendants(matching: .any)["capture-option-0"]
            for c in hand {
                c.tap(); wait(0.4)
                opt = app.descendants(matching: .any)["capture-option-0"]
                if opt.exists { chosen = c; break }
                c.tap(); wait(0.2) // poista valinta
            }
            if !opt.exists { first.tap(); wait(0.3) }
            shot(String(format: "kasino-sel-%02d", i))
            if opt.exists {
                sawOptions = true
                opt.tap(); wait(0.4); shot(String(format: "kasino-preview-%02d", i))
                if !doubleTapped, app.descendants(matching: .any)["capture-option-1"].exists {
                    // Tuplanapautus ilman vahvistettua yhdistelmää: lyönti pöytään (ei ottoa).
                    opt.tap() // vahvistaa 1. yhdistelmän
                    wait(0.3); shot(String(format: "kasino-flight-%02d", i)); wait(1.5); continue
                }
            }
            if !doubleTapped {
                chosen.doubleTap(); doubleTapped = true
                wait(0.3); shot(String(format: "kasino-trail-%02d", i)); wait(1.0); shot(String(format: "kasino-trail-end-%02d", i))
                continue
            }
            if let b = moveButtons().first { b.tap() } else { first.tap() }
            wait(0.3); shot(String(format: "kasino-after-%02d", i)); wait(1.5)
        }
        print("KASINO options:", sawOptions, "doubleTapped:", doubleTapped)
    }

    /// Kasino/laistokasino loppuun asti: kuvaa jaon/kierroksen yhteenvedot (syrjään pantu, kukaan ei saanut, tulosotsikko, bottien numerointi).
    /// Käyttö: `TEST_RUNNER_KP_DEMO=laistokasino:eight:2` (oletus). Kuvat: kp-sum-<nimi>-<n>.png.
    func testKasinoSummary() {
        let demo = ProcessInfo.processInfo.environment["KP_DEMO"] ?? "laistokasino:eight:2"
        let tag = demo.replacingOccurrences(of: ":", with: "-")
        let en = ProcessInfo.processInfo.environment["KP_LANG"] == "en"
        launch(demo, lang: ProcessInfo.processInfo.environment["KP_LANG"] ?? "fi")
        wait(4); shot("sum-\(tag)-start")
        let end = Date().addingTimeInterval(Double(ProcessInfo.processInfo.environment["KP_TOUR_SECONDS"] ?? "") ?? 300)
        var shots = 0
        while Date() < end {
            if app.staticTexts[en ? "Total" : "Yhteensä"].exists {
                shots += 1; wait(0.8); shot("sum-\(tag)-\(shots)")
                // vieritä paneelia alas ja kuvaa uudelleen
                app.swipeUp(); wait(0.5); shot("sum-\(tag)-\(shots)-b")
                app.swipeUp(); wait(0.5); shot("sum-\(tag)-\(shots)-c")
                if app.staticTexts.matching(NSPredicate(format: "label CONTAINS 'pisteellä' OR label CONTAINS ' with ' OR label CONTAINS ' by '")).count > 0 { break }
                app.swipeDown(); app.swipeDown()
                if app.buttons[en ? "Close" : "Sulje"].exists { app.buttons[en ? "Close" : "Sulje"].tap() }
            }
            guard app.staticTexts[en ? "Your turn" : "Sinun vuorosi"].waitForExistence(timeout: 3) else { continue }
            wait(0.8)
            let hand = handCards()
            if hand.isEmpty { wait(0.5); continue }
            for c in hand {
                c.tap(); wait(0.3)
                let opt = app.descendants(matching: .any)["capture-option-0"]
                if opt.exists { opt.tap(); wait(0.2) }
                if let b = moveButtons().first { b.tap(); break }
                c.tap()
            }
            wait(1.0)
        }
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
        var burnClaimed = false, autoAccepted = false, burnPendingForMe = false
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
                shot("vp-burn-pending"); burnPendingForMe = true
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
            // Ilmoitus: valitaan arvolaatta (claim-<arvo>) ja vahvistetaan "Lyö …" -painikkeella.
            // Kolmannella vuorolla ilmoitetaan kaataja (10), jos mahdollista.
            let chips = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH 'claim-' AND identifier != 'claim-confirm'"))
            let wanted = app.buttons["claim-10"]
            if chips.count > 0 { (turn == 3 && wanted.exists ? wanted : chips.element(boundBy: 0)).tap(); wait(0.2) }
            let plays = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Lyö'")).allElementsBoundByIndex
            if let b = plays.first {
                XCTAssertTrue(b.label.contains("kuvapuoli alas, ilmoita"), "Siirron teksti: \(b.label)")
                if b.label.hasSuffix("ilmoita 10") { burnClaimed = true }
                b.tap(); playedFaceDown = true; wait(0.3); shot("vp-played-\(turn)")
            } else if app.buttons["Nosta pino"].exists {
                app.buttons["Nosta pino"].tap()
            }
            wait(0.6)
        }
        print("VP playedFaceDown=\(playedFaceDown) sawBluff=\(sawBluffButton) tapped=\(bluffTapped) burnClaimed=\(burnClaimed) burnPendingForMe=\(burnPendingForMe) autoAccepted=\(autoAccepted)")
        XCTAssertTrue(playedFaceDown, "Oma kuvapuoli alas -lyönti")
        XCTAssertTrue(sawBluffButton, "Valetta!-painike vuoron ulkopuolella")
        XCTAssertTrue(bluffTapped, "Valetta! painettu")
        // Odottava kaato osuu omalle päätökselle vain, jos botti ilmoittaa kaadon juuri ennen omaa vuoroa (satunnainen jako).
        // Palvelimen ajastin testataan deterministisesti: server/test/autoaccept.test.ts.
        if burnPendingForMe { XCTAssertTrue(autoAccepted, "Ilmoitetun kaadon automaattinen accept") }
        else { print("VP: odottavaa kaatoa ei osunut omalle vuorolle tässä jaossa") }
        try? app.debugDescription.write(toFile: "/tmp/kp-vp-tree.txt", atomically: true, encoding: .utf8)
    }

    /// Ristikontran punaisen kurkon hylkäys. Vaatii palvelimen, jossa `KP_DEV_SEEDS=ristikontra:<64 hex, ks. server/src/devseeds.ts>`
    /// (siemen 0x45: paikka 0 saa ♦K ja ♥K). Pelaa ♥K, odottaa oman vuoron, yrittää ♦K ja kuvaa animaation vaiheet.
    /// Reduce Motion: KP_REDUCE_MOTION=1. Kuvat: kp-rk-<vaihe>.png.
    func testRedKingRejection() {
        launch("ristikontra")
        wait(4); shot("rk-0-start")
        func card(_ rank: String, _ suit: String) -> XCUIElement {
            app.otherElements.matching(NSPredicate(format: "label CONTAINS[c] %@ AND label CONTAINS[c] %@", suit, rank)).element(boundBy: 0)
        }
        try? app.debugDescription.write(toFile: "/tmp/kp-rk-tree0.txt", atomically: true, encoding: .utf8)
        let hand = handCards()
        XCTAssertEqual(hand.count, 6, "Käsi: 6 korttia")
        // Käsi on järjestetty: 2♦ 9♣ 10♣ J♠ K♦ K♥ -> viimeinen on ♥K.
        hand.last?.tap(); wait(0.5); shot("rk-1-selected-kh")
        if let b = moveButtons().first { b.tap() }
        wait(1.5)
        // Odota oma vuoro uudelleen (botit pelaavat tikin loppuun, kortit täydennetään).
        XCTAssertTrue(app.staticTexts["Sinun vuorosi"].waitForExistence(timeout: 20), "Oma vuoro palaa")
        wait(1); shot("rk-2-before")
        let cards = handCards()
        XCTAssertEqual(cards.count, 6)
        // ♦K on järjestetyssä kädessä viimeisenä tai toiseksi viimeisenä (♥K pelattu): etsitään painikkeesta.
        var tried = false
        for c in cards.reversed() {
            c.tap(); wait(0.4)
            if let b = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Yritä'")).allElementsBoundByIndex.first {
                shot("rk-3-selected-kd")
                b.tap(); tried = true; break
            }
            if app.buttons["Tyhjennä valinta"].exists { app.buttons["Tyhjennä valinta"].tap() }
        }
        XCTAssertTrue(tried, "Yritä pelata -painike löytyi")
        // Kuvakaappaus vie itsessään ~0,3 s: otetaan peräkkäin ja kirjataan kulunut aika (printti) vaiheiden tunnistamiseen.
        let t0 = Date()
        for i in 0..<14 {
            shot(String(format: "rk-4-%02d", i))
            print(String(format: "RK shot %02d t=%.2f", i, Date().timeIntervalSince(t0)))
            wait(0.25)
        }
        try? app.debugDescription.write(toFile: "/tmp/kp-rk-tree1.txt", atomically: true, encoding: .utf8)
    }
}
