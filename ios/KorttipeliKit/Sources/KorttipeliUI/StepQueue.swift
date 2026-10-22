import Foundation
import KorttipeliCore

/// Animaatiojono (docs/animaatiojono.md luku 3): palvelimen yksi siirto = yksi vaihe. Asiakas näyttää vaiheen kerrallaan, ja
/// näytetty tila etenee vasta kun edellinen vaihe on kokonaan valmis. Puhdasta logiikkaa ilman SwiftUI:ta ja kelloa
/// (aika annetaan parametrina), jotta jonon käytös on yksikkötestattavissa.

/// Yksi palvelimen siirto: saman `seq`:n tapahtumat (0–n) ja niitä seuraava näkymä.
struct Step: Equatable, Sendable {
    enum Kind: Equatable, Sendable {
        case move
        /// Pelin aloitusjako (pöydän ensimmäinen näkymä `seq` 0:ssa tai uusinta): ei tapahtumia, kortit jaetaan pakasta.
        case initialDeal
    }

    var seq: Int
    var events: [JSONValue]
    var view: ClientView
    var turn: TurnInfo
    var kind: Kind = .move
}

/// Saapuvan `game.view`n luokitus (3.2).
enum StepClass: Equatable, Sendable {
    /// `seq == latest + 1`: uusi vaihe jonoon.
    case enqueue
    /// `seq == latest`: sama tila uudelleen (resync, vuorotiedon päivitys); ei animaatiota.
    case replace
    /// Aukko, vanha seq, ensimmäinen näkymä tai uusinta: pikakelaus. `deal` = sen jälkeen aloitusjakovaihe.
    case fastForward(deal: Bool)
}

enum BacklogMode: Equatable, Sendable {
    case normal
    /// Kiritila: kestot × `AnimTiming.catchUpFactor`.
    case catchUp
    case fastForward
}

struct StepQueue: Equatable, Sendable {
    /// Viimeisin vastaanotettu vaihe: vain siirron lähetykseen (`seq`). Sitä ei renderöidä, ennen kuin jono saavuttaa sen.
    private(set) var latest: Step?
    /// Viimeinen vaihe, jonka animaatio on valmis; pöytä renderöidään tästä levossa.
    private(set) var displayed: Step?
    /// Vaihe, jonka aikajana on käynnissä.
    private(set) var current: Step?
    private(set) var inbox: [Step] = []
    private(set) var pendingEvents: [Int: [JSONValue]] = [:]
    /// Käynnissä olevan vaiheen alkuhetki ja nopeuskerroin (1 = normaali, `catchUpFactor` = kiritila).
    private(set) var startedAt: Date?
    private(set) var speed: Double = 1
    /// Kasvaa jokaisella vaiheen aloituksella (näkymän ajon tunniste).
    private(set) var startToken = 0
    /// Kasvaa jokaisella pikakelauksella; ohitettujen vaiheiden tapahtumat ovat `skippedEvents`issä (äänetön kirjanpito).
    private(set) var fastForwardToken = 0
    private(set) var skippedEvents: [JSONValue] = []

    init() {}

    var isIdle: Bool { current == nil && inbox.isEmpty }
    /// Syöteportti (3.5): jono levossa ja näytetty tila on uusin.
    var seesLatest: Bool { isIdle && latest != nil && displayed?.seq == latest?.seq }

    // MARK: Puhtaat säännöt

    /// 3.2: luokitus. `latest` = viimeisimmän vastaanotetun näkymän seq (nil = ei vielä näkymää).
    static func classify(seq: Int, latest: Int?) -> StepClass {
        guard let latest else { return .fastForward(deal: seq == 0) }
        if seq == 0 && latest > 0 { return .fastForward(deal: true) }
        if seq == latest + 1 { return .enqueue }
        if seq == latest { return .replace }
        return .fastForward(deal: false)
    }

    /// 3.8: ruuhkatila inboxin pituudesta ja arvioidusta kestosta.
    static func backlogMode(inboxCount: Int, estimatedMs: Int) -> BacklogMode {
        if inboxCount >= AnimTiming.maxBacklogSteps { return .fastForward }
        if inboxCount >= 3 || estimatedMs > 6000 { return .catchUp }
        return .normal
    }

    // MARK: Tilan päivitys

    mutating func receiveEvents(seq: Int, events: [JSONValue]) {
        if let l = latest?.seq, seq <= l { return }
        pendingEvents[seq, default: []].append(contentsOf: events)
    }

    @discardableResult
    mutating func receiveView(seq: Int, view: ClientView, turn: TurnInfo) -> StepClass {
        let kind = Self.classify(seq: seq, latest: latest?.seq)
        let step = Step(seq: seq, events: pendingEvents[seq] ?? [], view: view, turn: turn)
        switch kind {
        case .enqueue:
            latest = step
            inbox.append(step)
            pendingEvents = pendingEvents.filter { $0.key > seq }
            if Self.backlogMode(inboxCount: inbox.count, estimatedMs: 0) == .fastForward { fastForward(deal: false) }
        case .replace:
            latest?.view = view
            latest?.turn = turn
            if displayed?.seq == seq { displayed?.view = view; displayed?.turn = turn }
            if current?.seq == seq { current?.view = view; current?.turn = turn }
            for i in inbox.indices where inbox[i].seq == seq { inbox[i].view = view; inbox[i].turn = turn }
            pendingEvents = pendingEvents.filter { $0.key > seq }
        case .fastForward(let deal):
            let newest = Step(seq: seq, events: [], view: view, turn: turn)
            latest = newest
            fastForward(deal: deal)
        }
        return kind
    }

    /// Käynnistää seuraavan vaiheen, jos mitään ei ole käynnissä. Palauttaa aloitetun vaiheen.
    @discardableResult
    mutating func startNext(now: Date) -> Step? {
        guard current == nil, !inbox.isEmpty else { return nil }
        let estimate = inbox.reduce(0) { sum, s in
            sum + AnimTiming.estimateStepMs(s.events, game: s.view.base.game, numPlayers: s.view.base.numPlayers)
        }
        let mode = Self.backlogMode(inboxCount: inbox.count, estimatedMs: estimate)
        if mode == .fastForward {
            fastForward(deal: false)
            return nil
        }
        speed = mode == .catchUp ? AnimTiming.catchUpFactor : 1
        current = inbox.removeFirst()
        startedAt = now
        startToken += 1
        return current
    }

    /// Käynnissä oleva vaihe on valmis: se on nyt näytetty vaihe.
    mutating func finish() {
        guard let c = current else { return }
        displayed = c
        current = nil
        startedAt = nil
    }

    /// 3.7: pikakelaus. Jono, inbox ja puskurit tyhjennetään ja `displayed = latest` (aloitusjaossa vaihe jää jonoon).
    mutating func fastForward(deal: Bool) {
        skippedEvents = Self.eventsOf(current: current, inbox: inbox, pending: pendingEvents)
        inbox = []
        pendingEvents = [:]
        current = nil
        startedAt = nil
        fastForwardToken += 1
        guard var latest else { return }
        if deal {
            latest.kind = .initialDeal
            latest.events = []
            self.latest = latest
            displayed = nil
            inbox = [latest]
        } else {
            displayed = latest
        }
    }

    /// Taustalta paluu: jos inboxissa on yli yksi vaihe, kurotaan kiinni pikakelauksella.
    mutating func fastForwardIfBacklogged() {
        if inbox.count > 1 { fastForward(deal: false) }
    }

    private static func eventsOf(current: Step?, inbox: [Step], pending: [Int: [JSONValue]]) -> [JSONValue] {
        (current?.events ?? []) + inbox.flatMap(\.events) + pending.sorted { $0.key < $1.key }.flatMap(\.value)
    }
}
