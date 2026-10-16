import Foundation
import KorttipeliCore

/// "Lentävä kortti" -kerroksen puhdas malli: pelitapahtuma -> lentosuunnitelma (lähde, kohde, kortti, viive).
/// Ei riipu SwiftUI:sta, jotta kaikkien pelien kuvaus on yksikkötestattavissa.

/// Lennon pää: pelaajan paikka (oma paikka = oma käsi), pöydän pino/rivi (pinon tunniste) tai keskialue (varakohde).
enum FlightEndpoint: Hashable, Sendable {
    case seat(Int)
    case pile(String)
    case center
}

enum CaptureFlightPhase: Hashable, Sendable { case played, group, collect }

struct FlightOffset: Hashable, Sendable {
    var x: Double
    var y: Double
    static let zero = FlightOffset(x: 0, y: 0)
}

/// Yksi lentävä kortti. `card == nil` => selkäpuoli ylöspäin (piilotieto ei vuoda).
struct CardFlight: Hashable, Sendable, Identifiable {
    var id: Int
    var from: FlightEndpoint
    var to: FlightEndpoint
    var card: Card?
    /// Sekunteina erän alusta.
    var delay: Double
    /// Lähtee selkäpuoli ylöspäin ja kääntyy kasvot ylöspäin kesken lennon (pakan/piilokortin paljastus).
    var flip: Bool = false
    /// Tämän lennon kesto ja mahdollinen välivaiheen pito sekunteina.
    var duration: Double = 0.5
    var linger: Double = 0
    var fromOffset: FlightOffset = .zero
    var toOffset: FlightOffset = .zero
    var emphasis = false
    var cue: String?
    var capturePhase: CaptureFlightPhase?
}

/// Yhdestä tapahtumaerästä johdettu lentoerä (näytetään kerralla).
struct FlightBatch: Identifiable, Equatable, Sendable {
    var id: Int
    var flights: [CardFlight]
    /// Erän koko kesto (viimeisen lennon loppuun).
    var duration: Double { (flights.map { $0.delay + $0.duration + $0.linger }.max() ?? 0) + 0.15 }
}

struct FlightContext: Sendable {
    var game: String
    var mySeat: Int?
    var numPlayers: Int
    /// Näkymässä olevat pinojen tunnisteet (kohteen ratkaisuun).
    var pileIDs: Set<String>
}

enum FlightPlanner {
    /// Yhden kortin lennon kesto sekunteina.
    static let flightTime = 0.5
    /// Lyhyen asettumisen aika tapahtumien välissä; seuraava tapahtuma alkaa vasta edellisen lennon loputtua.
    static let eventGap = 0.08
    /// Saman tapahtuman korttien porrastus.
    static let cardGap = 0.07
    /// Yhden tapahtuman korkeintaan näin monta korttia lentää (nosto 20 korttia ei tuki kerrosta).
    static let maxCardsPerEvent = 6
    static let maxCardsPerCapture = 32
    /// Paljastuksen (pakka/piilokortti) lennon laskeuduttua kortti jää näkyviin pinon päälle näin kauan, ennen kuin seuraava
    /// tapahtuma (pinon nosto) alkaa.
    static let revealPause = 0.25
    /// Korkeintaan näin monta tapahtumaa kerralla (vanhat tapahtumat esim. uudelleenyhdistyksen jälkeen ohitetaan).
    static let maxEvents = 12

    /// Tapahtumatyypit, joilla on lentoanimaatio (jollain pelillä).
    static let animatedTypes: Set<String> = [
        "play", "trail", "capture", "build", "buildIncrease", "sweepRest", "draw", "drawn", "drawCount", "dealHand", "newDeal", "newRound",
        "deal", "pickUp", "burn", "reveal", "swap", "exchange", "takeTrump", "trickWon", "trick", "give", "giveCard", "take", "takeCard",
        "reshuffle", "lappuPenalty", "playFromDeck", "tryDeck", "seven",
    ]

    /// Tapahtumatyypit, joilla ei ole korttiliikettä (ilmoitukset, pisteet, vuorot) tai jotka animoidaan muualla.
    static let staticTypes: Set<String> = [
        "accept", "challenge", "deadPile", "out", "ready", "gameEnd", "gameOver", "dealMore", "dealScore", "roundScore", "mokki", "ask", "answer",
        "declare", "hand", "chip", "decision", "lonePlayer", "voidDeal", "win", "rest", "trump", "card", "continue", "pass", "pledge", "aceEnd",
        "finish", "lappu", "reverse", "tryRedKing", "redKingRejected", "playTable", "playHidden", "starter",
    ]

    // MARK: Julkinen rajapinta

    static func batch(id: Int, events: [JSONValue], context: FlightContext, reduceMotion: Bool) -> FlightBatch? {
        let flights = flights(for: events, context: context, reduceMotion: reduceMotion)
        return flights.isEmpty ? nil : FlightBatch(id: id, flights: flights)
    }

    /// Kaikki erän tapahtumat peräkkäisinä lentoina. Reduce Motion: ei liikettä (tyhjä lista).
    static func flights(for events: [JSONValue], context: FlightContext, reduceMotion: Bool) -> [CardFlight] {
        guard events.count <= maxEvents * 2 else { return [] }
        let evs = dedupe(events.suffix(maxEvents))
        var out: [CardFlight] = []
        var t = 0.0
        /// Edellisen tapahtuman paljastama kortti (pakasta tai piilosta) ja pelaaja: seuraava play/pickUp jatkaa siitä.
        var revealed: (player: Int, card: Card)?
        /// Paljastuslennon laskeutumishetki + tauko (sekuntia erän alusta): paljastuksen jatkotapahtuma ei saa alkaa sitä ennen.
        var revealEnd = 0.0
        for e in evs {
            let type = e["type"]?.stringValue
            if reduceMotion, type != "capture" { continue }
            let revealedNow = revealed
            revealed = nil
            if type == "reveal", let p = e["player"]?.intValue, e["fromDeck"]?.boolValue == true || e["hidden"]?.boolValue == true,
               let c = e["card"]?.stringValue.flatMap(Card.init) {
                revealed = (p, c)
            }
            var fs = type == "capture"
                ? captureFlights(for: e, context: context, reduceMotion: reduceMotion)
                : flights(for: e, context: context)
            if let r = revealedNow, e["player"]?.intValue == r.player {
                if type == "play", e["cards"]?.arrayValue?.compactMap({ $0.stringValue.flatMap(Card.init) }) == [r.card] {
                    // Paljastuksen lento kattoi jo kortin matkan pinoon: ei toista lentoa pelaajan kädestä.
                    fs = []
                } else if type == "pickUp", let first = fs.first {
                    t = max(t, revealEnd)
                    // Paljastettu kortti on mukana pinon nostossa (kasvot ylöspäin), loput selkäpuolia.
                    var head = first
                    head.card = r.card
                    fs = [head] + fs.dropFirst()
                }
            }
            guard !fs.isEmpty else { continue }
            if revealed != nil { revealEnd = t + flightTime + revealPause }
            var eventEnd = t
            let limit = type == "capture" ? maxCardsPerCapture : maxCardsPerEvent
            for (i, f) in fs.prefix(limit).enumerated() {
                var g = f
                g.id = out.count
                let relative = type == "capture" ? f.delay : Double(i) * cardGap
                g.delay = t + relative + (type == "burn" ? BurnLogic.flightDelay : 0)
                out.append(g)
                eventEnd = max(eventEnd, g.delay + g.duration + g.linger)
            }
            t = eventEnd + eventGap
        }
        return out
    }

    /// Uuden Paskahousu-pöydän aloitusjako: viisi selkäkorttia poistoon, sitten kädet paikoille.
    static func initialDealBatch(id: Int, view: BaseView, game: String, reduceMotion: Bool) -> FlightBatch? {
        guard !reduceMotion, game == "paskahousu", view.phase != "finished",
              (view.piles.first { $0.id == "removed" }?.count ?? 0) == 5 else { return nil }
        var flights: [CardFlight] = []
        for i in 0..<5 {
            flights.append(CardFlight(id: flights.count, from: .pile("deck"), to: .pile("removed"), card: nil, delay: Double(i) * cardGap))
        }
        var t = Double(4) * cardGap + flightTime + eventGap
        let maxHand = view.players.map(\.handCount).max() ?? 0
        for round in 0..<min(maxHand, maxCardsPerEvent) {
            for seat in view.players.indices where view.players[seat].handCount > round {
                flights.append(CardFlight(id: flights.count, from: .pile("deck"), to: .seat(seat), card: nil, delay: t))
                t += cardGap
            }
        }
        return FlightBatch(id: id, flights: flights)
    }

    /// Julkinen (vain määrä) ja yksityinen (kortit) versio samasta tapahtumasta: vain yksi animoidaan.
    private static func dedupe(_ events: ArraySlice<JSONValue>) -> [JSONValue] {
        let privatePairs: [String: String] = ["draw": "drawn", "drawCount": "draw", "take": "takeCard", "give": "giveCard"]
        func key(_ e: JSONValue) -> String? { e["type"]?.stringValue.map { $0 + "#" + String(e["player"]?.intValue ?? -1) } }
        let keys = Set(events.compactMap(key))
        return events.filter { e in
            guard let type = e["type"]?.stringValue, let priv = privatePairs[type] else { return true }
            return !keys.contains(priv + "#" + String(e["player"]?.intValue ?? -1))
        }
    }

    // MARK: Yksi tapahtuma

    static func flights(for e: JSONValue, context c: FlightContext) -> [CardFlight] {
        guard let type = e["type"]?.stringValue else { return [] }
        let p = e["player"]?.intValue
        let hiddenFromMe = isHiddenFromViewer(e, mySeat: c.mySeat)
        func f(_ from: FlightEndpoint, _ to: FlightEndpoint, _ cards: [Card?]) -> [CardFlight] {
            cards.map { CardFlight(id: 0, from: from, to: to, card: hiddenFromMe ? nil : $0, delay: 0) }
        }
        /// Tapahtuman kortit; jos vain `count` (piilotieto) -> selkäpuolia.
        func cards(_ keys: [String] = ["cards", "card"]) -> [Card?] {
            for k in keys {
                if let a = e[k]?.arrayValue { return a.map { $0.stringValue.flatMap(Card.init) } }
                if let s = e[k]?.stringValue { return [Card(s)] }
            }
            if let n = e["count"]?.intValue, n > 0 { return Array(repeating: nil, count: min(n, maxCardsPerEvent)) }
            return []
        }
        let deck = firstExisting(["deck", "stock"], in: c) ?? .center

        switch type {
        case "play", "trail", "seven", "playFromDeck":
            guard let p else { return [] }
            let cs = cards()
            let from: FlightEndpoint = (e["fromDeck"]?.boolValue == true || type == "playFromDeck") ? deck : .seat(p)
            if type == "trail" { return f(from, firstExisting(["table"], in: c) ?? .center, cs) }
            return cs.flatMap { card in f(from, playDestination(card: card, context: c), [card]) }
        case "tryDeck":
            return []
        case "capture":
            return captureFlights(for: e, context: c, reduceMotion: false)
        case "build":
            guard let p else { return [] }
            let dest = firstExisting(["build-\(p)", "table"], in: c) ?? .center
            let table = firstExisting(["table"], in: c) ?? .center
            return f(.seat(p), dest, cards(["card", "cards"])) + f(table, dest, cardList(e["take"]))
        case "buildIncrease":
            guard let p else { return [] }
            let owner = e["onto"]?.intValue ?? p
            let dest = firstExisting(["build-\(owner)", "table"], in: c) ?? .center
            return f(.seat(p), dest, cards(["card", "cards"]))
        case "sweepRest":
            guard let p else { return [] }
            return f(firstExisting(["table"], in: c) ?? .center, takenPile(seat: p, context: c), cards(["cards"]))
        case "draw", "drawn", "drawCount":
            guard let p else { return [] }
            return f(deck, .seat(p), cards(["cards", "card"]))
        case "dealHand":
            guard let p else { return [] }
            return f(deck, .seat(p), cards(["cards"]))
        case "newDeal", "newRound":
            return f(deck, firstExisting(["table"], in: c) ?? .center, cardList(e["table"]))
        case "deal":
            // Jako: yksi selkäpuolinen kortti jokaiselle paikalle.
            return (0..<max(0, c.numPlayers)).flatMap { f(deck, .seat($0), [nil]) }
        case "pickUp":
            guard let p else { return [] }
            return f(firstExisting(["pile", "discard"], in: c) ?? .center, .seat(p), cards())
        case "burn":
            guard p != nil || e["count"] != nil else { return [] }
            let src = firstExisting(["pile", "discard"], in: c) ?? .center
            // Pino palaa pois: kohde poistettujen pino (tai keskialue).
            return f(src, firstExisting(["removed", "discard"], in: c) ?? .center, cards())
        case "reveal":
            guard let p else { return [] }
            if e["hidden"]?.boolValue == true {
                return f(firstExisting(["hidden-\(p)"], in: c) ?? .seat(p), firstExisting(["pile"], in: c) ?? .center, cards(["card", "cards"])).map(flipped)
            }
            if e["fromDeck"]?.boolValue == true {
                // Pakan kortti käännetään animoidusti ja lähtee pakasta pinoon.
                return f(deck, firstExisting(["pile"], in: c) ?? .center, cards(["card", "cards"])).map(flipped)
            }
            let pile = firstExisting(["pile"], in: c) ?? .center
            return f(pile, pile, cards(["cards", "card"]))
        case "swap":
            guard let p, let arr = e["cards"]?.arrayValue, arr.count == 2 else { return [] }
            let table = firstExisting(["table-\(p)"], in: c) ?? .center
            let h = arr[0].stringValue.flatMap(Card.init), t = arr[1].stringValue.flatMap(Card.init)
            return f(.seat(p), table, [h]) + f(table, .seat(p), [t])
        case "exchange":
            guard let p, e["count"] != nil else { return [] }
            return f(.seat(p), firstExisting(["discards", "discard"], in: c) ?? .center, cards())
        case "takeTrump":
            guard let p else { return [] }
            return f(deck, .seat(p), cards(["card"]))
        case "trickWon", "trick":
            guard let w = e["winner"]?.intValue ?? p else { return [] }
            let trick = firstExisting(["trick", "table"], in: c) ?? .center
            let dest = trickDestination(winner: w, team: e["team"]?.intValue, context: c)
            return f(trick, dest, cardList(e["cards"]) .isEmpty ? [e["card"]?.stringValue.flatMap(Card.init)] : cardList(e["cards"]))
        case "give", "giveCard":
            guard let p, let to = e["to"]?.intValue else { return [] }
            return f(.seat(p), .seat(to), cards(["card"]).isEmpty ? [nil] : cards(["card"]))
        case "take", "takeCard":
            guard let p, let from = e["from"]?.intValue else { return [] }
            return f(.seat(from), .seat(p), cards(["card"]).isEmpty ? [nil] : cards(["card"]))
        case "reshuffle":
            return f(firstExisting(["discard", "pile"], in: c) ?? .center, deck, cards())
        case "lappuPenalty":
            guard let p else { return [] }
            let n = e["count"]?.intValue ?? 0
            return f(deck, .seat(p), Array(repeating: nil, count: min(max(n, 0), maxCardsPerEvent)))
        default:
            return []
        }
    }

    // MARK: Apurit

    private static func captureFlights(for e: JSONValue, context c: FlightContext, reduceMotion: Bool) -> [CardFlight] {
        guard let player = e["player"]?.intValue,
              let card = e["card"]?.stringValue.flatMap(Card.init) ?? e["cards"]?.arrayValue?.first?.stringValue.flatMap(Card.init)
        else { return [] }
        let take = cardList(e["take"]).compactMap { $0 }
        let decodedGroups = (e["captureGroups"]?.arrayValue ?? []).compactMap { value -> [Card]? in
            let group = cardList(value).compactMap { $0 }
            return group.isEmpty ? nil : group
        }
        let groups = decodedGroups.isEmpty ? (take.isEmpty ? [] : [take]) : decodedGroups
        let value = e["captureValue"]?.intValue ?? handValue(card)
        let opponent = player != c.mySeat
        let phase: Double
        let pause: Double
        if reduceMotion {
            phase = 0.12
            pause = 0.03
        } else if opponent {
            phase = min(0.48, max(0.36, 2.68 / Double(max(3, groups.count + 2))))
            pause = 0.10
        } else {
            phase = 0.30
            pause = 0.05
        }
        let collectAt = phase * Double(groups.count + 1) + pause
        let destination = takenPile(seat: player, context: c)
        let table = firstExisting(["table"], in: c) ?? .center
        let playedOffset = FlightOffset(x: 0, y: -34)
        var out = [CardFlight(
            id: 0, from: .seat(player), to: .center, card: card, delay: 0,
            duration: phase, linger: collectAt - phase, toOffset: playedOffset,
            emphasis: true, capturePhase: .played
        )]
        var staged: [(Card, FlightOffset)] = [(card, playedOffset)]
        for (groupIndex, group) in groups.enumerated() {
            let at = phase * Double(groupIndex + 1)
            for (cardIndex, groupCard) in group.enumerated() {
                let offset = FlightOffset(
                    x: (Double(cardIndex) - Double(group.count - 1) / 2) * 30,
                    y: 18 + Double(groupIndex) * 31
                )
                staged.append((groupCard, offset))
                out.append(CardFlight(
                    id: 0, from: table, to: .center, card: groupCard, delay: at,
                    duration: phase, linger: collectAt - at - phase, toOffset: offset,
                    emphasis: true,
                    cue: cardIndex == 0 ? "\(group.map(tableValue).map(String.init).joined(separator: "+")) = \(value)" : nil,
                    capturePhase: .group
                ))
            }
        }
        for item in staged {
            out.append(CardFlight(
                id: 0, from: .center, to: destination, card: item.0,
                delay: collectAt, duration: phase,
                fromOffset: item.1, capturePhase: .collect
            ))
        }
        return out
    }

    private static func tableValue(_ card: Card) -> Int { card.rank }

    private static func handValue(_ card: Card) -> Int {
        if card.code == "2S" { return 15 }
        if card.code == "TD" { return 16 }
        return card.rank == 1 ? 14 : card.rank
    }

    /// Kääntyvä lento (vain jos kortin identiteetti tunnetaan).
    private static func flipped(_ f: CardFlight) -> CardFlight {
        var g = f
        g.flip = f.card != nil
        return g
    }

    private static func cardList(_ v: JSONValue?) -> [Card?] {
        (v?.arrayValue ?? []).map { $0.stringValue.flatMap(Card.init) }
    }

    /// `visibleTo` ei sisällä katsojaa => kortin identiteetti ei saa näkyä (selkäpuoli).
    static func isHiddenFromViewer(_ e: JSONValue, mySeat: Int?) -> Bool {
        guard let vis = e["visibleTo"]?.arrayValue else { return false }
        guard let mySeat else { return true }
        return !vis.contains { $0.intValue == mySeat }
    }

    static func firstExisting(_ ids: [String], in c: FlightContext) -> FlightEndpoint? {
        ids.first { c.pileIDs.contains($0) }.map { .pile($0) }
    }

    /// Kortin kohde pelissä "lyönti": ristiseiskan rivi maan mukaan, muuten pelin pöytäpino.
    static func playDestination(card: Card?, context c: FlightContext) -> FlightEndpoint {
        if let card, let row = firstExisting(["row-\(card.suit.rawValue)"], in: c) { return row }
        return firstExisting(["pile", "trick", "discard", "table"], in: c) ?? .center
    }

    /// Ottopakka (kasino/laistokasino: yksikkö = paikka tai pari).
    static func takenPile(seat: Int, context c: FlightContext) -> FlightEndpoint {
        firstExisting(["taken-\(seat)", "taken-\(seat % 2)"], in: c) ?? .seat(seat)
    }

    /// Tikin keräys: voittajan/joukkueen voittopino, muuten voittajan paikka.
    static func trickDestination(winner: Int, team: Int?, context c: FlightContext) -> FlightEndpoint {
        let t = team ?? winner % 2
        if let e = firstExisting(["won\(t)", "taken\(t)"], in: c) { return e }
        if c.game == "ramina", c.mySeat != winner { return .seat(winner) }
        return firstExisting(["won"], in: c) ?? .seat(winner)
    }
}

// MARK: Kasino: ottokombinaatiot

/// Yksi laillinen ottosiirto (`capture`: cards=[käsikortti], take=[pöytäkortit]).
struct CaptureOption: Equatable {
    var move: LabeledMove
    var take: [Card]
    var groups: [[Card]]
    var mokki: Bool

    func groupLabel(finnish: Bool) -> String {
        var ordered = groups.map { $0.sorted { $0.rank > $1.rank } }
        ordered.sort {
            if $0.count != $1.count { return $0.count < $1.count }
            return ($0.map(\.rank).max() ?? 0) < ($1.map(\.rank).max() ?? 0)
        }
        return ordered.map { $0.map { CardIndex.rankText($0, finnish: finnish) }.joined(separator: "+") }.joined(separator: " · ")
    }
}

enum CaptureChoice {
    static func supports(game: String) -> Bool { game == "kasino" || game == "laistokasino" }

    /// Valitun käsikortin laillisen oton vaihtoehdot (siirron järjestys säilyy).
    static func options(for card: Card, in moves: [LabeledMove]) -> [CaptureOption] {
        moves.compactMap { m in
            guard m.move["type"]?.stringValue == "capture", MoveSelection.sameCards(MoveSelection.cards(of: m), [card]) else { return nil }
            let take = (m.move["take"]?.arrayValue ?? []).compactMap { $0.stringValue.flatMap(Card.init) }
            let groups = (m.details?["captureGroups"]?.arrayValue ?? []).compactMap { raw -> [Card]? in
                let cards = (raw.arrayValue ?? []).compactMap { $0.stringValue.flatMap(Card.init) }
                return cards.isEmpty ? nil : cards
            }
            return CaptureOption(move: m, take: take, groups: groups.isEmpty ? [take] : groups,
                                 mokki: m.details?["mokki"]?.boolValue == true)
        }
    }

    /// Jokainen otto näytetään: myös laiston ainoa pakollinen otto tarvitsee esikatselun.
    static func isActive(_ options: [CaptureOption], hasTrail: Bool) -> Bool {
        !options.isEmpty
    }

    /// Siirrot ilman ottosiirtoja (esim. "Lyö pöytään", rakennus) – ne jäävät siirtopalkkiin.
    static func withoutCaptures(_ moves: [LabeledMove]) -> [LabeledMove] {
        moves.filter { $0.move["type"]?.stringValue != "capture" }
    }

    /// Kortin "lyö pöytään" -siirto (trail), jos laillinen.
    static func trailMove(for card: Card, in moves: [LabeledMove]) -> LabeledMove? {
        moves.first { $0.move["type"]?.stringValue == "trail" && MoveSelection.sameCards(MoveSelection.cards(of: $0), [card]) }
    }

    /// Laiston ainoa pakollinen otto pikatoimintoa (esim. tuplanapautusta) varten.
    static func automaticMove(for card: Card, in moves: [LabeledMove]) -> LabeledMove? {
        guard trailMove(for: card, in: moves) == nil else { return nil }
        let options = options(for: card, in: moves)
        return options.count == 1 ? options[0].move : nil
    }

    /// Käsikortin tuplanapautus: valittu ottovaihtoehto, casinossa pöytäys tai laistossa ainoa pakollinen otto.
    static func doubleTapMove(for card: Card, preview: CaptureOption?, in moves: [LabeledMove]) -> LabeledMove? {
        if let preview, MoveSelection.sameCards(MoveSelection.cards(of: preview.move), [card]) { return preview.move }
        if let trail = trailMove(for: card, in: moves) { return trail }
        return automaticMove(for: card, in: moves)
    }

    /// Kortti, jonka ottovaihtoehdot näytetään: yksi valittu käsikortti, tai (valinnan puuttuessa) kortti jonka päällä hiiri on.
    static func optionCard(selected: [Card], hovered: Card?) -> Card? {
        if selected.count == 1 { return selected[0] }
        return selected.isEmpty ? hovered : nil
    }

    enum Mark: Equatable { case taken, left }

    /// Pöytäkortin korostus esikatselussa: otettava korostuu, pöytään jäävä himmenee; ei esikatselua -> nil.
    static func mark(_ card: Card, preview: CaptureOption?) -> Mark? {
        guard let preview else { return nil }
        return preview.take.contains(card) ? .taken : .left
    }

    /// Pinot, joiden kortteja korostus koskee (pöytä ja rakennelmat).
    static func affects(pileID: String) -> Bool { pileID == "table" || pileID.hasPrefix("build-") }
}
