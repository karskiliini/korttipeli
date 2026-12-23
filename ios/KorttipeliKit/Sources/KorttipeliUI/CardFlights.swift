import Foundation
import KorttipeliCore

/// "Lentävä kortti" -kerroksen puhdas malli: pelitapahtuma -> lentosuunnitelma (lähde, kohde, kortti, viive).
/// Ei riipu SwiftUI:sta, jotta kaikkien pelien kuvaus on yksikkötestattavissa.

/// Lennon pää: pelaajan paikka (oma paikka = oma käsi), pöydän pino/rivi (pinon tunniste), tietty kortti (tarkka paikka,
/// varakohteena toinen pää), paikan päällä oleva näyttöpiste tai keskialue (varakohde).
indirect enum FlightEndpoint: Hashable, Sendable {
    /// Pelaajan paikka; oma paikka = oma käsi.
    case seat(Int)
    /// Pelaajan avatar (myös omalla paikalla avatar, ei käsi): esim. raminan tikin voittajan kohde.
    case seatAvatar(Int)
    /// Piste lyöjän paikan ja pöydän keskustan välissä: lyöty kortti näkyy siinä hetken suurempana (SPEC 22.10.).
    case seatShow(Int)
    case pile(String)
    /// Tarkka kortti (ankkuri `card:<koodi>`); jos sitä ei ole näkymässä, käytetään varakohdetta.
    case card(Card, FlightEndpoint)
    case center
    /// Pöydän ulkopuolinen ankkuri (keskialueen oikean reunan yli): kaadetut kortit liukuvat sinne eivätkä palaa (ei poistopinoa).
    case offTable

    /// Paikka, jonka käden kokoon lento vaikuttaa (kädestä lähtevä / käteen saapuva kortti).
    var seatIndex: Int? {
        switch self {
        case .seat(let i): return i
        case .card(_, let fallback): return fallback.seatIndex
        default: return nil
        }
    }

    /// Pino, jonka sisältöön lento vaikuttaa.
    var pileID: String? {
        switch self {
        case .pile(let id): return id
        case .card(_, let fallback): return fallback.pileID
        default: return nil
        }
    }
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
    /// Lähtee kasvot ylöspäin ja kääntyy selkäpuoli ylöspäin kesken lennon (tikin keräys kääntöpakkaan).
    var flipToBack = false
    /// `delay` on jo tapahtuman alusta laskettu lopullinen viive (ei korttiporrastusta kerran lisää).
    var staged = false
    /// Kortin koko lennon alussa ja lopussa (1 = normaali lentokoko); nil = oletus.
    var startScale = 1.1
    var endScale: Double?
    /// Reduce Motion: kortti ei liiku vaan häivytetään lähteestä kohteeseen (3.9).
    var fade = false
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
    /// Pinojen näkyvät kortit ennen näitä tapahtumia (edellinen tunnettu näkymä): tikin kortit, pöydän kortit, oman
    /// pöytäpinon kortit, nostettava pino. Tyhjä = ei tiedossa (vanha tila / testit).
    var knownPiles: [String: [Card]] = [:]
    /// Risti-seiska: ässä on yläpäässä (A=14); muuten alapäässä.
    var aceHigh = false
}

enum FlightPlanner {
    // Kaikki kestot tulevat yhteisestä kestoarviosta (`AnimTiming`, docs/animaatiojono.md luku 5): palvelin ajastaa botit niiden mukaan.
    private static func sec(_ ms: Int) -> Double { Double(ms) / 1000 }

    /// Yhden kortin lennon kesto sekunteina.
    static let flightTime = sec(AnimTiming.flightMs)
    /// Oman lyönnin lento (suoraan kädestä pinoon).
    static let ownPlayTime = sec(AnimTiming.ownPlayMs)
    /// Tapahtumien väli vaiheen sisällä: seuraava tapahtuma alkaa heti edellisen loputtua (vaiheen loppuväli on `stepGap`).
    static let eventGap = 0.0
    /// Vaiheen loppuväli ennen seuraavaa vaihetta.
    static let stepGap = sec(AnimTiming.stepGapMs)
    /// Saman tapahtuman korttien porrastus.
    static let cardGap = sec(AnimTiming.cardGapMs)
    /// Monikorttilyönnin korttien porrastus.
    static let multiPlayGap = sec(AnimTiming.multiPlayGapMs)
    /// Yhden tapahtuman korkeintaan näin monta korttia lentää (nosto 20 korttia ei tuki kerrosta).
    static let maxCardsPerEvent = 6
    static let maxCardsPerCapture = 32
    /// Paljastuksen (pakka/piilokortti) lennon laskeuduttua kortti jää näkyviin pinon päälle näin kauan, ennen kuin seuraava
    /// tapahtuma (pinon nosto) alkaa.
    static let revealPause = sec(AnimTiming.revealPauseMs)
    /// Valepaskan epäilyssä paljastetut kortit jäävät näkyviin pinon päälle näin kauan.
    static let challengeShow = sec(AnimTiming.revealShowMs)
    /// Vaiheen tapahtumia ei pudoteta: erä on yksi palvelimen siirto (animaatiojono.md 3.10), joten rajat ovat vain suojaa.
    static let maxEvents = 400
    static let maxEventBatch = 800

    // Lyöntinäyttö (SPEC 22.10.): kortti lentää lyöjän paikan päälle, näkyy siinä suurempana ja liukuu sitten pöytään.
    static let showcaseTravel = sec(AnimTiming.showInMs)
    static let showcaseHold = sec(AnimTiming.showHoldMs)
    static let showcaseScale = AnimTiming.showScale
    static let showcaseSpread = 22.0
    static let showcaseOut = sec(AnimTiming.showOutMs)
    /// Tikin loppu: viimeinen kortti näkyy, tämän tauon jälkeen kortit kääntyvät nurin ja liukuvat voittajalle (SPEC 22.10.).
    static let trickPause = sec(AnimTiming.trickPauseMs)
    static let collectTime = sec(AnimTiming.collectMs)
    /// Risti-seiska: ässän/kuninkaan laskeuduttua pieni viive, sitten sarjan kortit kääntyvät nurin.
    static let closeDelay = 0.35
    static let closeTime = 0.4
    /// Jaon korttiporrastus ja yläraja kierroksille.
    static let dealGap = sec(AnimTiming.dealGapMs)
    static let maxDealRounds = 30
    /// Jaon yhteenveto avautuu animaatioiden jälkeen näin viiveellä.
    static let dealSummaryDelay = 1.5

    /// Tapahtumatyypit, joilla on lentoanimaatio (jollain pelillä).
    static let animatedTypes: Set<String> = [
        "play", "trail", "capture", "build", "buildIncrease", "sweepRest", "draw", "drawn", "drawCount", "dealHand", "newDeal", "newRound",
        "pickUp", "burn", "reveal", "swap", "exchange", "takeTrump", "trickWon", "trick", "give", "giveCard", "take", "takeCard",
        "reshuffle", "lappuPenalty", "playFromDeck", "tryDeck", "seven", "close",
        "kittyTaken", "kittyCards", "bury",
    ]

    /// Reduce Motion (3.9): järjestys, jono ja vaiheiden rajat säilyvät, vain kestot lyhenevät. Lento on lyhyt häivytys
    /// lähteestä kohteeseen; showcase-pysähdys ja tikin tauko säilyvät.
    static let reducedFlightTime = sec(AnimTiming.Reduced.flightMs)

    static func reduced(_ f: CardFlight) -> CardFlight {
        var g = f
        // Pysähdys (linger) säilyy: lennon lyhennys siirretään pysähdykseen, jotta seuraavan alivaiheen alku ei muutu.
        if f.linger > 0 { g.linger = f.linger + max(0, f.duration - reducedFlightTime) }
        g.duration = min(f.duration, reducedFlightTime)
        g.flip = false
        g.flipToBack = false
        g.fade = true
        return g
    }

    /// Tapahtumatyypit, joilla ei ole korttiliikettä (ilmoitukset, pisteet, vuorot) tai jotka animoidaan muualla
    /// (`deal`/`hand`: jako johdetaan käden koon kasvusta, `handGrowth`; `burn`: kaatosarja `BurnPlan`).
    static let staticTypes: Set<String> = [
        "accept", "challenge", "deadPile", "out", "ready", "gameEnd", "gameOver", "dealMore", "dealScore", "roundScore", "mokki", "ask", "answer",
        "declare", "hand", "chip", "decision", "lonePlayer", "voidDeal", "win", "rest", "trump", "card", "continue", "pass", "pledge", "aceEnd",
        "finish", "lappu", "reverse", "tryRedKing", "redKingRejected", "playTable", "playHidden", "starter", "deal", "deal_end", "burn",
        "redeal", "kittyReveal", "throwFailed", "handResult", "newHand",
    ]

    // MARK: Julkinen rajapinta

    static func batch(id: Int, events: [JSONValue], context: FlightContext, reduceMotion: Bool) -> FlightBatch? {
        let flights = flights(for: events, context: context, reduceMotion: reduceMotion)
        return flights.isEmpty ? nil : FlightBatch(id: id, flights: flights)
    }

    /// Kaikki erän tapahtumat peräkkäisinä lentoina (kaato ei ole lento vaan `BurnPlan`, ks. `plan`).
    static func flights(for events: [JSONValue], context: FlightContext, reduceMotion: Bool) -> [CardFlight] {
        assemble(events: events, context: context, reduceMotion: reduceMotion, capped: true).flights
    }

    /// Vaiheen lennot ja kaatosuunnitelmat samalla aikajanalla: kaato odottaa edellisten lentojen laskeutumista, ja sitä
    /// seuraavat lennot (nosto) alkavat vasta kaatosarjan jälkeen.
    static func plan(events: [JSONValue], context: FlightContext, reduceMotion: Bool) -> (flights: [CardFlight], burns: [BurnPlan]) {
        assemble(events: events, context: context, reduceMotion: reduceMotion, capped: true)
    }

    /// Tapahtumien nettovaikutus pelaajien käsien kokoon (saapuvat - lähtevät kortit, ilman korttimäärärajoja).
    /// Käden kasvun johtaminen vähentää tämän: vain selittämätön kasvu (yksityinen jako) lennätetään erikseen.
    static func seatDelta(events: [JSONValue], context: FlightContext) -> [Int: Int] {
        var out: [Int: Int] = [:]
        for f in assemble(events: events, context: context, reduceMotion: false, capped: false).flights {
            if let s = f.to.seatIndex { out[s, default: 0] += 1 }
            if let s = f.from.seatIndex { out[s, default: 0] -= 1 }
        }
        return out
    }

    private static func assemble(events: [JSONValue], context: FlightContext, reduceMotion: Bool,
                                 capped: Bool) -> (flights: [CardFlight], burns: [BurnPlan]) {
        guard !capped || events.count <= maxEventBatch else { return ([], []) }
        let evs = dedupe(capped ? events.suffix(maxEvents) : events[...])
        var out: [CardFlight] = []
        var burns: [BurnPlan] = []
        var t = 0.0
        /// Pinojen sisältö tapahtumaerän aikana (alkuarvo: edellinen tunnettu näkymä).
        var piles = context.knownPiles
        /// Edellisen tapahtuman paljastama kortti (pakasta tai piilosta) ja pelaaja: seuraava play/pickUp jatkaa siitä.
        var revealed: (player: Int, card: Card)?
        /// Paljastuslennon laskeutumishetki + tauko (sekuntia erän alusta): paljastuksen jatkotapahtuma ei saa alkaa sitä ennen.
        var revealEnd = 0.0
        /// Edellisen kaadon tai noston jälkeen alkava tapahtumajakso (kaatosuunnitelman lyönnit).
        var sinceBurn = 0
        for (index, e) in evs.enumerated() {
            let type = e["type"]?.stringValue
            if type == "burn" {
                // Kaatosarja alkaa vasta, kun kaikki aiemmat lennot (lyönti, paljastus) ovat laskeutuneet.
                let pileID = firstExisting(["pile", "discard"], in: context)?.pileID ?? "pile"
                let start = sinceBurn
                let known = start == 0 ? (context.knownPiles[pileID] ?? []) : []
                if let plan = BurnPlan.make(events: Array(evs[start...index]), prevPile: known, playEnd: max(t, revealEnd),
                                            reduceMotion: reduceMotion, game: context.game, pileID: pileID) {
                    burns.append(plan)
                    t = plan.endAt
                    piles[pileID] = []
                }
                sinceBurn = index + 1
                revealed = nil
                continue
            }
            if type == "pickUp" { sinceBurn = index + 1 }
            let revealedNow = revealed
            revealed = nil
            if type == "reveal", let p = e["player"]?.intValue, e["fromDeck"]?.boolValue == true || e["hidden"]?.boolValue == true,
               let c = e["card"]?.stringValue.flatMap(Card.init) {
                revealed = (p, c)
            }
            var ctx = context
            ctx.knownPiles = piles
            var extra: [Card] = []
            if let r = revealedNow, type == "pickUp", e["player"]?.intValue == r.player { extra = [r.card] }
            var fs = type == "capture"
                ? captureFlights(for: e, context: ctx, reduceMotion: reduceMotion)
                : flights(for: e, context: ctx, extra: extra, cap: capped ? maxCardsPerEvent : Int.max)
            if reduceMotion, type != "capture" { fs = fs.map(reduced) }
            if let r = revealedNow, e["player"]?.intValue == r.player {
                if type == "play", e["cards"]?.arrayValue?.compactMap({ $0.stringValue.flatMap(Card.init) }) == [r.card] {
                    // Paljastuksen lento kattoi jo kortin matkan pinoon: ei toista lentoa pelaajan kädestä.
                    fs = []
                } else if type == "pickUp", !fs.isEmpty {
                    t = max(t, revealEnd)
                }
            }
            track(&piles, type: type, flights: fs)
            guard !fs.isEmpty else { continue }
            if revealed != nil { revealEnd = t + (reduceMotion ? reducedFlightTime : flightTime) + revealPause }
            var eventEnd = t
            let staged = fs.contains { $0.staged }
            let limit = !capped ? Int.max : (type == "capture" || staged ? maxCardsPerCapture : maxCardsPerEvent)
            for (i, f) in fs.prefix(limit).enumerated() {
                var g = f
                g.id = out.count
                let relative = type == "capture" || f.staged ? f.delay : Double(i) * cardGap
                g.delay = t + relative
                out.append(g)
                eventEnd = max(eventEnd, g.delay + g.duration + g.linger)
            }
            t = eventEnd + eventGap
        }
        return (out, burns)
    }

    /// Pitää pinojen sisällön ajan tasalla erän sisällä (tikin kortit, nostettava pino, pöytä).
    private static func track(_ piles: inout [String: [Card]], type: String?, flights: [CardFlight]) {
        for f in flights {
            guard let card = f.card else { continue }
            let from = f.from.pileID, to = f.to.pileID
            if let from, from != to { piles[from]?.removeAll { $0 == card } }
            if let to, to != from { piles[to, default: []].append(card) }
        }
        guard let type, ["pickUp", "trickWon", "trick"].contains(type) else { return }
        for f in flights { if let id = f.from.pileID { piles[id] = [] } }
    }

    /// Uuden pöydän aloitusjako: Paskahousussa viisi selkäkorttia poistoon, sitten piilo-/pöytäkortit ja kädet paikoille
    /// kierroksittain pakasta (tai keskeltä, jos pakkaa ei ole). Kutsuja päättää, onko kyse pelin alusta (`seq == 0`).
    static func initialDealBatch(id: Int, view: BaseView, game: String, reduceMotion: Bool) -> FlightBatch? {
        guard !reduceMotion, view.phase != "finished" else { return nil }
        var mySeat: Int?
        if case .seat(let i) = view.viewer { mySeat = i }
        let ctx = FlightContext(game: game, mySeat: mySeat, numPlayers: view.numPlayers, pileIDs: Set(view.piles.map(\.id)))
        let deck = firstExisting(["deck", "stock"], in: ctx) ?? .center
        var flights: [CardFlight] = []
        var t = 0.0
        if game == "paskahousu", (view.piles.first { $0.id == "removed" }?.count ?? 0) == 5 {
            // Viisi poistettua korttia liukuu pakasta pöydän ulkopuolelle (ei poistopinoa), ja vasta sitten jaetaan kädet.
            let slide = sec(AnimTiming.Burn.slideMs)
            for i in 0..<5 {
                var f = CardFlight(id: flights.count, from: deck, to: .offTable, card: nil, delay: Double(i) * cardGap, duration: slide)
                f.endScale = 1
                flights.append(f)
            }
            t = Double(4) * cardGap + slide
        }
        for pile in view.piles where pile.id == "table" || pile.id.hasPrefix("hidden-") || pile.id.hasPrefix("table-") {
            let visible = pile.visibleCards
            for k in 0..<min(max(pile.count, visible.count), 30) {
                flights.append(CardFlight(id: flights.count, from: deck, to: .pile(pile.id), card: k < visible.count ? visible[k] : nil, delay: t))
                t += dealGap
            }
        }
        let maxHand = view.players.map(\.handCount).max() ?? 0
        let myHand = mySeat.flatMap { $0 < view.players.count ? view.players[$0].hand : nil }?.compactMap(Card.init) ?? []
        for round in 0..<min(maxHand, maxDealRounds) {
            for seat in view.players.indices where view.players[seat].handCount > round {
                let card: Card? = seat == mySeat && round < myHand.count ? myHand[round] : nil
                flights.append(CardFlight(id: flights.count, from: deck, to: .seat(seat), card: card, delay: t))
                t += dealGap
            }
        }
        return flights.isEmpty ? nil : FlightBatch(id: id, flights: flights)
    }

    /// Käden kasvu ilman selittävää tapahtumaa (yksityinen jako/nosto, jonka muut eivät näe tai uusi jako): kortit pakasta
    /// paikalle kierroksittain. `explained` = tapahtumien nettovaikutus (`seatDelta`). Oma uusi kortti tunnetaan käden erotuksesta.
    static func handGrowthBatch(id: Int, prev: BaseView, next: BaseView, mySeat: Int?, explained: [Int: Int],
                                context: FlightContext) -> FlightBatch? {
        var growth: [Int: Int] = [:]
        for s in next.players.indices where s < prev.players.count {
            let g = next.players[s].handCount - prev.players[s].handCount - (explained[s] ?? 0)
            if g > 0 { growth[s] = g }
        }
        guard !growth.isEmpty else { return nil }
        let deck = firstExisting(["deck", "stock"], in: context) ?? .center
        var newMine: [Card] = []
        if let me = mySeat, me < next.players.count, me < prev.players.count {
            var old = (prev.players[me].hand ?? []).compactMap(Card.init)
            for c in (next.players[me].hand ?? []).compactMap(Card.init) {
                if let i = old.firstIndex(of: c) { old.remove(at: i) } else { newMine.append(c) }
            }
        }
        var flights: [CardFlight] = []
        var t = 0.0
        let rounds = min(growth.values.max() ?? 0, maxDealRounds)
        // Tractorin uusi jako (100 korttia) tiivistetään yhteisen kestoarvion `newHand`-aikaan, muuten botit ehtisivät edelle.
        let total = growth.values.reduce(0) { $0 + min($1, rounds) }
        let gap = context.game == "tractor" ? min(dealGap, max(0, sec(AnimTiming.newHandMs) - flightTime) / Double(max(1, total))) : dealGap
        for round in 0..<rounds {
            for s in growth.keys.sorted() where (growth[s] ?? 0) > round {
                let card: Card? = s == mySeat && round < newMine.count ? newMine[round] : nil
                flights.append(CardFlight(id: flights.count, from: deck, to: .seat(s), card: card, delay: t))
                t += gap
            }
        }
        return flights.isEmpty ? nil : FlightBatch(id: id, flights: flights)
    }

    /// Uusi peli samassa pöydässä (`table.rematch`): edellinen näkymä oli päättynyt ja uusi on käynnissä.
    static func startsNewGame(prev: BaseView, next: BaseView) -> Bool {
        prev.phase == "finished" && next.phase != "finished"
    }

    /// Jaon yhteenveto avautuu vasta, kun jonossa olevat animaatiot ovat valmiit + hetki (SPEC: lopputilanne näkyy ensin).
    static func dealSummaryDelay(queueRemaining: Double, reduceMotion: Bool) -> Double {
        reduceMotion ? 0.4 : max(0, queueRemaining) + dealSummaryDelay
    }

    /// Julkinen (vain määrä) ja yksityinen (kortit) versio samasta tapahtumasta: vain yksi animoidaan.
    private static func dedupe(_ events: ArraySlice<JSONValue>) -> [JSONValue] {
        let privatePairs: [String: String] = ["draw": "drawn", "drawCount": "draw", "take": "takeCard", "give": "giveCard", "kittyTaken": "kittyCards"]
        func key(_ e: JSONValue) -> String? { e["type"]?.stringValue.map { $0 + "#" + String(e["player"]?.intValue ?? -1) } }
        let keys = Set(events.compactMap(key))
        return events.filter { e in
            guard let type = e["type"]?.stringValue, let priv = privatePairs[type] else { return true }
            return !keys.contains(priv + "#" + String(e["player"]?.intValue ?? -1))
        }
    }

    // MARK: Yksi tapahtuma

    static func flights(for e: JSONValue, context c: FlightContext, extra: [Card] = [], cap: Int = maxCardsPerEvent) -> [CardFlight] {
        guard let type = e["type"]?.stringValue else { return [] }
        let p = e["player"]?.intValue
        let hiddenFromMe = isHiddenFromViewer(e, mySeat: c.mySeat)
        func shown(_ card: Card?) -> Card? { hiddenFromMe ? nil : card }
        func f(_ from: FlightEndpoint, _ to: FlightEndpoint, _ cards: [Card?]) -> [CardFlight] {
            cards.map { CardFlight(id: 0, from: from, to: to, card: shown($0), delay: 0) }
        }
        /// Tapahtuman kortit; jos vain `count` (piilotieto) -> selkäpuolia.
        func cards(_ keys: [String] = ["cards", "card"]) -> [Card?] {
            for k in keys {
                if let a = e[k]?.arrayValue { return a.map { $0.stringValue.flatMap(Card.init) } }
                if let s = e[k]?.stringValue { return [Card(s)] }
            }
            if let n = e["count"]?.intValue, n > 0 { return Array(repeating: nil, count: min(n, cap)) }
            return []
        }
        let deck = firstExisting(["deck", "stock"], in: c) ?? .center
        let table = firstExisting(["table"], in: c) ?? .center

        switch type {
        case "play", "trail", "seven", "playFromDeck":
            guard let p else { return [] }
            let cs = cards().map(shown)
            let fromDeck = e["fromDeck"]?.boolValue == true || type == "playFromDeck"
            let dests = cs.map { card in landing(card, type == "trail" ? table : playDestination(card: card, context: c)) }
            if fromDeck {
                // Pakasta lyöty kortti kääntyy lennon aikana ja laskeutuu suoraan pöytään.
                return zip(cs, dests).map { card, dest in flipped(CardFlight(id: 0, from: deck, to: dest, card: card, delay: 0)) }
            }
            let sources = cs.map { handSource($0, player: p, context: c) }
            // Oma lyönti: vain yksi kortti, suoraan käsistä pöytään. Suurennettu kopio lyöjän paikalla vain muiden lyönneissä.
            if p == c.mySeat {
                return zip(zip(sources, cs), dests).map { pair, dest in
                    CardFlight(id: 0, from: pair.0, to: dest, card: pair.1, delay: 0)
                }
            }
            return showcase(player: p, sources: sources, cards: cs, dests: dests)
        case "tryDeck":
            return []
        case "capture":
            return captureFlights(for: e, context: c, reduceMotion: false)
        case "build":
            guard let p else { return [] }
            let dest = firstExisting(["build-\(p)", "table"], in: c) ?? .center
            let played = cards(["card", "cards"]).map(shown)
            return played.flatMap { card in f(handSource(card, player: p, context: c), dest, [card]) }
                + cardList(e["take"]).flatMap { card in f(tableSource(card, table), dest, [card]) }
        case "buildIncrease":
            guard let p else { return [] }
            let owner = e["onto"]?.intValue ?? p
            let dest = firstExisting(["build-\(owner)", "build-\(p)", "table"], in: c) ?? .center
            return cards(["card", "cards"]).map(shown).flatMap { card in f(handSource(card, player: p, context: c), dest, [card]) }
        case "sweepRest":
            guard let p else { return [] }
            return cards(["cards"]).flatMap { card in f(tableSource(card, table), takenPile(seat: p, context: c), [card]) }
        case "draw", "drawn", "drawCount":
            guard let p else { return [] }
            // Oma nostokortti lähtee pakasta selkäpuoli ylöspäin ja kääntyy vasta lennon aikana (ei näy etukäteen pakan päällä).
            let drawn = f(deck, .seat(p), cards(["cards", "card"]))
            return p == c.mySeat ? drawn.map(flipped) : drawn
        case "dealHand":
            guard let p else { return [] }
            return f(deck, .seat(p), cards(["cards"]))
        case "newDeal", "newRound":
            return f(deck, table, cardList(e["table"]))
        case "pickUp":
            guard let p else { return [] }
            let pile = firstExisting(["pile", "discard"], in: c) ?? .center
            var cs = cards()
            if e["cards"] == nil, e["card"] == nil, let n = e["count"]?.intValue, n > 0 {
                // Pino on kaikille näkyvissä: nostettavat kortit tunnetaan edellisestä näkymästä (+ juuri paljastettu kortti).
                let known = (pile.pileID.flatMap { c.knownPiles[$0] } ?? []) + extra
                if known.count == n {
                    cs = known.reversed().map { Optional($0) }
                } else if let first = extra.first, !cs.isEmpty {
                    cs[0] = first
                }
            }
            return f(pile, .seat(p), cs)
        case "burn":
            // Kaato ei ole korttilento: kaatosarja (`BurnPlan`) piirretään lentokerroksen kaato-spritenä.
            return []
        case "reveal":
            guard let p else { return [] }
            if e["hidden"]?.boolValue == true {
                return f(firstExisting(["hidden-\(p)"], in: c) ?? .seat(p), firstExisting(["pile"], in: c) ?? .center, cards(["card", "cards"])).map(flipped)
            }
            if e["fromDeck"]?.boolValue == true {
                // Pakan kortti käännetään animoidusti ja lähtee pakasta pinoon.
                return f(deck, firstExisting(["pile"], in: c) ?? .center, cards(["card", "cards"])).map(flipped)
            }
            // Valepaskan epäily: paljastetut kortit jäävät hetkeksi näkyviin pinon päälle ennen nostoa/kaatoa.
            let pile = firstExisting(["pile"], in: c) ?? .center
            // Kokonaiskesto = `revealShowMs` (yhteinen arvio): lyhyt lento paikallaan + pysähdys.
            let hop = min(0.15, challengeShow)
            return f(pile, pile, cards(["cards", "card"])).map { var g = $0; g.duration = hop; g.linger = challengeShow - hop; return g }
        case "kittyTaken", "kittyCards", "bury":
            // Tractor: kahdeksan pohjakorttia aloittajalle ja takaisin nurin pohjaan. Vain aloittaja näkee ottamansa kortit.
            guard let p else { return [] }
            let kitty = firstExisting(["kitty"], in: c) ?? .center
            let cs = type == "bury" || type == "kittyTaken" ? Array(repeating: Card?.none, count: max(0, e["count"]?.intValue ?? 8)) : cards(["cards"])
            let moving = type == "bury" ? f(.seat(p), kitty, cs) : f(kitty, .seat(p), cs)
            return moving.enumerated().map { i, flight in
                var g = flight
                g.delay = Double(i) * cardGap
                g.staged = true
                return g
            }
        case "swap":
            guard let p, let arr = e["cards"]?.arrayValue, arr.count == 2 else { return [] }
            let tablePile = firstExisting(["table-\(p)"], in: c) ?? .center
            let h = arr[0].stringValue.flatMap(Card.init), t = arr[1].stringValue.flatMap(Card.init)
            return f(handSource(shown(h), player: p, context: c), tablePile, [h]) + f(tablePile, .seat(p), [t])
        case "exchange":
            guard let p, e["count"] != nil else { return [] }
            return f(.seat(p), firstExisting(["discards", "discard"], in: c) ?? .center, cards())
        case "takeTrump":
            guard let p else { return [] }
            return f(deck, .seat(p), cards(["card"]))
        case "trickWon", "trick":
            guard let w = e["winner"]?.intValue ?? p else { return [] }
            let trickID = ["trick", "table"].first { c.pileIDs.contains($0) }
            let best = e["card"]?.stringValue.flatMap(Card.init)
            var cs = cardList(e["cards"]).compactMap { $0 }
            if cs.isEmpty {
                // Vanha loki (Ramina: vain voittokortti): tikin kortit edellisestä näkymästä + erän lyönnit.
                cs = trickID.flatMap { c.knownPiles[$0] } ?? []
                if let best, !cs.contains(best) { cs.append(best) }
            }
            if cs.isEmpty, let best { cs = [best] }
            let dest = trickDestination(winner: w, team: e["team"]?.intValue, context: c)
            return cs.enumerated().map { i, card in
                CardFlight(id: 0, from: trickID.map { .card(card, .pile($0)) } ?? .center, to: dest, card: card,
                           delay: trickPause + Double(i) * cardGap, duration: collectTime,
                           flipToBack: true, staged: true)
            }
        case "give", "giveCard":
            guard let p, let to = e["to"]?.intValue else { return [] }
            // Antajan oma kortti lähtee tarkasta paikastaan kädessä (antopeli); muille selkäpuoli antajan paikalta.
            let given = cards(["card"]).isEmpty ? [nil] : cards(["card"])
            return given.flatMap { card in f(handSource(shown(card), player: p, context: c), .seat(to), [card]) }
        case "take", "takeCard":
            guard let p, let from = e["from"]?.intValue else { return [] }
            return f(.seat(from), .seat(p), cards(["card"]).isEmpty ? [nil] : cards(["card"]))
        case "close":
            // Sarjan sulkeutuminen (Risti-seiska): puolen kortit kääntyvät nurin paikallaan, pienen viiveen jälkeen.
            guard let suit = e["suit"]?.stringValue, let side = e["side"]?.stringValue else { return [] }
            let pileID = "row-\(suit)-\(side == "low" ? "lo" : "hi")"
            let list = cardList(e["cards"]).compactMap { $0 }
            let dest = FlightEndpoint.pile(pileID)
            return list.enumerated().map { i, card in
                CardFlight(id: 0, from: .card(card, dest), to: dest, card: card, delay: closeDelay + Double(i) * cardGap,
                           duration: closeTime, flipToBack: true, staged: true, startScale: 1.0, endScale: 1.0)
            }
        case "reshuffle":
            return f(firstExisting(["discard", "pile"], in: c) ?? .center, deck, cards())
        case "lappuPenalty":
            guard let p else { return [] }
            let n = e["count"]?.intValue ?? 0
            return f(deck, .seat(p), Array(repeating: nil, count: min(max(n, 0), cap)))
        default:
            return []
        }
    }

    // MARK: Apurit

    /// Lyönti: kortit lentävät lyöjän paikan päälle (suurempina, hetki paikallaan) ja sieltä pöytään.
    private static func showcase(player p: Int, sources: [FlightEndpoint], cards cs: [Card?], dests: [FlightEndpoint]) -> [CardFlight] {
        let n = cs.count
        guard n > 0 else { return [] }
        let outStart = Double(n - 1) * cardGap + showcaseTravel + showcaseHold
        func spread(_ i: Int) -> FlightOffset { FlightOffset(x: (Double(i) - Double(n - 1) / 2) * showcaseSpread, y: 0) }
        var out: [CardFlight] = []
        for i in 0..<n {
            let start = Double(i) * cardGap
            // Sama kortti lähtee paikalta selkä ylöspäin, kääntyy näkyviin, kasvaa ja pysähtyy (flip vain tunnetulle kortille).
            out.append(CardFlight(id: 0, from: sources[i], to: .seatShow(p), card: cs[i], delay: start, flip: cs[i] != nil,
                                  duration: showcaseTravel, linger: outStart - start - showcaseTravel, toOffset: spread(i),
                                  staged: true, endScale: showcaseScale))
        }
        for i in 0..<n {
            out.append(CardFlight(id: 0, from: .seatShow(p), to: dests[i], card: cs[i], delay: outStart + Double(i) * cardGap,
                                  duration: showcaseOut, fromOffset: spread(i), staged: true, startScale: showcaseScale))
        }
        return out
    }

    /// Oman käden kortti lähtee tarkasta paikastaan; avoin pöytäkortti (ruotsalainen paskahousu) omasta pöytäpinostaan;
    /// muiden lyöntien lähtö on heidän paikkansa.
    private static func handSource(_ card: Card?, player p: Int, context c: FlightContext) -> FlightEndpoint {
        guard let card else { return .seat(p) }
        let tableID = "table-\(p)"
        if c.pileIDs.contains(tableID), c.knownPiles[tableID]?.contains(card) == true { return .card(card, .pile(tableID)) }
        return p == c.mySeat ? .card(card, .seat(p)) : .seat(p)
    }

    /// Pöytäkortti lähtee omalta paikaltaan pöydässä (varakohteena pöydän keskusta).
    private static func tableSource(_ card: Card?, _ table: FlightEndpoint) -> FlightEndpoint {
        guard let card, case .pile = table else { return table }
        return .card(card, table)
    }

    /// Kortti laskeutuu omalle paikalleen pinossa (varakohteena pino).
    private static func landing(_ card: Card?, _ dest: FlightEndpoint) -> FlightEndpoint {
        guard let card, case .pile = dest else { return dest }
        return .card(card, dest)
    }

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
            id: 0, from: handSource(card, player: player, context: c), to: .center, card: card, delay: 0,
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
                    id: 0, from: tableSource(groupCard, table), to: .center, card: groupCard, delay: at,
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
        if let card, let row = firstExisting(["row-\(card.suit.rawValue)"], in: c) {
            // Risti-seiska: seiska sarakkeen keskelle, 8+ yläpinoon ja 6- alapinoon (`SevensBoard`).
            guard c.game == "ristiseiska", card.rank != 7, case .pile(let id) = row else { return row }
            return .pile(id + (SevensBoard.isHigh(card, aceHigh: c.aceHigh) ? "-hi" : "-lo"))
        }
        return firstExisting(["pile", "trick", "discard", "table"], in: c) ?? .center
    }

    /// Ottopakka (kasino/laistokasino: yksikkö = paikka tai pari).
    static func takenPile(seat: Int, context c: FlightContext) -> FlightEndpoint {
        firstExisting(["taken-\(seat)", "taken-\(seat % 2)"], in: c) ?? .seat(seat)
    }

    /// Tikin keräys: voittajan/joukkueen voittopino (ristikontra `won{joukkue}`, marjapussi `taken{joukkue}`; 4 pelaajaa
    /// voittaja % 2, 3 pelaajaa voittaja), Raminassa voittajan avatar. Ilman `team`-kenttää (vanha loki) joukkue johdetaan.
    static func trickDestination(winner: Int, team: Int?, context c: FlightContext) -> FlightEndpoint {
        if c.game == "ramina" { return .seatAvatar(winner) }
        let t = team ?? (c.game == "marjapussi" && c.numPlayers != 4 ? winner : winner % 2)
        if let e = firstExisting(["won\(t)", "taken\(t)"], in: c) { return e }
        return firstExisting(["won"], in: c) ?? .seatAvatar(winner)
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
