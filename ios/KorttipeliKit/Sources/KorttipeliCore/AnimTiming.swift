import Foundation

/// Yhteinen animaatioiden kestoarvio: peili tiedostolle shared/protocol/src/animTiming.ts (docs/animaatiojono.md luku 5).
/// Testivektorit: Tests/KorttipeliCoreTests/Fixtures/anim-timing.json (identtinen kopio shared/protocol/test/fixtures/-tiedostosta).
/// Kaikki ajat millisekunteina. Muutettaessa lukuja päivitä TS-tiedosto ja vektorit samassa muutoksessa.
public enum AnimTiming {
    public static let flightMs = 520
    public static let ownPlayMs = 480
    public static let cardGapMs = 70
    public static let multiPlayGapMs = 120
    public static let stepGapMs = 120
    public static let showInMs = 260
    public static let showHoldMs = 450
    public static let showOutMs = 420
    public static let showScale = 1.4
    public static let trickPauseMs = 650
    public static let collectMs = 450
    public static let revealShowMs = 900
    public static let revealPauseMs = 250
    /// Seiskanvaihdon pakan sekoitus kokoamisen jälkeen.
    public static let shuffleMs = 300
    public static let dealGapMs = 40
    public static let catchUpFactor = 0.5
    public static let catchUpMinFlightMs = 120
    public static let maxBacklogSteps = 12
    public static let maxStepMs = 9000

    public enum Burn {
        public static let showMs = 1400
        public static let gatherMs = 350
        public static let gatherGapMs = 25
        public static let flipMs = 250
        public static let slideMs = 450
    }

    public enum Reduced {
        public static let flightMs = 120
        public static let showHoldMs = 450
        public static let burnShowMs = 700
        public static let burnFadeMs = 200
    }

    /// Tapahtumatyypit, joilla on oma kesto `estimateStepMs`issä (tuntematon tyyppi = 600 ms).
    public static let timedEventTypes: Set<String> = [
        "play", "seven", "trail", "burn", "draw", "drawCount", "lappuPenalty", "takeTrump", "dealHand", "hand", "exchange",
        "newDeal", "newRound", "build", "buildIncrease", "sweepRest", "give", "giveCard", "take", "takeCard",
        "pickUp", "reveal", "trickWon", "trick", "capture", "reshuffle", "deadPile", "out", "starter", "swap", "deal", "dealMore",
        "redeal", "kittyReveal", "kittyTaken", "bury", "throwFailed", "handResult", "newHand",
    ]

    /// Tapahtumat ilman omaa animaatiokestoa: 0 ms.
    public static let zeroEventTypes: Set<String> = [
        "drawn", "ready", "finish", "accept", "challenge", "pass", "ask", "answer", "declare", "win", "gameOver", "gameEnd",
        "dealScore", "roundScore", "decision", "chip", "continue", "reverse", "rest", "pledge", "lappu", "aceEnd", "trump",
        "voidDeal", "redKingRejected", "lonePlayer", "close", "mokki", "kittyCards",
    ]

    private static let unknownEventMs = 600
    private static let deadPileMs = 700
    private static let outMs = 400
    private static let starterMs = 1000
    private static let swapMs = 600
    private static let maxDealRounds = 13
    private static let pickUpMaxCards = 12
    /// Tractor: pohjakorttien lennot, uuden jaon ilmestyminen, ilmoitukset ja jaon tuloksen lukuaika.
    private static let maxKittyFlights = 8
    public static let newHandMs = 1500
    private static let noticeMs = 2500
    private static let handResultMs = 6000

    private static func cards(_ ev: JSONValue) -> [String] {
        if let a = ev["cards"]?.arrayValue { return a.compactMap(\.stringValue) }
        if let c = ev["card"]?.stringValue { return [c] }
        return []
    }

    private static func count(_ ev: JSONValue, fallback: Int) -> Int {
        let c = cards(ev)
        if !c.isEmpty { return c.count }
        return ev["count"]?.intValue ?? fallback
    }

    private static func flights(_ k: Int) -> Int { k <= 0 ? 0 : flightMs + (k - 1) * cardGapMs }

    private static func showcase(_ k: Int) -> Int {
        k <= 0 ? 0 : showInMs + showHoldMs + showOutMs + (k - 1) * multiPlayGapMs
    }

    private static func capture(_ ev: JSONValue) -> Int {
        let take = ev["take"]?.arrayValue?.count ?? 0
        let g = ev["captureGroups"]?.arrayValue?.count ?? 0
        let groups = g > 0 ? g : (take > 0 ? 1 : 0)
        let phase = min(480, max(360, 2680 / max(3, groups + 2)))
        return phase * (groups + 1) + 100 + phase
    }

    /// Vaiheen (yhden palvelimen siirron tapahtumat) kesto pisimmän katsojan näkökulmasta (vastustajan showcase), normaali liike.
    /// Tapahtumien kestot summataan, loppuun lisätään `stepGapMs`, ja summa rajataan `maxStepMs`iin.
    public static func estimateStepMs(_ events: [JSONValue], game: String, numPlayers: Int) -> Int {
        let hasAccept = events.contains { $0["type"]?.stringValue == "accept" }
        var revealed: [Int: Set<String>] = [:]
        var sum = 0
        for ev in events {
            let type = ev["type"]?.stringValue ?? ""
            let p = ev["player"]?.intValue
            switch type {
            case "play", "seven", "trail":
                var cs = cards(ev)
                if !cs.isEmpty, let p {
                    if let done = revealed[p] { cs = cs.filter { !done.contains($0) } }
                    sum += showcase(cs.count)
                } else {
                    sum += showcase(max(1, ev["count"]?.intValue ?? 1))
                }
            case "burn":
                if game == "ramina" { break }
                sum += Burn.showMs + Burn.gatherMs + (hasAccept ? 0 : Burn.flipMs) + Burn.slideMs
            case "draw", "drawCount", "lappuPenalty", "takeTrump", "dealHand", "hand", "exchange", "give", "giveCard",
                 "take", "takeCard", "build", "buildIncrease", "sweepRest":
                sum += flights(count(ev, fallback: 1))
            case "newDeal", "newRound":
                sum += flights(ev["table"]?.arrayValue?.count ?? 0)
            case "deal", "dealMore":
                sum += flightMs + maxDealRounds * max(1, numPlayers) * dealGapMs
            case "pickUp":
                sum += flightMs + min(count(ev, fallback: 0), pickUpMaxCards) * cardGapMs
            case "reveal":
                if ev["fromDeck"]?.boolValue == true || ev["hidden"]?.boolValue == true {
                    sum += flightMs + revealPauseMs
                    if let p { revealed[p, default: []].formUnion(cards(ev)) }
                } else {
                    sum += revealShowMs
                }
            case "trickWon", "trick":
                sum += trickPauseMs + collectMs + cardGapMs * (max(1, cards(ev).count) - 1)
            case "capture":
                sum += capture(ev)
            case "reshuffle":
                sum += Burn.gatherMs + Burn.flipMs + Burn.slideMs + shuffleMs
            case "deadPile": sum += deadPileMs
            case "out": sum += outMs
            case "kittyTaken", "bury": sum += flights(min(count(ev, fallback: 8), maxKittyFlights))
            case "kittyReveal", "throwFailed": sum += noticeMs
            case "redeal", "newHand": sum += newHandMs
            case "handResult": sum += handResultMs
            case "starter": sum += starterMs
            case "swap": sum += swapMs
            default:
                if !zeroEventTypes.contains(type) { sum += unknownEventMs }
            }
        }
        return min(maxStepMs, sum + stepGapMs)
    }
}
