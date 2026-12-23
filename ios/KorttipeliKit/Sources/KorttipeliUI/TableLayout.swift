import Foundation
import CoreGraphics
import KorttipeliCore

/// Pöytänäkymän puhdas geometria- ja näyttölogiikka (testattavissa ilman SwiftUI:ta).
enum TableLayout {
    /// Paikkaindeksit näyttöjärjestyksessä: slotti 0 = oma paikka (alhaalla), seuraavat myötäpäivään.
    /// Katsojalla (mySeat == nil) järjestys on 0…n-1.
    static func displayOrder(count: Int, mySeat: Int?) -> [Int] {
        guard count > 0 else { return [] }
        let start = (mySeat.map { (0..<count).contains($0) ? $0 : 0 }) ?? 0
        return (0..<count).map { (start + $0) % count }
    }

    /// Slotti (0 = alhaalla), johon paikka sijoittuu.
    static func slot(of seat: Int, count: Int, mySeat: Int?) -> Int {
        displayOrder(count: count, mySeat: mySeat).firstIndex(of: seat) ?? 0
    }

    /// Kulma radiaaneina: 0 = alhaalla, kasvaa myötäpäivään (alhaalta vasemmalle, ylös, oikealle).
    static func angle(slot: Int, count: Int) -> Double {
        guard count > 0 else { return 0 }
        return 2 * Double.pi * Double(slot) / Double(count)
    }

    /// Paikan keskipiste soikiolla. `seatSize` varataan reunalle, jotta paikka mahtuu alueeseen.
    static func position(slot: Int, count: Int, in size: CGSize, seatSize: CGSize) -> CGPoint {
        let rx = max(0, (size.width - seatSize.width) / 2)
        let ry = max(0, (size.height - seatSize.height) / 2)
        let a = angle(slot: slot, count: count)
        return CGPoint(x: size.width / 2 - rx * CGFloat(sin(a)), y: size.height / 2 + ry * CGFloat(cos(a)))
    }

    /// Käsiviuhkan kulmat asteina (symmetrinen, keskimmäinen 0).
    static func fanAngles(count: Int, step: Double = 3, maxTotal: Double = 30) -> [Double] {
        guard count > 1 else { return count == 1 ? [0] : [] }
        let s = min(step, maxTotal / Double(count - 1))
        let mid = Double(count - 1) / 2
        return (0..<count).map { (Double($0) - mid) * s }
    }

    /// Käden korttien väli (limitys). `scrolls` = kortit eivät mahdu edes minimivälillä.
    static func handStep(count: Int, cardWidth: CGFloat, available: CGFloat,
                         preferred: CGFloat? = nil, minimum: CGFloat = 18) -> (step: CGFloat, scrolls: Bool) {
        let pref = preferred ?? cardWidth * 0.62
        guard count > 1 else { return (pref, false) }
        let fit = (available - cardWidth) / CGFloat(count - 1)
        if fit >= pref { return (pref, false) }
        if fit >= minimum { return (fit, false) }
        return (minimum, true)
    }

    /// Pinon näkyvien korttien väli annetulle leveydelle.
    static func pileStep(count: Int, cardWidth: CGFloat, available: CGFloat) -> CGFloat {
        guard count > 1 else { return 0 }
        let pref = cardWidth * 0.5
        let fit = (available - cardWidth) / CGFloat(count - 1)
        return max(4, min(pref, fit))
    }

    /// Kasino/laisto: pöydän irtokorttien koon kerroin (peilaa webin spreadScale). Kortit eivät mene päällekkäin,
    /// vaan rivittyvät; kun niitä on paljon, ne pienenevät.
    static func spreadScale(count: Int) -> CGFloat {
        if count <= 8 { return 1 }
        if count <= 12 { return 0.82 }
        if count <= 18 { return 0.66 }
        return 0.54
    }

    /// Rivittyvä korttiruudukko ilman päällekkäisyyttä: sarakemäärä, joka mahtuu annettuun leveyteen.
    static func spreadGrid(count: Int, cardWidth: CGFloat, available: CGFloat, gap: CGFloat = 5) -> (columns: Int, rows: Int) {
        guard count > 0 else { return (0, 0) }
        let cols = max(1, min(count, Int(((available + gap) / (cardWidth + gap)).rounded(.down))))
        return (cols, (count + cols - 1) / cols)
    }

    /// Kääntöpakka pelaajan paikan viereen, huovan sisäpuolelle. Sivupaikoilla pino tulee keskustan puolelle.
    static func capturedPilePosition(seat: CGPoint, seatSize: CGSize, pileSize: CGSize, tableWidth: CGFloat) -> CGPoint {
        let centre = tableWidth / 2
        let direction: CGFloat
        if seat.x < centre - 1 { direction = 1 }
        else if seat.x > centre + 1 { direction = -1 }
        else { direction = seat.y > seatSize.height ? -1 : 1 }
        let raw = seat.x + direction * (seatSize.width / 2 + pileSize.width / 2 + 4)
        return CGPoint(x: min(tableWidth - pileSize.width / 2, max(pileSize.width / 2, raw)), y: seat.y)
    }

    /// Keskialue: ylä- ja alapaikan väliin jäävä korkeus; leveys kapenee kun sivupaikkoja on enemmän.
    static func centerSize(table: CGSize, seatBox: CGSize, seatCount: Int) -> CGSize {
        let widthFactor: CGFloat = seatCount >= 7 ? 0.4 : (seatCount >= 5 ? 0.5 : 0.62)
        let between = table.height - 2 * seatBox.height - 8
        // Sivupaikat (3+ pelaajaa) ovat soikion reunoilla: keskialue ei saa ulottua niiden alle.
        let sideSafe = seatCount >= 3 ? table.width - 2 * seatBox.width - 8 : table.width
        let width = min(table.width * widthFactor, max(table.width * 0.3, sideSafe))
        let preferred = CGSize(width: width, height: max(table.height * 0.4, min(table.height * 0.58, between)))
        let seatRects = (0..<max(0, seatCount)).map { slot -> CGRect in
            let p = position(slot: slot, count: seatCount, in: table, seatSize: seatBox)
            return CGRect(x: p.x - seatBox.width / 2, y: p.y - seatBox.height / 2, width: seatBox.width, height: seatBox.height)
        }
        return avoidingSeats(preferred, table: table, seats: seatRects)
    }

    /// Kutistaa keskipisteestä keskitetyn keskialueen niin, ettei se leikkaa yhtäkään paikan kehystä (SPEC §10: pinot eivät
    /// peitä pelaajaa, avataria eikä kättä). Jokaiselle leikkaavalle paikalle valitaan se kutistus (kavennus tai matalammaksi),
    /// jossa alue pysyy suurempana; jo vapaa alue palautetaan sellaisenaan.
    static func avoidingSeats(_ size: CGSize, table: CGSize, seats: [CGRect], margin: CGFloat = 4) -> CGSize {
        let cx = table.width / 2, cy = table.height / 2
        var hw = size.width / 2, hh = size.height / 2
        func rect() -> CGRect { CGRect(x: cx - hw, y: cy - hh, width: 2 * hw, height: 2 * hh) }
        for _ in 0..<3 {
            var changed = false
            for r in seats where rect().insetBy(dx: -margin, dy: -margin).intersects(r) {
                // Etäisyys keskipisteestä paikan lähimpään reunaan; jos paikka ylittää keskilinjan, sitä akselia ei voi käyttää.
                let dx: CGFloat = (r.minX <= cx && cx <= r.maxX) ? 0 : min(abs(r.minX - cx), abs(r.maxX - cx)) - margin
                let dy: CGFloat = (r.minY <= cy && cy <= r.maxY) ? 0 : min(abs(r.minY - cy), abs(r.maxY - cy)) - margin
                let byWidth = dx > 0 ? dx * hh : -1
                let byHeight = dy > 0 ? hw * dy : -1
                if byWidth < 0 && byHeight < 0 { continue }
                if byWidth >= byHeight { hw = min(hw, dx) } else { hh = min(hh, dy) }
                changed = true
            }
            if !changed { break }
        }
        return CGSize(width: 2 * hw, height: 2 * hh)
    }

    /// Ristikontran hylätyn kortin paikka: paikan vieressä kohti pöydän keskilinjaa (keskilinjalla oikealle), kortti + "Ei sallittu"
    /// -teksti eivät peitä avataria. Kortin keskipiste.
    static func redKingAttemptPosition(seat: CGPoint, seatWidth: CGFloat, tableWidth: CGFloat) -> CGPoint {
        let dx = seatWidth / 2 + 26
        let toRight = seat.x <= tableWidth / 2 + 1
        return CGPoint(x: seat.x + (toRight ? dx : -dx), y: seat.y)
    }

    /// Reaktiokuplan paikka: oletuksena avatarin yläpuolella (ei peitä kasvoja). Jos paikan yläpuolella ei ole
    /// tilaa (`seatCenter.y - seatHeight/2 < needed`), kupla piirretään avatarin viereen huovan keskustaa kohti
    /// (alle se peittäisi nimen; sivulle mahtuu, koska sivuilla on huopaa). Paikat ruudun keskilinjalla: oikealle.
    static func propPlacement(seatCenter: CGPoint, seatHeight: CGFloat, needed: CGFloat, tableWidth: CGFloat) -> PropPlacement {
        if seatCenter.y - seatHeight / 2 >= needed { return .above }
        return seatCenter.x > tableWidth / 2 + 1 ? .left : .right
    }

    /// Ottokombinaatioiden valitsimen keskipisteen y: valitsin istuu oman paikan (alin slotti) yläreunan päällä, jottei se peitä
    /// omaa nimeä tai avataria. Ei mene huovan yläreunan yli.
    static func captureChooserCenterY(tableHeight: CGFloat, seatHeight: CGFloat, chooserHeight: CGFloat) -> CGFloat {
        max(chooserHeight / 2, tableHeight - seatHeight - chooserHeight / 2 - 2)
    }

    /// Pöydän keskialueen korttien leveys: skaalautuu keskialueen koon mukaan (iPhone ≈ 65, iPad/Mac ≤ 104).
    /// Jos pinoja on paljon, `ScaledToFit` pienentää sisällön tarvittaessa.
    static func cardWidth(forTable center: CGSize) -> CGFloat {
        guard center.width > 1, center.height > 1 else { return 60 }
        return min(104, max(44, min(center.width / 3.4, center.height / 2.6)))
    }

    /// Oman käden korttien leveys käytettävissä olevan leveyden mukaan (iPhone ≈ 75, iPad/Mac ≤ 120).
    static func handCardWidth(available: CGFloat) -> CGFloat {
        min(120, max(64, available / 5.2))
    }

    /// Viuhkan reunimmaisen kortin yläkulman sivuttaisylitys (kortti kiertyy alareunan ympäri): vieritettävän käden
    /// sisältöön lisätään tämä reunus, jottei ScrollView leikkaa ensimmäistä ja viimeistä korttia.
    static func handSideOverhang(cardWidth: CGFloat, count: Int) -> CGFloat {
        let maxAngle = fanAngles(count: count, step: 2.5, maxTotal: 22).map { abs($0) }.max() ?? 0
        let rad = maxAngle * .pi / 180
        return ceil(cardWidth * 1.4 * CGFloat(sin(rad)) + cardWidth * (1 - CGFloat(cos(rad))) + 2)
    }

    /// Käsialueen korkeus: kortti + nosto (valittu) + viuhkan kallistus.
    static func handHeight(cardWidth: CGFloat) -> CGFloat { cardWidth * 1.4 + 30 }

    static func seatScale(forTable size: CGSize, count: Int) -> CGFloat {
        let base = min(size.width, size.height) / 430
        let crowd: CGFloat = count > 6 ? 0.85 : 1
        return min(1.1, max(0.62, base * crowd))
    }

    /// Hyvitetty (toistuvat kortit saavat eri tunnisteen): "7H#0", "7H#1" …
    static func uniqueIDs(_ cards: [Card]) -> [String] {
        var seen: [Card: Int] = [:]
        return cards.map { c in
            let n = seen[c, default: 0]
            seen[c] = n + 1
            return "\(c.code)#\(n)"
        }
    }
}

struct CapturedPileScatter: Equatable, Sendable {
    var x: CGFloat
    var y: CGFloat
    var degrees: Double
}

enum CapturedPileLayout {
    static func layers(count: Int) -> Int { min(12, max(0, count)) }

    /// Vakaa FNV-1a-hajautus: sama pino ja kerros saavat aina saman pienen siirtymän ja kierron.
    static func scatter(seed: String, index: Int) -> CapturedPileScatter {
        var hash: UInt32 = 2_166_136_261
        for byte in "\(seed):\(index)".utf8 {
            hash ^= UInt32(byte)
            hash = hash &* 16_777_619
        }
        func unit(_ shift: UInt32, _ max: Int) -> Int {
            Int((hash >> shift) % UInt32(max * 2 + 1)) - max
        }
        return CapturedPileScatter(x: CGFloat(unit(0, 5)), y: CGFloat(unit(8, 5)), degrees: Double(unit(16, 8)))
    }
}

extension TableLayout {
    /// Rivipinot (id alkaa "row", ristiseiska) erikseen; kaikki muut (myös table-N, hidden-N, build-N) tavallisina pinoina.
    static func splitPiles(_ piles: [PileView]) -> (rows: [PileView], regular: [PileView]) {
        (piles.filter { $0.id.hasPrefix("row") }, piles.filter { !$0.id.hasPrefix("row") })
    }

    /// Keskialueen pinot. Paskahousun poistopinoa (kaadetut kortit) ei näytetä pöydällä lainkaan (käyttäjän päätös 22.10.):
    /// kaadetut kortit liukuvat keskialueen reunan yli pois (`FlightAnchors.offTable`, `BurnStackView`).
    static func centerPiles(_ piles: [PileView], game: String) -> [PileView] {
        // Tractor: tikki piirretään pelaajittain (`TractorCenterView`) ja pohja omana pinonaan pöydän kulmassa.
        if game == "tractor" { return piles.filter { $0.id != "trick" && $0.id != "kitty" } }
        return game == "paskahousu" ? piles.filter { $0.id != "removed" } : piles
    }

    /// Paskahousun poistopakan tarkkaa kokoa ei paljasteta käyttöliittymässä.
    static func showsPileCount(game: String, pileID: String) -> Bool {
        !(game == "paskahousu" && pileID == "removed")
    }
}

/// Reaktiokuplan sijainti avatariin nähden.
enum PropPlacement: Equatable { case above, left, right }

/// Yhden paikan näyttötiedot (johdettu pöydästä + pelinäkymästä).
struct SeatDisplay: Identifiable, Equatable {
    var index: Int
    var name: String
    var avatarId: String?
    var isBot = false
    var connected = true
    var autopilot = false
    var isFree = false
    var handCount = 0
    var scoreText: String?
    var infoLines: [String] = []
    var isActive = false
    var isMe = false
    var id: Int { index }

    static func scoreText(_ v: Double) -> String {
        v == v.rounded() && abs(v) < 1e9 ? String(Int(v)) : String(v)
    }

    static func infoLine(key: String, value: JSONValue, valueText: String? = nil) -> String? {
        switch value {
        case .bool(let b): return b ? key : nil
        case .null: return nil
        case .string(let s): return "\(key): \(valueText ?? s)"
        default: return "\(key): \(value.compactDescription)"
        }
    }

    static func make(table: TableSummary?, base: BaseView?, activeSeats: [Int], mySeat: Int?,
                     playing: Bool = true, loc: EventLoc = .current) -> [SeatDisplay] {
        let count = base?.numPlayers ?? table?.seats.count ?? 0
        // Useampi botti samassa pöydässä numeroidaan paikkajärjestyksessä ("Botti 1", "Botti 2"), jotta nimet erottuvat.
        let botSeats = (table?.seats ?? []).filter { $0.isBot && $0.user == nil }.map(\.index).sorted()
        return (0..<count).map { i in
            let seat = table?.seats.first { $0.index == i }
            let pv = base.flatMap { i < $0.players.count ? $0.players[i] : nil }
            var d = SeatDisplay(index: i, name: "", avatarId: seat?.user?.avatarId ?? (seat?.isBot == true ? seat?.botAvatarId : nil))
            if let user = seat?.user { d.name = user.displayName }
            else if seat?.isBot == true {
                if botSeats.count > 1, let n = botSeats.firstIndex(of: i) { d.name = String(localized: "Botti \(n + 1)", bundle: .module) }
                else { d.name = String(localized: "Botti", bundle: .module) }
            }
            else if seat != nil { d.name = String(localized: "Vapaa", bundle: .module); d.isFree = true }
            else { d.name = String(localized: "Paikka \(i + 1)", bundle: .module) }
            d.isBot = seat?.isBot ?? false
            d.connected = seat.map { $0.isBot || $0.user == nil || $0.connected } ?? true
            d.autopilot = seat?.autopilot ?? false
            d.handCount = pv?.handCount ?? 0
            d.scoreText = pv?.score.map(scoreText)
            if let info = pv?.info {
                d.infoLines = info.keys.sorted().compactMap { k in
                    guard let value = info[k] else { return nil }
                    let name = EngineText.text(pv?.infoMsg?[k], fallback: k, loc: loc)
                    let shown = pv?.infoValueMsg?[k].map { EngineText.text($0, fallback: value.stringValue ?? "", loc: loc) }
                    return infoLine(key: name, value: value, valueText: shown)
                }
            }
            d.isActive = playing && activeSeats.contains(i)
            d.isMe = mySeat == i
            return d
        }
    }
}

/// Vuoroajastin: deadline (ISO-aikaleima) → jäljellä oleva aika ja renkaan osuus.
enum TurnTimer {
    nonisolated(unsafe) private static let withFraction: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]; return f
    }()
    nonisolated(unsafe) private static let plain = ISO8601DateFormatter()

    static func parse(_ s: String?) -> Date? {
        guard let s else { return nil }
        return withFraction.date(from: s) ?? plain.date(from: s)
    }

    static func remaining(deadline: String?, now: Date) -> TimeInterval? {
        guard let d = parse(deadline) else { return nil }
        return max(0, d.timeIntervalSince(now))
    }

    /// 1 = täysi aika jäljellä, 0 = loppu. `total` ≤ 0 → käytetään jäljellä olevaa aikaa (rengas täynnä).
    static func progress(remaining: TimeInterval, total: TimeInterval) -> Double {
        guard total > 0 else { return 1 }
        return min(1, max(0, remaining / total))
    }

    static func text(_ remaining: TimeInterval) -> String {
        let s = Int(remaining.rounded(.up))
        return s >= 60 ? "\(s / 60):" + String(format: "%02d", s % 60) : "\(s) s"
    }
}

/// Tapahtumalokin rivit (game.event).
enum EventLog {
    /// Yleinen (peliä tuntemattomalle tapahtumalle) verbi; tuntematon tyyppi palautetaan sellaisenaan.
    private static func verb(_ type: String, _ loc: EventLoc) -> String {
        switch type {
        case "play": return loc.string("pelasi")
        case "draw", "drawn": return loc.string("nosti")
        case "pass": return loc.string("ohitti")
        case "pickUp": return loc.string("otti pinon")
        case "burn": return loc.string("poltti pinon")
        case "deadPile": return loc.string("kuolleen pino")
        case "trail": return loc.string("jätti pöytään")
        case "capture": return loc.string("otti")
        case "seven": return loc.string("pelasi seiskan")
        case "tryDeck": return loc.string("kokeili pakkaa")
        case "trickWon": return loc.string("voitti tikin")
        case "trick": return loc.string("tikki")
        case "out": return loc.string("pääsi pois")
        case "win": return loc.string("voitti")
        case "rest": return loc.string("lepäsi")
        case "exchange": return loc.string("vaihtoi")
        case "declare": return loc.string("ilmoitti")
        case "ask": return loc.string("kysyi")
        case "answer": return loc.string("vastasi")
        case "playFromDeck": return loc.string("pelasi pakasta")
        case "lappu": return loc.string("otti lapun")
        case "deal", "dealHand": return loc.string("jako")
        case "newDeal": return loc.string("uusi jako")
        case "newRound": return loc.string("uusi kierros")
        case "gameEnd", "gameOver": return loc.string("peli päättyi")
        case "reveal": return loc.string("paljasti")
        case "mokki": return loc.string("mökki")
        default: return type
        }
    }

    static func cardsText(_ v: JSONValue?, loc: EventLoc = .current) -> String? {
        func text(_ c: Card) -> String { c.isJoker ? loc.cardName(c) : c.symbolLabel }
        guard let v else { return nil }
        switch v {
        case .string(let s): return Card(s).map(text)
        case .array(let a):
            let t = a.compactMap { $0.stringValue.flatMap(Card.init).map(text) }
            return t.isEmpty ? nil : t.joined(separator: " ")
        default: return nil
        }
    }

    static func line(_ event: JSONValue, loc: EventLoc = .current, name: (Int) -> String) -> String? {
        guard let type = event["type"]?.stringValue else { return nil }
        var parts: [String] = []
        if let p = event["player"]?.intValue { parts.append(name(p)) }
        parts.append(verb(type, loc))
        if let c = cardsText(event["cards"], loc: loc) ?? cardsText(event["card"], loc: loc) { parts.append(c) }
        if let take = cardsText(event["take"], loc: loc) { parts.append("(" + take + ")") }
        if event["cards"] == nil, event["card"] == nil, let n = event["count"]?.intValue { parts.append("×\(n)") }
        return parts.joined(separator: " ")
    }

    static func lines(_ events: [JSONValue], limit: Int = 5, loc: EventLoc = .current, name: (Int) -> String) -> [String] {
        Array(events.compactMap { line($0, loc: loc, name: name) }.suffix(limit))
    }
}
