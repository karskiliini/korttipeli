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
        // KP_DEV_SCENARIO=paskahousu-hidden: palvelimen kehitysskenaario (palvelin `KP_DEV_SCENARIOS=1`); ilman muuttujaa käytös ennallaan.
        if let sc = ProcessInfo.processInfo.environment["KP_DEV_SCENARIO"], !sc.isEmpty { app.launchArguments += ["-demoScenario", sc] }
        // KP_DEMO_REACTIONS=1: voitto/häviö-reaktiot kaikille paikoille 3 s välein (DEBUG, ks. TableView).
        if ProcessInfo.processInfo.environment["KP_DEMO_REACTIONS"] == "1" { app.launchArguments.append("-kpDemoReactions") }
        app.launch()
    }

    func shot(_ name: String) {
        let dir = ProcessInfo.processInfo.environment["KP_SHOTS"] ?? "/tmp"
        let data = XCUIScreen.main.screenshot().pngRepresentation
        try? data.write(to: URL(fileURLWithPath: "\(dir)/kp-\(name).png"))
    }


    /// Tallentaa kaikki näkyvät elementit (tyyppi, label, frame) tiedostoon kp-tree-<nimi>.txt.
    func dumpTree(_ name: String) {
        guard let root = try? app.snapshot() else { return }
        var lines: [String] = []
        func walk(_ s: XCUIElementSnapshot, _ d: Int) {
            if !s.label.isEmpty || s.elementType == .button { lines.append("\(String(repeating: " ", count: d))\(s.elementType.rawValue)\t\(s.label)\t\(s.frame)") }
            s.children.forEach { walk($0, d + 1) }
        }
        walk(root, 0)
        try? lines.joined(separator: "\n").write(toFile: "\(ProcessInfo.processInfo.environment["KP_SHOTS"] ?? "/tmp")/kp-tree-\(name).txt", atomically: true, encoding: .utf8)
    }

    /// Koetinkivi: käynnistää demon, odottaa ja tallentaa kuvan + puun. KP_DEMO, KP_LANG.
    func testProbe() {
        launch(ProcessInfo.processInfo.environment["KP_DEMO"] ?? "paskahousu::2", lang: ProcessInfo.processInfo.environment["KP_LANG"] ?? "fi")
        wait(5); shot("probe"); dumpTree("probe")
    }

    /// Pieni näyttö / kieli: lobby + "Perusta peli" -lomake, jokaisen pelin lomake vieritettynä (kp-<KP_SHOT_PREFIX>-lobby, -create-<peli>-<n>).
    /// Käyttö: `TEST_RUNNER_KP_LANG=en` ja SE-simulaattori. KP_DEMO=lobby (oletus).
    func testLobbyCreate() {
        let env = ProcessInfo.processInfo.environment
        let prefix = env["KP_SHOT_PREFIX"] ?? "lobbycreate"
        launch(env["KP_DEMO"] ?? "lobby", lang: env["KP_LANG"] ?? "fi")
        wait(6); shot("\(prefix)-lobby"); dumpTree("\(prefix)-lobby")
        let create = app.buttons.matching(NSPredicate(format: "label CONTAINS 'Perusta peli' OR label CONTAINS 'Create'")).firstMatch
        guard create.waitForExistence(timeout: 10) else { print("KP_OUT ERROR ei Perusta peli -nappia"); XCTFail("Perusta peli puuttuu"); return }
        create.tap(); wait(1.5)
        let games = Int(env["KP_GAMES"] ?? "") ?? 4
        for gi in 0..<games {
            if gi > 0 {
                let picker = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Peli' OR label BEGINSWITH 'Game'")).firstMatch
                guard picker.exists else { break }
                picker.tap(); wait(0.8)
                if gi == 1 { shot("\(prefix)-create-menu") }
                let items = app.collectionViews.buttons.allElementsBoundByIndex
                let menu = app.menuItems.allElementsBoundByIndex
                let list = menu.isEmpty ? items : menu
                if gi < list.count { list[gi].tap() } else { app.tap(); break }
                wait(1)
            }
            shot("\(prefix)-create-\(gi)-0"); dumpTree("\(prefix)-create-\(gi)")
            for n in 1...5 { app.swipeUp(); wait(0.5); shot("\(prefix)-create-\(gi)-\(n)") }
            for _ in 0..<5 { app.swipeDown(); wait(0.2) }
        }
    }

    /// Risti-seiskan antamisen merkin kuvat: pelaa vuorot (käsikortti + siirtopainike) ja ottaa kuvan, kun ohjeteksti
    /// ("Anna kortti" = antaja, "antaa sinulle" = vastaanottaja, muuten sivullinen) ilmestyy; max 2 kuvaa per rooli.
    /// Käyttö: KP_LIVE=1 KP_SERVER=ws://localhost:8710 KP_SHOT_PREFIX=give-17 (valinnainen KP_REDUCE_MOTION=1, KP_DEMO=ristiseiska::3).
    func testGiveSignTour() {
        let env = ProcessInfo.processInfo.environment
        let prefix = env["KP_SHOT_PREFIX"] ?? "give"
        launch(env["KP_DEMO"] ?? "ristiseiska::3", lang: env["KP_LANG"] ?? "fi")
        wait(5)
        var counts: [String: Int] = [:]
        let end = Date().addingTimeInterval(Double(env["KP_GIVE_SECONDS"] ?? "150") ?? 150)
        while Date() < end {
            func has(_ frag: String) -> Bool { app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", frag)).firstMatch.exists }
            let role = has("Anna kortti") ? "giver" : (has("antaa sinulle") ? "receiver" : (has("miettii, minkä kortin antaa pelaajalle") ? "other" : nil))
            if let role, counts[role, default: 0] < 2 {
                wait(1.6)
                shot("\(prefix)-\(role)-\(counts[role, default: 0])"); counts[role, default: 0] += 1
                if counts["giver"] ?? 0 >= 2, counts["receiver"] ?? 0 >= 2, counts["other"] ?? 0 >= 2 { break }
                continue
            }
            if role == nil, app.staticTexts["Sinun vuorosi"].exists {
                let hand = handCards()
                for c in hand { c.tap(); wait(0.3); if let b = moveButtons().first { b.tap(); break }; c.tap() }
            }
            wait(0.7)
        }
        print("KP_OUT give counts \(counts)")
    }

    /// Risti-seiskan antamisen merkki DEV-skenaariosta (palvelin `KP_DEV_SCENARIOS=1`): kuva heti, kun ohjeteksti ilmestyy.
    /// Käyttö: TEST_RUNNER_KP_LIVE=1 TEST_RUNNER_KP_DEV_SCENARIO=ristiseiska-give-giver|-receiver|-other TEST_RUNNER_KP_DEMO=ristiseiska:perinteinen:3
    /// TEST_RUNNER_KP_SHOT_PREFIX=give-se (kp-<prefix>-<rooli>.png; KP_GIVE_SETTLE = odotus ohjetekstin jälkeen, oletus 1.2 s).
    func testGiveScenarioShot() {
        let env = ProcessInfo.processInfo.environment
        let prefix = env["KP_SHOT_PREFIX"] ?? "give"
        launch(env["KP_DEMO"] ?? "ristiseiska:perinteinen:3", lang: env["KP_LANG"] ?? "fi")
        let end = Date().addingTimeInterval(60)
        var role: String?
        while Date() < end, role == nil {
            func has(_ frag: String) -> Bool { app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", frag)).firstMatch.exists }
            role = has("Anna kortti") ? "giver" : (has("antaa sinulle") ? "receiver" : (has("miettii, minkä kortin antaa pelaajalle") ? "other" : nil))
            if role == nil { wait(0.3) }
        }
        guard let role else { XCTFail("Antamisen ohjetekstiä ei näkynyt"); return }
        wait(Double(env["KP_GIVE_SETTLE"] ?? "") ?? 1.2)
        shot("\(prefix)-\(role)"); dumpTree("\(prefix)-\(role)")
        print("KP_OUT give role \(role)")
    }

    func wait(_ s: Double) { Thread.sleep(forTimeInterval: s) }

    static let nonMove: Set<String> = ["Log and chat", "Options", "Lobby", "Valinnat", "Loki ja chat", "Back", "Takaisin"]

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

    func moveButtons(maxY: Double = 0.85) -> [XCUIElement] {
        // Luetaan yhdestä snapshotista (indeksikohtainen kysely kilpailee päivittyvän näkymän kanssa, erityisesti hitaalla SE-simulaattorilla).
        guard let root = try? app.snapshot() else { return [] }
        var labels: [String] = []
        func walk(_ s: XCUIElementSnapshot) {
            if s.elementType == .button, !s.label.isEmpty, !Self.nonMove.contains(s.label), s.frame.minY > app.frame.height * 0.3, s.frame.minY < app.frame.height * maxY, !labels.contains(s.label) { labels.append(s.label) }
            s.children.forEach(walk)
        }
        walk(root)
        return labels.map { app.buttons[$0].firstMatch }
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
                c.tap()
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
                    c.tap()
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
                    c.tap()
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

    /// Paskahousu 2 p.: monivalinta + tuplanapautus, sääntö-popup ("Älä näytä näitä").
    func testPaskahousuFeatures() {
        launch("paskahousu::2")
        wait(5); shot("ph-0")
        func cards(_ rank: String) -> [XCUIElement] {
            app.otherElements.matching(NSPredicate(format: "label ENDSWITH %@ AND NOT label CONTAINS ','", "-" + rank)).allElementsBoundByIndex.filter { $0.frame.minY > app.frame.height * 0.7 }
        }
        let sevens = cards("7")
        print("SEVENS", sevens.count)
        if sevens.count >= 2 {
            sevens[0].tap(); wait(0.4); sevens[1].tap(); wait(0.6); shot("ph-multi-selected"); dumpTree("ph-multi")
            sevens[1].doubleTap(); wait(0.5); shot("ph-doubletap-a"); wait(1.5); shot("ph-doubletap-b")
        }
        var popup = false
        for round in 0..<40 where !popup {
            if app.staticTexts["Sinun vuorosi"].waitForExistence(timeout: 6) {
                wait(0.8)
                for c in handCards() {
                    c.tap(); wait(0.6)
                    if app.staticTexts["Siirto ei ole sallittu"].exists || app.buttons["Älä näytä näitä"].exists { popup = true; shot("ph-popup-\(round)"); dumpTree("ph-popup"); break }
                    if let b = moveButtons().first(where: { $0.label != "Nosta pino" }) { b.tap(); wait(1.2); break }
                }
            }
        }
        print("POPUP", popup)
        if popup {
            app.buttons["Älä näytä näitä"].tap(); wait(0.6); shot("ph-popup-disabled")
        }
    }

    /// Pikalyönti: etsii vuoron, jossa kaksi samanarvoista korttia on lailliset yhdessä: monivalinta + tuplanapautus.
    func testQuickPlay() {
        launch("paskahousu::2")
        wait(5)
        let end = Date().addingTimeInterval(240)
        while Date() < end {
            guard app.staticTexts["Sinun vuorosi"].waitForExistence(timeout: 6) else { continue }
            wait(1.0)
            let hand = app.otherElements.matching(NSPredicate(format: "label MATCHES '[a-z]+-[0-9A-Za-z]+'")).allElementsBoundByIndex.filter { $0.frame.minY > app.frame.height * 0.7 && $0.frame.width < 120 }
            var byRank: [String: [XCUIElement]] = [:]
            for c in hand { byRank[String(c.label.split(separator: "-").last ?? ""), default: []].append(c) }
            var done = false
            for (rank, cs) in byRank where cs.count >= 2 && rank != "2" {
                cs[0].tap(); wait(0.4)
                // jos ensimmäinen ei ole laillinen, popup/valinta; jatketaan silti
                cs[1].tap(); wait(0.7)
                shot("quick-selected-\(rank)")
                if let b = moveButtons().first(where: { $0.label != "Nosta pino" }) {
                    print("KP_OUT quick move button:", b.label)
                    cs[1].doubleTap(); wait(0.4); shot("quick-dbl-a"); wait(1.5); shot("quick-dbl-b")
                    done = true; break
                }
                cs[1].tap(); cs[0].tap()
            }
            if done { return }
            // pelaa jotain muuta
            if app.buttons["Nosta pino"].exists { app.buttons["Nosta pino"].tap(); continue }
            for c in handCards() { c.tap(); wait(0.4); if let b = moveButtons().first { b.tap(); break } else { c.tap() } }
            wait(1.2)
        }
        XCTFail("ei paria")
    }

    /// Liukuvalinta: etsii vuoron, jossa on kaksi samanarvoista korttia, ja liu'uttaa ensimmäisestä viimeiseen (ajettu 15.10., läpi).
    func testSwipeSelect() {
        launch("paskahousu::2")
        wait(5)
        let end = Date().addingTimeInterval(240)
        while Date() < end {
            guard app.staticTexts["Sinun vuorosi"].waitForExistence(timeout: 6) else { continue }
            wait(1.0)
            let hand = app.otherElements.matching(NSPredicate(format: "label MATCHES '[a-z]+-[0-9A-Za-z]+'")).allElementsBoundByIndex.filter { $0.frame.minY > app.frame.height * 0.7 && $0.frame.width < 120 }
            var byRank: [String: [XCUIElement]] = [:]
            for c in hand { byRank[String(c.label.split(separator: "-").last ?? ""), default: []].append(c) }
            for (rank, cs) in byRank where cs.count >= 2 && rank != "2" {
                shot("swipe-before-\(rank)")
                // Kuvat liukuman AIKANA taustasäikeestä (korostus).
                let g = DispatchGroup(); g.enter()
                let dir = ProcessInfo.processInfo.environment["KP_SHOTS"] ?? "/tmp"
                nonisolated(unsafe) let grp = g
                Thread.detachNewThread {
                    Thread.sleep(forTimeInterval: 0.5)
                    for i in 0..<4 {
                        let data = XCUIScreen.main.screenshot().pngRepresentation
                        try? data.write(to: URL(fileURLWithPath: "\(dir)/kp-swipe-during-\(i).png"))
                        Thread.sleep(forTimeInterval: 0.15)
                    }
                    grp.leave()
                }
                cs[0].press(forDuration: 0.6, thenDragTo: cs[cs.count - 1], withVelocity: .slow, thenHoldForDuration: 0.8)
                g.wait()
                wait(0.8); shot("swipe-after-\(rank)")
                return
            }
            if app.buttons["Nosta pino"].exists { app.buttons["Nosta pino"].tap(); continue }
            for c in handCards() { c.tap(); wait(0.4); if let b = moveButtons().first { b.tap(); break } else { c.tap() } }
            wait(1.2)
        }
        XCTFail("ei paria")
    }

    /// Options-sivulaatikko ja sääntöopas.
    func testOptions() {
        let lang = ProcessInfo.processInfo.environment["KP_LANG"] ?? "fi"
        launch(ProcessInfo.processInfo.environment["KP_DEMO"] ?? "paskahousu::2", lang: lang)
        wait(4)
        let opt = app.buttons[lang == "en" ? "Options" : "Valinnat"]
        XCTAssertTrue(opt.waitForExistence(timeout: 5))
        opt.tap(); wait(1.2); shot("opt-1"); dumpTree("opt-1")
        app.swipeUp(); wait(0.6); shot("opt-2"); dumpTree("opt-2")
        let guide = app.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'sääntö' OR label CONTAINS[c] 'rules' OR label CONTAINS[c] 'guide'")).firstMatch
        if guide.exists { guide.tap(); wait(1.0); shot("opt-guide-1"); dumpTree("opt-guide"); app.swipeUp(); wait(0.5); shot("opt-guide-2") } else { print("KP_OUT ei opas-nappia") }
    }

    /// Pinon nosto pinoa napauttamalla (pickUp laillinen).
    func testPileTap() {
        launch("paskahousu::2")
        wait(5)
        let end = Date().addingTimeInterval(240)
        while Date() < end {
            if app.staticTexts["Sinun vuorosi"].waitForExistence(timeout: 6) {
                wait(0.8)
                if app.buttons["Nosta pino"].exists && handCards().count > 0 {
                    shot("pile-before")
                    let pile = app.otherElements.matching(NSPredicate(format: "label BEGINSWITH 'Pino,'")).firstMatch
                    pile.tap(); wait(0.3); shot("pile-after-a"); wait(1.5); shot("pile-after-b")
                    return
                }
                for c in handCards() { c.tap(); wait(0.4); if let b = moveButtons().first(where: { $0.label != "Nosta pino" }) { b.tap(); break } else { c.tap() } }
                wait(1.2)
            }
        }
        XCTFail("ei nostoa")
    }

    /// Videokuvaukseen (`xcrun simctl io booted recordVideo`): käynnistää demon ja pelaa omat vuorot ilman kuvakaappauksia,
    /// jotta jako, lyönnit ja tikkipinot tallentuvat videolle. KP_DEMO, KP_TOUR_SECONDS (oletus 60).
    func testWatchVideo() {
        launch(ProcessInfo.processInfo.environment["KP_DEMO"] ?? "ristikontra")
        let end = Date().addingTimeInterval(Double(ProcessInfo.processInfo.environment["KP_TOUR_SECONDS"] ?? "") ?? 60)
        while Date() < end {
            if app.staticTexts["Sinun vuorosi"].exists {
                if let b = moveButtons().first, handCards().isEmpty { b.tap(); wait(0.5); continue }
                for c in handCards() {
                    c.tap(); wait(0.2)
                    if let b = moveButtons().first { b.tap(); break }
                    c.tap()
                }
            }
            wait(0.5)
        }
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
                    c.tap()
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
        var lastHandCount = -1, stalledRounds = 0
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
            // Katkaisu: jos käden koko ei muutu kolmella peräkkäisellä kierroksella, mikään kortti ei etene.
            if hand.count != lastHandCount { lastHandCount = hand.count; stalledRounds = 0 } else { stalledRounds += 1 }
            if stalledRounds >= 3 {
                XCTFail("testKasinoSummary: kortit eivät etene 3 peräkkäisellä kierroksella (käsi \(hand.count) korttia, demo \(demo)); ajuri katkaistu")
                break
            }
            for c in hand {
                c.tap(); wait(0.3)
                let opt = app.descendants(matching: .any)["capture-option-0"]
                if opt.exists {
                    // Oton valinta: ensimmäinen napautus on esikatselu, toinen vahvistaa.
                    opt.tap(); wait(0.2)
                    if opt.exists { opt.tap(); wait(0.2) }
                    break // otto pelattu, kortti poistui kädestä
                }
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
            c.tap()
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

    /// Animaatiotarkistus: käynnistää demon ja odottaa KP_WATCH_SECONDS (oletus 60) s; oma paikka pelaa autopilotilla
    /// (`TEST_RUNNER_KP_TURN_TIMEOUT=1`). Kuvasarja otetaan rinnalla `simctl io booted recordVideo` + ffmpeg. KP_DEMO, KP_LANG.
    func testAnimCapture() {
        let env = ProcessInfo.processInfo.environment
        launch(env["KP_DEMO"] ?? "ristikontra::4", lang: env["KP_LANG"] ?? "fi")
        let secs = Double(env["KP_WATCH_SECONDS"] ?? "") ?? 60
        let dir = env["KP_SHOTS"] ?? "/tmp"
        let prefix = env["KP_SHOT_PREFIX"] ?? "seq"
        let g = DispatchGroup(); g.enter()
        nonisolated(unsafe) let grp = g
        // Tiheä kuvasarja taustasäikeestä (simctl recordVideo voi olla varattu): kp-<prefix>-<n>-<ms>.png.
        Thread.detachNewThread {
            let t0 = Date(); var n = 0
            while Date().timeIntervalSince(t0) < secs {
                let data = XCUIScreen.main.screenshot().pngRepresentation
                let ms = Int(Date().timeIntervalSince(t0) * 1000)
                try? data.write(to: URL(fileURLWithPath: String(format: "%@/kp-%@-%04d-%06d.png", dir, prefix, n, ms)))
                n += 1
            }
            grp.leave()
        }
        g.wait()
    }

    /// Tilannetutkain: kirjaa sekunnin välein pinon saavutettavuusotsikon ja vuorotekstin (KP_PROBE_FILE).
    func testPileProbe() {
        let env = ProcessInfo.processInfo.environment
        launch(env["KP_DEMO"] ?? "paskahousu::3")
        let out = env["KP_PROBE_FILE"] ?? "/tmp/kp-probe.txt"
        var lines: [String] = []
        let t0 = Date()
        while Date().timeIntervalSince(t0) < (Double(env["KP_WATCH_SECONDS"] ?? "") ?? 60) {
            let q = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'korttia' OR label BEGINSWITH 'Vuorossa' OR label BEGINSWITH 'Sinun vuorosi'"))
            let labels = (0..<min(q.count, 12)).map { q.element(boundBy: $0).label }
            lines.append(String(format: "%.1f %@", Date().timeIntervalSince(t0), labels.joined(separator: " | ")))
            Thread.sleep(forTimeInterval: 0.25)
        }
        try? lines.joined(separator: "\n").write(toFile: out, atomically: true, encoding: .utf8)
    }

    /// Katselu: odottaa pelin loppuun (autopilot: KP_TURN_TIMEOUT=1), kuvaa tulosikkunan, painaa "Uusi peli" ja kuvaa uuden jaon.
    /// Kuvat: kp-watch-<tag>-*.png; KP_DEMO, KP_WATCH_SECONDS. Kaadon ja käsiviuhkan kuvasarjat otetaan rinnalla `simctl io recordVideo`lla.
    func testWatchToEnd() {
        let demo = ProcessInfo.processInfo.environment["KP_DEMO"] ?? "paskahousu::3"
        launch(demo)
        wait(3); shot("watch-start")
        let rematch = app.buttons["Uusi peli"]
        let end = Date().addingTimeInterval(Double(ProcessInfo.processInfo.environment["KP_WATCH_SECONDS"] ?? "") ?? 240)
        var i = 0
        while Date() < end, !rematch.exists {
            i += 1
            if i % 4 == 0 { shot(String(format: "watch-%03d", i)) }
            wait(1)
        }
        XCTAssertTrue(rematch.exists, "Uusi peli -nappi näkyy pelin päätyttyä")
        wait(1); shot("watch-result"); dumpTree("watch-result")
        for b in ["Näytä pöytä", "Poistu", "Uusi peli"] {
            let e = app.buttons[b]
            XCTAssertTrue(e.exists, "\(b) näkyy")
            XCTAssertTrue(app.frame.contains(e.frame), "\(b) mahtuu näytölle: \(e.frame) vs \(app.frame)")
        }
        rematch.tap(); wait(3); shot("watch-rematch-1"); wait(4); shot("watch-rematch-2")
        XCTAssertFalse(app.buttons["Uusi peli"].exists, "Tulosikkuna sulkeutui uuden pelin alkaessa")
    }

    /// Poistu kesken pelin: Valinnat -> "Poistu pöydästä" -> vahvistusdialogi; "Peruuta" jättää pöytään, "Poistu" vie lobbyyn.
    func testLeaveMidGame() {
        launch("paskahousu::3")
        wait(5)
        app.buttons["Valinnat"].tap(); wait(1)
        let leave = app.buttons["Poistu pöydästä"]
        if !leave.exists { app.swipeUp(); wait(0.6) }
        XCTAssertTrue(leave.exists); shot("leave-1-options")
        leave.tap(); wait(1); shot("leave-2-alert"); dumpTree("leave-alert")
        XCTAssertTrue(app.alerts.firstMatch.waitForExistence(timeout: 3), "Vahvistusdialogi")
        app.alerts.firstMatch.buttons.element(boundBy: 0).tap(); wait(1); shot("leave-3-cancelled")
        XCTAssertTrue(app.buttons["Valinnat"].exists || leave.exists, "Peruutus jättää pöytään")
        if !leave.exists, app.buttons["Valinnat"].exists { app.buttons["Valinnat"].tap(); wait(1) }
        if !leave.exists { app.swipeUp(); wait(0.6) }
        leave.tap(); wait(1)
        app.alerts.firstMatch.buttons["Poistu"].tap(); wait(2); shot("leave-4-lobby")
    }

    /// Kaato: autopilot pelaa; kun "Kaato!"-teksti havaitaan, kirjataan aika (KAATO t=...) videon kehysten tunnistamiseen
    /// ja otetaan kuvasarja kp-kaato2-<n>.png. Ajetaan `simctl io recordVideo`n kanssa.
    func testKaato() {
        let env = ProcessInfo.processInfo.environment
        let lang = env["KP_LANG"] ?? "fi"
        // KP_SHOT_PREFIX: kuvien nimen alku (oletus kaato2); teksti kielen mukaan (fi "Kaato!", en "Burn!").
        let prefix = env["KP_SHOT_PREFIX"] ?? "kaato2"
        let label = lang == "en" ? "Burn!" : "Kaato!"
        launch(env["KP_DEMO"] ?? "paskahousu::3", lang: lang)
        let t0 = Date()
        let end = t0.addingTimeInterval(Double(env["KP_WATCH_SECONDS"] ?? "") ?? 150)
        var bursts = 0
        while Date() < end, bursts < 3 {
            if app.staticTexts[label].exists {
                print(String(format: "KAATO t=%.2f", Date().timeIntervalSince(t0)))
                for i in 0..<8 { shot("\(prefix)-\(bursts)-\(i)"); print(String(format: "KAATO shot %d t=%.2f", i, Date().timeIntervalSince(t0))); wait(0.2) }
                bursts += 1; wait(3)
            }
        }
        XCTAssertGreaterThan(bursts, 0, "Kaato havaittu")
    }

    /// Käsikortit, joiden label päättyy "-<arvo>" (esim. "risti-4"), napautuskoordinaatteina.
    /// Korttien a11y-labelit käyttävät suomalaisia kuvakorttien nimiä ("hertta-kuningas"): K/Q/J/A -> nimi.
    func rankLabelSuffixes(_ rank: String) -> [String] {
        let names = ["K": "kuningas", "Q": "rouva", "J": "jätkä", "A": "ässä"]
        return ["-" + rank] + (names[rank.uppercased()].map { ["-" + $0] } ?? [])
    }

    func handCards(rank: String) -> [XCUICoordinate] {
        let suffixes = rankLabelSuffixes(rank)
        guard let root = try? app.snapshot() else { return [] }
        var frames: [CGRect] = []
        func walk(_ s: XCUIElementSnapshot) {
            let f = s.frame
            if s.elementType == .other, suffixes.contains(where: { s.label.hasSuffix($0) }) || s.label.hasPrefix(rank + " of "), f.minY > app.frame.height * 0.7, f.width > 20, f.width < 160 { frames.append(f) }
            s.children.forEach(walk)
        }
        walk(root)
        let origin = app.coordinate(withNormalizedOffset: .zero)
        return frames.map { origin.withOffset(CGVector(dx: $0.midX, dy: $0.midY)) }
    }

    /// Neljä samaa (livepalvelin, kiinteä siemen): palvelin `KP_DEV_SEEDS=paskahousu:...a41b` (paikka 0 aloittaa, käsi 3♦ 4♣ 4♦ 4♥ 4♠).
    /// Lyö neljä nelosta -> Kaada / Älä kaada -napit. `KP_FOUR=burn` (oletus) kuvaa kaatoesityksen, `KP_FOUR=keep` jättää pinon.
    /// Palvelimen pitää olla käynnissä osoitteessa KP_SERVER. Kuvat: kp-<KP_SHOT_PREFIX>-*.png (oletus kp-1145-four).
    func testFourOfKind() {
        let env = ProcessInfo.processInfo.environment
        let mode = env["KP_FOUR"] ?? "burn"
        let lang = env["KP_LANG"] ?? "fi"
        let prefix = env["KP_SHOT_PREFIX"] ?? "1145-four"
        let burnBtn = lang == "en" ? "Burn" : "Kaada"
        let keepBtn = lang == "en" ? "Don't burn" : "Älä kaada"
        let burnLabel = lang == "en" ? "Burn!" : "Kaato!"
        launch(env["KP_DEMO"] ?? "paskahousu::2", lang: lang)
        XCTAssertTrue(app.staticTexts[lang == "en" ? "Your turn" : "Sinun vuorosi"].waitForExistence(timeout: 20), "Oma vuoro")
        wait(1); shot("\(prefix)-0-start")
        let fours = handCards(rank: "4")
        XCTAssertEqual(fours.count, 4, "Neljä nelosta kädessä")
        for c in fours { c.tap(); wait(0.3) }
        shot("\(prefix)-1-selected")
        guard let play = moveButtons().first else { return XCTFail("Ei siirtopainiketta") }
        let reduceMotion = env["KP_REDUCE_MOTION"] == "1"
        let tPlay = Date()
        play.tap()
        // Napit tulevat vasta kun lyöntilento on perillä (Reduce Motion: heti): näytteistä kuvat ja mittaa ensimmäinen näkyminen.
        var firstButtons: TimeInterval?
        for i in 0..<40 {
            let t = Date().timeIntervalSince(tPlay)
            let visible = app.buttons[burnBtn].exists
            if i < 14 { shot("\(prefix)-flight-\(String(format: "%02d", i))") }
            print(String(format: "KP_OUT four choice sample %d t=%.2f buttons=%@", i, t, visible ? "yes" : "no"))
            if visible { firstButtons = t; break }
            wait(0.1)
        }
        print("KP_OUT four choice firstButtons=\(firstButtons.map { String(format: "%.2f", $0) } ?? "never") reduceMotion=\(reduceMotion)")
        XCTAssertNotNil(firstButtons, "Kaada-nappi")
        XCTAssertTrue(app.buttons[burnBtn].waitForExistence(timeout: 5), "Kaada-nappi")
        XCTAssertTrue(app.buttons[keepBtn].exists, "Älä kaada -nappi")
        shot("\(prefix)-2-choice"); dumpTree("\(prefix)-choice")
        if mode == "keep" {
            app.buttons[keepBtn].tap()
            for i in 0..<6 { wait(0.5); shot("\(prefix)-keep-\(i)") }
            XCTAssertFalse(app.buttons[burnBtn].exists, "Valintanapit poistuivat")
            XCTAssertFalse(app.staticTexts[burnLabel].exists, "Ei kaatoa")
            return
        }
        app.buttons[burnBtn].tap()
        let t0 = Date()
        var sawBurn = false, firstBurn: TimeInterval = 0, lastBurn: TimeInterval = 0
        for i in 0..<24 {
            shot("\(prefix)-burn-\(String(format: "%02d", i))")
            let t = Date().timeIntervalSince(t0)
            if app.staticTexts[burnLabel].exists { if !sawBurn { firstBurn = t }; sawBurn = true; lastBurn = t }
            print(String(format: "KP_OUT four burn shot %d t=%.2f burnText=%@", i, t, app.staticTexts[burnLabel].exists ? "yes" : "no"))
            wait(0.15)
        }
        print(String(format: "KP_OUT four burnText first=%.2f last=%.2f", firstBurn, lastBurn))
        XCTAssertTrue(sawBurn, "Kaato!-teksti näkyi")
        XCTAssertGreaterThan(lastBurn - firstBurn, 1.0, "Kaato-teksti näkyy yli sekunnin")
    }

    /// Sääntö-toast + pakan kerrospino + pakan napautus (Kokeile pakasta). Hyvä ajaa kapealla SE-simulaattorilla.
    /// Palvelin ilman vuoroaikaa (demo: KP_TURN_TIMEOUT ei asetettu). Kuvat kp-<KP_SHOT_PREFIX>-toast-*, -deck-*, -try-*.
    func testToastDeckTry() {
        let env = ProcessInfo.processInfo.environment
        let prefix = env["KP_SHOT_PREFIX"] ?? "1145"
        // KP_LANG=en: englanninkielinen toast-osuus; KP_TOAST_ONLY=1 lopettaa toastin jälkeen (ei pakkakierrosta).
        let lang = env["KP_LANG"] ?? "fi"
        let yourTurn = lang == "en" ? "Your turn" : "Sinun vuorosi"
        launch(env["KP_DEMO"] ?? "paskahousu::2", lang: lang)
        XCTAssertTrue(app.staticTexts[yourTurn].waitForExistence(timeout: 20)); wait(1)
        setOption(lang == "en" ? "Show rule messages for illegal moves" : "Näytä sääntöviestit laittomista siirroista", on: true)
        shot("\(prefix)-toast-0")
        // Aloitus: lyö KP_FIRST_RANK (oletus 7; siemen ...3e: 7♥, botti vastaa D:llä -> kädessä ei lyötävää, Kokeile pakasta laillinen).
        if let c = handCards(rank: env["KP_FIRST_RANK"] ?? "7").first { c.tap(); wait(0.3); moveButtons().first?.tap() }
        wait(3)
        let tryLabel = NSPredicate(format: lang == "en" ? "label CONTAINS[c] 'from the deck'" : "label CONTAINS[c] 'pakasta'")
        XCTAssertTrue(app.staticTexts[yourTurn].waitForExistence(timeout: 20)); wait(1.5)
        shot("\(prefix)-toast-0")
        print("KP_OUT stuck, tryDeck button:", app.buttons.matching(tryLabel).firstMatch.exists)
        // Toast: napauta laitonta korttia -> toast, 5 s häviää, napautus sulkee.
        if let k = handCards().first {
            k.tap(); wait(0.5); shot("\(prefix)-toast-1"); dumpTree("\(prefix)-toast-1")
            wait(3); shot("\(prefix)-toast-2-3s")
            wait(3); shot("\(prefix)-toast-3-6s")
            k.tap(); wait(0.6); shot("\(prefix)-toast-4-again")
            let toast = app.staticTexts.matching(NSPredicate(format: lang == "en" ? "label CONTAINS[c] 'pile' OR label CONTAINS[c] 'allowed' OR label CONTAINS[c] 'deck'" : "label CONTAINS[c] 'pinon' OR label CONTAINS[c] 'sallittu' OR label CONTAINS[c] 'pakasta'")).firstMatch
            print("KP_OUT toast exists:", toast.exists, toast.label)
            if toast.exists { toast.tap(); wait(0.5); shot("\(prefix)-toast-5-tapped"); print("KP_OUT toast after tap:", toast.exists) }
        }
        if env["KP_TOAST_ONLY"] == "1" { return }
        // Pelaa läpi: kuvat pakasta joka vuorolla, pakan napautus kun Kokeile pakasta on laillinen.
        var tried = false, n = 0
        let end = Date().addingTimeInterval(Double(env["KP_WATCH_SECONDS"] ?? "") ?? 200)
        while Date() < end, !app.buttons["Uusi peli"].exists {
            guard app.staticTexts["Sinun vuorosi"].waitForExistence(timeout: 8) else { continue }
            wait(0.8); n += 1
            shot("\(prefix)-deck-\(String(format: "%02d", n))")
            let tryBtn = app.buttons.matching(tryLabel).firstMatch
            if tryBtn.exists, !tried {
                shot("\(prefix)-try-0-before")
                let deck = app.otherElements.matching(NSPredicate(format: "label == 'Pakka'")).firstMatch
                deck.tap(); tried = true
                wait(0.5); shot("\(prefix)-try-1"); wait(1.5); shot("\(prefix)-try-2")
                print("KP_OUT try deck tapped; button still:", tryBtn.exists)
                continue
            }
            var played = false
            for c in handCards() {
                c.tap(); wait(0.3)
                if let b = moveButtons().first(where: { $0.label != "Nosta pino" }) { b.tap(); played = true; break }
            }
            if !played, let b = moveButtons().first { b.tap() }
            wait(1.2)
        }
        print("KP_OUT deck shots", n, "tried", tried)
        XCTAssertTrue(tried, "Pakan napautus kokeiltu")
    }

    /// Kokeile pakasta -kääntöanimaatio: pelaa kunnes "Kokeile pakasta" on laillinen, napauttaa pakkaa ja ottaa
    /// tiheän kuvasarjan lennon aikana (kp-<KP_SHOT_PREFIX>-flip-<n>.png) sekä muutaman kuvan lennon jälkeen.
    /// Palvelin: `KP_DEV_SEEDS=paskahousu:<62 nollaa>3e` (sama kuin testToastDeckTry). Reduce Motion: `KP_REDUCE_MOTION=1`.
    /// Ruotsalainen (piilokortti): `KP_DEMO=paskahousu:ruotsalainen:2`, kuvaa piilokortin paljastuksen kun kädet ja avokortit ovat loppu.
    func testDeckFlip() {
        let env = ProcessInfo.processInfo.environment
        let prefix = env["KP_SHOT_PREFIX"] ?? "flip"
        let lang = env["KP_LANG"] ?? "fi"
        launch(env["KP_DEMO"] ?? "paskahousu::2", lang: lang)
        let myTurn = app.staticTexts["Sinun vuorosi"].waitForExistence(timeout: 20)
        shot("\(prefix)-flip-start"); XCTAssertTrue(myTurn); wait(1)
        if let c = handCards(rank: env["KP_FIRST_RANK"] ?? "7").first { c.tap(); wait(0.3); moveButtons().first?.tap() }
        wait(3)
        let tryLabel = NSPredicate(format: "label CONTAINS[c] 'pakasta'")
        var tried = false
        let end = Date().addingTimeInterval(Double(env["KP_WATCH_SECONDS"] ?? "") ?? 200)
        while Date() < end, !tried, !app.buttons["Uusi peli"].exists {
            guard app.staticTexts["Sinun vuorosi"].waitForExistence(timeout: 8) else { continue }
            wait(0.8)
            if app.buttons.matching(tryLabel).firstMatch.exists {
                shot("\(prefix)-flip-00-before"); dumpTree("\(prefix)-flip-before")
                app.otherElements.matching(NSPredicate(format: "label == 'Pakka'")).firstMatch.tap(); tried = true
                let t0 = Date()
                // KP_VIDEO=1: ei kuvasarjaa (kuvaus hidastaa), kuvataan simctl recordVideolla.
                if env["KP_VIDEO"] == "1" { wait(4) } else {
                    for i in 1...14 { shot("\(prefix)-flip-\(String(format: "%02d", i))"); print(String(format: "KP_OUT flip %d t=%.2f", i, Date().timeIntervalSince(t0))) }
                }
                wait(1.5); shot("\(prefix)-flip-90-after")
                continue
            }
            var played = false
            for c in handCards() {
                c.tap(); wait(0.3)
                if let b = moveButtons().first(where: { $0.label != "Nosta pino" }) { b.tap(); played = true; break }
            }
            if !played, let b = moveButtons().first { b.tap() }
            wait(1.2)
        }
        XCTAssertTrue(tried, "Pakan napautus kokeiltu")
    }

    /// Ruotsalainen paskahousu: pelaa käden ja pöytäkortit loppuun, napauttaa piilokorttia ja kuvaa paljastuksen lennon
    /// (kp-<KP_SHOT_PREFIX>-hidden-<n>.png). Pitkä: KP_WATCH_SECONDS (oletus 400). Reduce Motion: KP_REDUCE_MOTION=1.
    /// Luotettava reitti: palvelin `KP_DEV_SEEDS=paskahousu:0000000200000000000000000000000000000000000000000000000000000000` + KP_SERVER.
    /// Nopein reitti (DEV-skenaario, piilokorttivaihe heti): palvelin `KP_DEV_SCENARIOS=1`, testi `TEST_RUNNER_KP_DEV_SCENARIO=paskahousu-hidden`
    /// `TEST_RUNNER_KP_DEMO=paskahousu:ruotsalainen:2` (ks. SPEC.md, DEV-skenaario).
    func testHiddenFlip() {
        let env = ProcessInfo.processInfo.environment
        let prefix = env["KP_SHOT_PREFIX"] ?? "flip"
        var done = false
        // moveButtons() palauttaa myös pakan/pinon/pöytäkorttien napautusalueet (Pakka, Pino (n), Piilo, Pöytä): ne eivät ole siirtoja.
        // Käsi-/pöytäkortit ovat myös painikkeita (label "ruutu-3"); varsinaiset siirrot ovat "Lyö <kortti>".
        func plays() -> [XCUIElement] { moveButtons(maxY: 0.95).filter { $0.label.hasPrefix("Lyö") } }
        // Uusi peli jos botti ehtii voittaa ennen piilokortteja (satunnaisjako).
        for _ in 0..<10 where !done {
            launch(env["KP_DEMO"] ?? "paskahousu:ruotsalainen:2")
            let ready = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Valmis'")).element(boundBy: 0)
            if ready.waitForExistence(timeout: 5) { ready.tap() }
            let end = Date().addingTimeInterval(Double(env["KP_WATCH_SECONDS"] ?? "") ?? 400)
            while Date() < end, !done, !app.buttons["Uusi peli"].exists {
                guard app.staticTexts["Sinun vuorosi"].waitForExistence(timeout: 8) else { shot("\(prefix)-last-wait"); continue }
                wait(0.6)
                // Neljä samaa pinon päällä: kaada pino.
                if app.buttons["Kaada"].exists { app.buttons["Kaada"].tap(); wait(1.2); continue }
                shot("\(prefix)-last"); dumpTree("\(prefix)-last")
                if !handCards().isEmpty {
                    var played = false
                    let before = handCards().count
                    for c in handCards() {
                        c.tap(); wait(0.3)
                        if handCards().count < before { played = true; break }
                        if let b = plays().first { b.tap(); played = true; break }
                        c.tap()
                    }
                    if !played, app.buttons["Nosta pino"].exists { app.buttons["Nosta pino"].tap() }
                    wait(1.2); continue
                }
                // Avoimet pöytäkortit (kaikki paikat): napautetaan kortti kerrallaan, laiton valinta puretaan uudella napautuksella.
                // Vain oma paikka 1 (ihminen = paikka 1); muiden paikkojen avoimet pöytäkortit eivät ole pelattavia.
                let rows = app.otherElements.matching(NSPredicate(format: "label BEGINSWITH 'Pöytä · paikka 1,'"))
                var tableCards: [XCUIElement] = []
                for r in 0..<rows.count {
                    let cs = rows.element(boundBy: r).descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS '-' AND NOT label BEGINSWITH 'Pöytä'"))
                    for i in 0..<cs.count { tableCards.append(cs.element(boundBy: i)) }
                }
                if !tableCards.isEmpty {
                    var played = false
                    for c in tableCards {
                        guard c.exists else { continue }
                        c.tap(); wait(0.3)
                        if let b = plays().first { b.tap(); played = true; break }
                        c.tap()
                    }
                    if !played, app.buttons["Nosta pino"].exists { app.buttons["Nosta pino"].tap() }
                    wait(1.2); continue
                }
                // Vain piilokortit jäljellä.
                shot("\(prefix)-hidden-00-before"); dumpTree("\(prefix)-hidden-before")
                let hidden = app.otherElements.matching(NSPredicate(format: "label BEGINSWITH 'Piilo · paikka 1,'")).element(boundBy: 0)
                guard hidden.exists else { continue }
                hidden.tap(); wait(0.2)
                let hiddenMoves = moveButtons(maxY: 0.95).filter {
                    $0.label.hasPrefix("Käännä piilokortti") || $0.label.hasPrefix("Flip hidden card")
                }
                guard let play = hiddenMoves.first else { continue }
                play.tap()
                let t0 = Date()
                for i in 1...14 { shot("\(prefix)-hidden-\(String(format: "%02d", i))"); print(String(format: "KP_OUT hidden %d t=%.2f", i, Date().timeIntervalSince(t0))) }
                done = true
            }
        }
        XCTAssertTrue(done, "Piilokortti napautettu")
    }

    /// Animaatiojonon kuvasarja DEV-skenaariosta (docs/animaatiojono.md, kaatoanimaatiot.md): odottaa oman vuoron, lyö
    /// KP_PLAY_COUNT (oletus 1) korttia arvoa KP_PLAY_RANK (tai ensimmäisen laillisen), ja kuvaa tiheästi KP_WATCH_SECONDS
    /// (oletus 12) sekuntia taustasäikeestä (KP_PLAY_EDGE=1: napautetaan kortin vasenta reunaa myös yhdellä kortilla, kun käden kortit ovat päällekkäin): kp-<KP_SHOT_PREFIX>-<n>-<ms>.png. KP_PLAY_RANK=none: ei lyöntiä (pelkkä katselu); KP_PLAY_RANK=hidden: käännetään oma piilokortti.
    /// Palvelin: `KP_DEV_SCENARIOS=1 KP_DEV_CHECKS=1`; testi: `TEST_RUNNER_KP_DEV_SCENARIO=paskahousu-burn10`.
    func testQueueScenario() {
        let env = ProcessInfo.processInfo.environment
        let prefix = env["KP_SHOT_PREFIX"] ?? "queue"
        let dir = env["KP_SHOTS"] ?? "/tmp"
        let secs = Double(env["KP_WATCH_SECONDS"] ?? "") ?? 12
        let rank = env["KP_PLAY_RANK"] ?? ""
        let count = Int(env["KP_PLAY_COUNT"] ?? "") ?? 1
        launch(env["KP_DEMO"] ?? "paskahousu::2", lang: env["KP_LANG"] ?? "fi")
        if rank != "none" {
            XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label IN {'Sinun vuorosi','Your turn'}")).firstMatch.waitForExistence(timeout: 30), "Oma vuoro")
            wait(2); shot("\(prefix)-start"); dumpTree("\(prefix)-start")
        }
        let g = DispatchGroup(); g.enter()
        nonisolated(unsafe) let grp = g
        let t0 = Date()
        Thread.detachNewThread {
            var n = 0
            while Date().timeIntervalSince(t0) < secs + 3 {
                let data = XCUIScreen.main.screenshot().pngRepresentation
                let ms = Int(Date().timeIntervalSince(t0) * 1000)
                try? data.write(to: URL(fileURLWithPath: String(format: "%@/kp-%@-%04d-%06d.png", dir, prefix, n, ms)))
                n += 1
            }
            grp.leave()
        }
        if rank != "none" {
            let cards = rank.isEmpty || rank == "hidden" ? handCards() : handCards(rank: rank)
            if rank.hasPrefix("button:") {
                // KP_PLAY_RANK=button:<otsikko>: napautetaan nimettyä nappia (esim. "Kokeile pakasta").
                let b = app.buttons[String(rank.dropFirst(7))]; if b.waitForExistence(timeout: 5) { b.tap() }
            } else if rank == "hidden" {
                // KP_PLAY_RANK=hidden: käännetään oma piilokortti (paikka 1) ja kuvataan seuraukset.
                let hidden = app.otherElements.matching(NSPredicate(format: "label BEGINSWITH 'Piilo · paikka 1,'")).element(boundBy: 0)
                if hidden.waitForExistence(timeout: 5) {
                    hidden.tap(); wait(0.2)
                    if let b = moveButtons(maxY: 0.95).first(where: { $0.label.hasPrefix("Käännä piilokortti") || $0.label.hasPrefix("Flip hidden card") }) { b.tap() }
                }
            } else if (count > 1 || env["KP_PLAY_EDGE"] == "1"), !rank.isEmpty {
                // Tiheässä kädessä korttien keskipisteet osuvat naapuriin: napautetaan kunkin kortin vasenta (näkyvää) reunaa.
                var edges: [XCUICoordinate] = []
                let suffixes = rankLabelSuffixes(rank)
                if let root = try? app.snapshot() {
                    func walk(_ sn: XCUIElementSnapshot) {
                        let f = sn.frame
                        if sn.elementType == .other, suffixes.contains(where: { sn.label.hasSuffix($0) }), f.minY > app.frame.height * 0.7, f.width > 20, f.width < 160 {
                            edges.append(app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: f.minX + f.width * 0.15, dy: f.midY)))
                        }
                        sn.children.forEach(walk)
                    }
                    walk(root)
                }
                for c in edges.prefix(count) { c.tap(); wait(0.3) }
            } else {
                for c in cards.prefix(count) { c.tap(); wait(0.3) }
            }
            if rank != "hidden", !rank.hasPrefix("button:") {
                // Ei koskaan varavaihtoehtoa "Nosta pino": puuttuva lyöntinappi on virhe.
                let btns = moveButtons(maxY: 0.95)
                if let b = btns.first(where: { $0.label.hasPrefix("Lyö") || $0.label.hasPrefix("Play") }) {
                    b.tap()
                    print(String(format: "KP_OUT play tapped t=%.2f", Date().timeIntervalSince(t0)))
                } else {
                    let labels = btns.map(\.label)
                    print("KP_OUT ERROR lyöntinappia ei löytynyt; näkyvät napit: \(labels)")
                    XCTFail("Lyöntinappia ei löytynyt (rank \(rank), count \(count)); napit: \(labels)")
                    g.wait(); return
                }
            } else {
                print(String(format: "KP_OUT play tapped t=%.2f", Date().timeIntervalSince(t0)))
            }
            // KP_FOLLOW=Kaada: napauttaa neljän valinnan nappia, kun se ilmestyy.
            if let follow = env["KP_FOLLOW"], !follow.isEmpty {
                if app.buttons[follow].waitForExistence(timeout: 8) { wait(0.3); app.buttons[follow].tap(); print(String(format: "KP_OUT follow tapped t=%.2f", Date().timeIntervalSince(t0))) } else { print("KP_OUT ERROR seurantanappia \(follow) ei löytynyt"); XCTFail("Nappia \(follow) ei löytynyt") }
            }
        }
        g.wait()
        dumpTree("\(prefix)-end")
    }

    /// Avaa Valinnat-laatikon, asettaa kytkimen (otsikko) tilaan on/off ja sulkee laatikon.
    func setOption(_ title: String, on: Bool) {
        app.buttons.matching(NSPredicate(format: "label IN {'Valinnat','Options'}")).firstMatch.tap(); wait(1)
        let sw = app.switches[title]
        if !sw.exists { app.swipeUp(); wait(0.6) }
        XCTAssertTrue(sw.exists, "Kytkin \(title)")
        if (sw.value as? String == "1") != on { sw.coordinate(withNormalizedOffset: CGVector(dx: 0.93, dy: 0.5)).tap(); wait(0.5) }
        XCTAssertEqual(sw.value as? String, on ? "1" : "0", "Kytkin \(title) tila")
        shot("\(ProcessInfo.processInfo.environment["KP_SHOT_PREFIX"] ?? "1145")-opt-\(on ? "on" : "off")")
        let close = app.buttons.matching(NSPredicate(format: "label IN {'Sulje','Close','Valmis','Done'}")).firstMatch
        if close.exists { close.tap() } else { app.coordinate(withNormalizedOffset: CGVector(dx: 0.08, dy: 0.5)).tap() }
        wait(1)
    }

    /// Pelaamattomien korttien tummennus + Options-kytkin: lyö 3♦, odota oma vuoro (pino ei tyhjä) -> osa korteista tummennettu.
    func testDimToggle() {
        let env = ProcessInfo.processInfo.environment
        let prefix = env["KP_SHOT_PREFIX"] ?? "1145"
        launch(env["KP_DEMO"] ?? "paskahousu::2")
        XCTAssertTrue(app.staticTexts["Sinun vuorosi"].waitForExistence(timeout: 20)); wait(1)
        if let c = handCards(rank: "3").first { c.tap(); wait(0.3); moveButtons().first?.tap() }
        wait(4)
        XCTAssertTrue(app.staticTexts["Sinun vuorosi"].waitForExistence(timeout: 15)); wait(1.5)
        shot("\(prefix)-dim-1-on")
        setOption("Tummenna pelaamattomat kortit", on: false)
        shot("\(prefix)-dim-2-off")
        setOption("Tummenna pelaamattomat kortit", on: true)
        shot("\(prefix)-dim-3-on-again")
    }

    // MARK: Risti-seiska ja lyöntipakan viuhka (22.10.)

    /// Käsikorttien kehykset (näkymäkoordinaatit), vasemmalta oikealle.
    func handFrames() -> [CGRect] {
        guard let root = try? app.snapshot() else { return [] }
        var frames: [CGRect] = []
        func walk(_ s: XCUIElementSnapshot) {
            let f = s.frame
            if s.elementType == .other, (s.label.contains("-") || s.label.contains(" of ")), f.minY > app.frame.height * 0.7, f.width > 20, f.width < 160 { frames.append(f) }
            s.children.forEach(walk)
        }
        walk(root)
        return frames.sorted { $0.minX < $1.minX }
    }

    /// Kuvat taustasäikeestä annetuin viivein (veto/painallus on pääsäikeessä).
    func shotsInBackground(_ prefix: String, at times: [Double]) -> DispatchGroup {
        let g = DispatchGroup(); g.enter()
        let dir = ProcessInfo.processInfo.environment["KP_SHOTS"] ?? "/tmp"
        nonisolated(unsafe) let grp = g
        Thread.detachNewThread {
            var last = 0.0
            for (i, t) in times.enumerated() {
                Thread.sleep(forTimeInterval: max(0, t - last)); last = t
                let data = XCUIScreen.main.screenshot().pngRepresentation
                try? data.write(to: URL(fileURLWithPath: "\(dir)/kp-\(prefix)-\(i).png"))
            }
            grp.leave()
        }
        return g
    }

    /// Ristikontra: pitkä painallus pelipakan/tikin päällä levittää kortit viuhkaksi, vapautus sulkee.
    func testPileFan() {
        launch(ProcessInfo.processInfo.environment["KP_DEMO"] ?? "ristikontra")
        let end = Date().addingTimeInterval(120)
        while Date() < end {
            if app.staticTexts["Sinun vuorosi"].exists {
                for c in handCards() { c.tap(); wait(0.2); if let b = moveButtons().first { b.tap(); break }; c.tap() }
            }
            wait(0.8)
            let piles = app.otherElements.matching(NSPredicate(format: "label CONTAINS 'korttia' OR label CONTAINS 'cards'")).allElementsBoundByIndex
                .filter { $0.frame.midY > app.frame.height * 0.25 && $0.frame.midY < app.frame.height * 0.7 && $0.frame.width > 20 }
            if let pile = piles.first(where: { ($0.label.split(separator: ",").last.map { Int($0.filter(\.isNumber)) ?? 0 } ?? 0) >= 3 }) {
                shot("fan-0-before")
                let g = shotsInBackground("fan-during", at: [0.9, 1.4, 2.0])
                pile.press(forDuration: 2.4)
                g.wait(); wait(0.8); shot("fan-2-after")
                return
            }
        }
        XCTFail("ei pinoa")
    }

    /// Risti-seiska: maaryhmän veto käden alalaidasta.
    func testGroupDrag() {
        launch(ProcessInfo.processInfo.environment["KP_DEMO"] ?? "ristiseiska::3")
        wait(8)
        let fr = handFrames()
        XCTAssertGreaterThan(fr.count, 5)
        shot("drag-0-before")
        guard let first = fr.first, let last = fr.last else { return }
        let origin = app.coordinate(withNormalizedOffset: .zero)
        let start = origin.withOffset(CGVector(dx: first.midX, dy: first.maxY - 8))
        let target = origin.withOffset(CGVector(dx: last.midX - 20, dy: first.maxY - 8))
        let g = shotsInBackground("drag-during", at: [1.0, 1.6, 2.2])
        start.press(forDuration: 0.3, thenDragTo: target, withVelocity: .slow, thenHoldForDuration: 1.2)
        g.wait(); wait(0.8); shot("drag-2-after")
        // Pelkkä napautus kortin yläosaan valitsee kortin (ei veto).
        if let f = handFrames().first { origin.withOffset(CGVector(dx: f.midX, dy: f.minY + 12)).tap(); wait(0.5); shot("drag-3-tap") }
    }

    /// Tikkianimaation kuvasarja (SPEC §10 Tikkipinot): käynnistää DEV-skenaarion (KP_DEV_SCENARIO), valitsee kortin KP_CARD
    /// (käsikortin saavutettavuusnimi, esim. "pata-3"), pelaa sen ja pitää sovelluksen auki KP_HOLD s (ulkopuolinen `simctl io recordVideo` tallentaa).
    /// Kirjoittaa kp-trick-go.txt-merkin (aikaleima) ennen pelaamista.
    func testTrickScenario() {
        let env = ProcessInfo.processInfo.environment
        launch(env["KP_DEMO"] ?? "ristikontra::4")
        guard app.staticTexts["Sinun vuorosi"].waitForExistence(timeout: 30) else { print("KP_OUT ERROR ei vuoroa"); XCTFail("ei vuoroa"); return }
        wait(2.5)
        shot("before")
        let label = env["KP_CARD"] ?? ""
        func frame() -> CGRect? {
            guard let root = try? app.snapshot() else { return nil }
            var found: CGRect?
            func walk(_ s: XCUIElementSnapshot) {
                if found == nil, s.label == label, s.frame.minY > app.frame.height * 0.7 { found = s.frame }
                s.children.forEach(walk)
            }
            walk(root)
            return found
        }
        guard let f = frame() else { print("KP_OUT ERROR kortti \(label) ei löydy"); XCTFail("kortti puuttuu"); return }
        let origin = app.coordinate(withNormalizedOffset: .zero)
        origin.withOffset(CGVector(dx: f.minX + 12, dy: f.minY + 30)).tap(); wait(0.5)
        shot("selected")
        let t = Date().timeIntervalSince1970
        try? "\(t)".write(toFile: "\(env["KP_SHOTS"] ?? "/tmp")/go.txt", atomically: true, encoding: .utf8)
        wait(Double(env["KP_PRE"] ?? "") ?? 0) // ulkopuolinen tallennin ehtii käynnistyä go.txt:n jälkeen
        if let b = moveButtons().first { print("KP_OUT tap \(b.label)"); b.tap() } else { origin.withOffset(CGVector(dx: f.minX + 12, dy: f.minY + 30)).tap() }
        wait(Double(env["KP_HOLD"] ?? "") ?? 9)
        shot("after")
    }
}
