import CoreGraphics
import Foundation
import KorttipeliCore

/// Yksi lyönti tikissä: kuka löi ja mitkä kortit (sama koodi voi esiintyä kahdesti).
struct TractorPlay: Equatable, Sendable {
    var player: Int
    var cards: [Card]
}

/// Päättyneen jaon tulos (`handResult`-tapahtuma tai näkymän `lastHand`).
struct TractorHandResult: Equatable, Sendable {
    var attackerPoints: Int
    var kittyPoints: Int
    var multiplier: Int
    var winnerTeam: Int
    var levelsGained: Int
    var levels: [Int]

    init?(json: JSONValue?) {
        guard let json, let points = json["attackerPoints"]?.intValue, let winner = json["winnerTeam"]?.intValue else { return nil }
        attackerPoints = points
        winnerTeam = winner
        kittyPoints = json["kittyPoints"]?.intValue ?? 0
        multiplier = json["multiplier"]?.intValue ?? 0
        levelsGained = json["levelsGained"]?.intValue ?? 0
        levels = (json["levels"]?.arrayValue ?? []).compactMap(\.intValue)
    }
}

/// Tractorin omat näkymäkentät palvelimen raakanäkymästä.
struct TractorState: Equatable, Sendable {
    enum Stage: String, Sendable { case declare, bury, play, handOver }

    var stage: Stage?
    var hand: Int
    var level: Int
    var trump: String?
    var levels: [Int]
    var declarerTeam: Int?
    var starter: Int?
    var attackerPoints: Int
    var declarer: Int?
    var trickPlays: [TractorPlay]
    var lastHand: TractorHandResult?

    init?(raw: JSONValue?) {
        guard let raw, let level = raw["level"]?.intValue else { return nil }
        self.level = level
        stage = raw["stage"]?.stringValue.flatMap(Stage.init)
        hand = raw["hand"]?.intValue ?? 1
        trump = raw["trump"]?.stringValue
        levels = (raw["levels"]?.arrayValue ?? []).compactMap(\.intValue)
        declarerTeam = raw["declarerTeam"]?.intValue
        starter = raw["starter"]?.intValue
        attackerPoints = raw["attackerPoints"]?.intValue ?? 0
        declarer = raw["declaration"]?["player"]?.intValue
        trickPlays = (raw["trickPlays"]?.arrayValue ?? []).compactMap(TractorTrick.play)
        lastHand = TractorHandResult(json: raw["lastHand"])
    }
}

/// Tikin kortit pelaajittain, myös kesken vaiheen (lyönti tai tikin keräys käynnissä).
enum TractorTrick {
    static func play(_ v: JSONValue) -> TractorPlay? {
        guard let p = v["player"]?.intValue else { return nil }
        return TractorPlay(player: p, cards: (v["cards"]?.arrayValue ?? []).compactMap { $0.stringValue.flatMap(Card.init) })
    }

    /// Levossa näkymän `trickPlays`. Vaiheen aikana edellinen tikki + vaiheen lyönnit; kun tikin keräyslennot alkavat, lähteneet
    /// kortit poistuvat kappaleittain ja viimeisen lähdettyä tikki on tyhjä.
    static func displayed(prev: [TractorPlay], next: [TractorPlay], events: [JSONValue], timeline: StepTimeline?, t: Double) -> [TractorPlay] {
        guard let timeline else { return next }
        guard events.contains(where: { $0["type"]?.stringValue == "trickWon" }) else { return next }
        var plays = prev
        for e in events {
            let type = e["type"]?.stringValue
            if type == "trickWon" { break }
            if type == "play", let p = play(e) { plays.append(p) }
        }
        let leaving = timeline.flights.filter { $0.from.pileID == "trick" && $0.to.pileID != "trick" }
        guard let last = leaving.map(\.delay).max(), t < last else { return next }
        var gone = CardMultiset.counts(leaving.filter { $0.delay <= t }.compactMap(\.card))
        return plays.map { p in
            TractorPlay(player: p.player, cards: p.cards.filter { c in
                if let n = gone[c], n > 0 { gone[c] = n - 1; return false }
                return true
            })
        }.filter { !$0.cards.isEmpty }
    }
}

/// Valittujen korttien siirto: laillisten siirtojen lista on vain edustava otos, joten valinta lähetetään palvelimelle aina.
enum TractorMoves {
    static func moveType(stage: TractorState.Stage?) -> String? {
        switch stage {
        case .play: return "play"
        case .bury: return "bury"
        default: return nil
        }
    }

    /// Listan siirto, jos valinta löytyy siitä; muuten koottu yritys. nil, kun valintaa ei ole tai vaihe ei ole hautaus/pelaaminen.
    static func attempt(stage: TractorState.Stage?, cards: [Card], moves: [LabeledMove]) -> JSONValue? {
        guard !cards.isEmpty, let type = moveType(stage: stage) else { return nil }
        if let m = moves.first(where: { $0.move["type"]?.stringValue == type && MoveSelection.sameCards(MoveSelection.cards(of: $0), cards) }) {
            return m.move
        }
        return .object(["type": .string(type), "cards": .array(cards.map { .string($0.code) })])
    }

    /// Montako korttia pitää valita: hautauksessa 8, seuratessa aloituksen korttimäärä, aloittaessa vapaa (nil).
    static func requiredCount(_ s: TractorState) -> Int? {
        switch s.stage {
        case .bury: return 8
        case .play: return s.trickPlays.first?.cards.count
        default: return nil
        }
    }

    /// Paikkakohtainen valinta säilyy samoissa korteissa, kun käsi muuttuu (esim. edellisen lyönnin kortit lähtevät kesken valinnan).
    static func remap(selected: Set<Int>, from old: [Card], to new: [Card]) -> Set<Int> {
        let ids = TableLayout.uniqueIDs(old)
        let at = Dictionary(uniqueKeysWithValues: TableLayout.uniqueIDs(new).enumerated().map { ($1, $0) })
        return Set(selected.compactMap { ids.indices.contains($0) ? at[ids[$0]] : nil })
    }

    /// Siirrot nappeina ilman korttivalintaa: ilmoitukset, passi ja seuraava jako.
    static func buttons(stage: TractorState.Stage?, selected: [Card], moves: [LabeledMove]) -> [LabeledMove] {
        switch stage {
        case .declare:
            return selected.isEmpty ? moves : MoveSelection.matching(moves, selected: selected) + MoveSelection.matching(moves, selected: [])
        case .bury, .play: return []
        default: return MoveSelection.matching(moves, selected: [])
        }
    }
}

enum TractorText {
    /// Tason lyhyt merkki: 2…10, J, Q, K, A (14; lopputason ylittänyt näytetään ässänä).
    static func level(_ n: Int) -> String {
        switch n {
        case 11: return "J"
        case 12: return "Q"
        case 13: return "K"
        case 14...: return "A"
        default: return String(n)
        }
    }

    static func trump(_ code: String?, loc: EventLoc = .current) -> String {
        guard let code else { return "–" }
        return Suit(rawValue: code).map(loc.suitName) ?? loc.string("ei valttimaata")
    }

    static func team(_ team: Int, name: (Int) -> String) -> String { "\(name(team)) + \(name(team + 2))" }

    static func result(_ r: TractorHandResult, name: ((Int) -> String)? = nil, loc: EventLoc = .current) -> String {
        let seat = name ?? { loc.string("Paikka \($0 + 1)") }
        let who = team(r.winnerTeam, name: seat)
        var parts = [loc.string("Jaon voitti \(who): puolustajien pisteet \(r.attackerPoints)")]
        if r.kittyPoints > 0, r.multiplier > 0 { parts.append(loc.string("pohjan pisteet \(r.kittyPoints), kerroin \(r.multiplier)")) }
        parts.append(r.levelsGained > 0 ? loc.string("tasoja +\(r.levelsGained)") : loc.string("saa pelinviennin, taso ei nouse"))
        if r.levels.count == 2 { parts.append(loc.string("tasot \(level(r.levels[0])) – \(level(r.levels[1]))")) }
        return parts.joined(separator: ", ")
    }

    /// Hetkeksi pöydälle nostettava ilmoitus: epäonnistunut heitto, käännetty pohja ja uudelleenjako.
    static func notice(_ events: [JSONValue], loc: EventLoc = .current, name: @escaping (Int) -> String) -> String? {
        events.last { ["throwFailed", "kittyReveal", "redeal"].contains($0["type"]?.stringValue ?? "") }
            .flatMap { EventText.line(game: "tractor", event: $0, loc: loc, name: name) }
    }
}

enum TractorLayout {
    struct Hand: Equatable {
        var cardWidth: CGFloat
        var step: CGFloat
        var rows: Int
        var perRow: Int
        /// Rivien väli: alempi rivi peittää ylemmän alaosan.
        var rowStep: CGFloat
        var height: CGFloat

        func position(_ i: Int) -> CGPoint { CGPoint(x: CGFloat(i % perRow) * step, y: CGFloat(i / perRow) * rowStep) }
        func rowWidth(_ row: Int, count: Int) -> CGFloat {
            let n = max(0, min(perRow, count - row * perRow))
            return n == 0 ? 0 : cardWidth + step * CGFloat(n - 1)
        }
    }

    /// Valitun kortin nosto.
    static let lift: CGFloat = 12

    /// 25–33 kortin käsi kokonaan näkyviin ilman vieritystä: yksi rivi, jos jokaisen kortin kulmamerkki jää näkyviin, muuten kaksi.
    static func hand(count: Int, available: CGFloat) -> Hand {
        let w = min(88, max(52, available / 6.5))
        let readable = w * 0.34
        func step(_ n: Int) -> CGFloat { n > 1 ? min(w * 0.62, max(1, (available - w) / CGFloat(n - 1))) : 0 }
        let one = max(1, count)
        let rows = step(one) >= readable || count < 2 ? 1 : 2
        let perRow = rows == 1 ? one : (one + 1) / 2
        let rowStep = rows == 1 ? 0 : w * 0.8
        return Hand(cardWidth: w, step: step(perRow), rows: rows, perRow: perRow, rowStep: rowStep, height: w * 1.4 + rowStep + lift + 6)
    }

    struct Trick: Equatable { var cardWidth: CGFloat; var step: CGFloat }

    /// Tikin lyönnin koko: kolme saraketta (vasen, keski, oikea) ja keskellä kaksi riviä; jokaisen kortin kulmamerkki näkyy.
    static func trick(center: CGSize, cards n: Int) -> Trick {
        let column = max(1, center.width / 3 - 4)
        let k = CGFloat(max(1, n) - 1)
        let w = max(20, min(64, (center.height / 2 - 4) / 1.4, column / (1 + 0.3 * k)))
        return Trick(cardWidth: w, step: k > 0 ? min(w * 0.45, max(2, (column - w) / k)) : 0)
    }

    /// Lyönnin keskipiste lyöjän puolella (slotti 0 = alhaalla, 1 = vasemmalla, 2 = ylhäällä, 3 = oikealla).
    static func trickPosition(slot: Int, center: CGSize) -> CGPoint {
        switch slot {
        case 1: return CGPoint(x: center.width / 6, y: center.height / 2)
        case 2: return CGPoint(x: center.width / 2, y: center.height / 4)
        case 3: return CGPoint(x: center.width * 5 / 6, y: center.height / 2)
        default: return CGPoint(x: center.width / 2, y: center.height * 3 / 4)
        }
    }
}
