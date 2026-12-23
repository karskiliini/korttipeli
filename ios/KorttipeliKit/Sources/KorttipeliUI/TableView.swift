import SwiftUI
import KorttipeliCore

struct TableActions {
    var move: (LabeledMove) -> Void = { _ in }
    var chat: (String) -> Void = { _ in }
    var rematch: () -> Void = {}
    /// Poistu pöydästä (tulosikkunan Poistu-painike).
    var leave: () -> Void = {}
    var start: () -> Void = {}
    var addBot: () -> Void = {}
    var back: () -> Void = {}
    /// Oma käyttäjätunnus: omille viesteille ei ilmianto-/estovalikkoa.
    var selfId: String?
    var report: (ChatMessage, ReportReason) -> Void = { _, _ in }
    var block: (UserSummary) -> Void = { _ in }
    var muteSpectator: (_ userId: String, _ muted: Bool) -> Void = { _, _ in }
    var banSpectator: (_ userId: String) -> Void = { _ in }
    /// Yrittää laitonta siirtoa palvelimella: true = palvelin kertoi estävän säännön (hylkäysanimaatio; popup näytetään ulkopuolella).
    var explain: ([Card]) async -> Bool = { _ in false }
    /// Lähettää kootun siirron, jota ei ehkä ole `legalMoves`-otoksessa (Tractor): true = palvelin hylkäsi sen säännön vuoksi.
    var attempt: (JSONValue) async -> Bool = { _ in false }
    /// Animaatiojono: näkymä ilmoittaa, että vaihe `seq` on valmis (jono etenee ja käynnistää seuraavan).
    var finishStep: (_ seq: Int) -> Void = { _ in }
    /// Jono on levossa mutta inboxissa on vaiheita (näkymä avattiin myöhemmin): käynnistä seuraava.
    var startStepIfIdle: () -> Void = {}
    /// Taustalta paluu: jos inboxissa on yli yksi vaihe, kurotaan kiinni pikakelauksella (3.7).
    var fastForwardIfBacklogged: () -> Void = {}
    /// DEBUG: käsi vs. palvelin -tarkistus levossa (3.11).
    var devCheck: (_ seq: Int, _ hand: [String]) -> Void = { _, _ in }
}

/// Geneerinen pöytänäkymä kaikille peleille: soikea huopa, paikat kehällä, pinot keskellä,
/// oma käsi alhaalla viuhkana, siirtopalkki, loki ja chat.
struct TableView: View {
    let session: TableSession
    /// Pelin oletus lyöntipakan tutkimiselle (`GameInfo.pileInspectDefault`), kun pöydän asetus puuttuu.
    var pileInspectDefault = false
    var actions = TableActions()

    @AppStorage(CardIndex.storageKey) private var finnishIndex = false
    @AppStorage(DimPreference.storageKey) private var dimUnplayable = true
    @State private var selected: Set<Int> = []
    /// Valitut omat avoimet pöytäkortit (indeksit pöytäpinon näkyviin kortteihin).
    @State private var selectedTable: Set<Int> = []
    /// Valepaska: valittu ilmoitettava arvo (1–13), jota "Lyö"-painike käyttää.
    @State private var chosenClaim: Int?
    @State private var showResult = true
    @State private var showBurnHistory = false
    /// Kasino/laistokasino: jakojen pisteyhteenvedot ja näytetäänkö jaon lopun yhteenveto.
    @State private var dealHistory: [DealSummary] = []
    @State private var showDealSummary = false
    /// Pidättää tulosikkunan hetken, kun peli päättyy katsottaessa, jotta voitto/häviö-reaktiot ehtivät näkyä himmentämättöminä.
    @State private var resultHeld = false
    @State private var resultDelayTask: Task<Void, Never>?
    @Environment(\.kpReduceMotion) private var reduceMotion
    @State private var panelOpen = false
    @State private var containerWidth: CGFloat = 390
    @State private var chatText = ""
    @State private var reportTarget: ChatMessage?
    @State private var blockTarget: UserSummary?
    @State private var banTarget: UserSummary?
    @State private var reactions: [Int: AvatarReaction] = [:]
    @State private var reactionTokens = ReactionTokens()
    @State private var reactionTask: Task<Void, Never>?
    @State private var rejection: RedKingRejection?
    @State private var rejectionTask: Task<Void, Never>?
    /// Sääntöselityksen hylkäämä käsikortti ja juokseva numero (ravistusanimaation käynnistin).
    @State private var ruleShake: (card: Card, n: Int)?
    @Namespace private var cardNS
    /// Aktiiviset lentoerät (kortit lentävät lähteestä kohteeseen) ja juokseva erätunniste.
    @State private var flightBatches: [FlightBatch] = []
    /// Käynnissä olevan vaiheen aikajana, alkuhetki ja kehyksen aika (sekunteja vaiheen alusta; päivittyy aikajanan rajoilla).
    @State private var timeline: StepTimeline?
    @State private var stepStart = Date()
    @State private var frameT = 0.0
    @State private var stepTask: Task<Void, Never>?
    @Environment(\.scenePhase) private var scenePhase
    @State private var resultReactionPending = false
    /// Valittu (esikatseltava) ottokombinaatio.
    @State private var previewIndex: Int?
    /// Lennot, jotka ovat jo laskeutuneet (kohdekortit piilotetaan laskeutumiseen asti).
    @State private var landedFlights: Set<String> = []
    /// Hiiren alla oleva käsikortti (macOS/iPad-osoitin): näyttää ottovaihtoehdot heti ilman valintaa.
    @State private var hoverIndex: Int?
    /// Liukuvalinta: liukuman aloituskortti ja tähän asti pyyhkäisty valinta (korostus); nil = ei liukumaa.
    @State private var swipeStart: Int?
    @State private var swipeSel: Set<Int> = []
    @State private var hoverClearTask: Task<Void, Never>?
    /// Kasino/laisto: pöydän tyhjennyksen näkyvä Mökki!-maininta.
    @State private var sweepToken: Int?
    @State private var sweepCounter = 0
    @State private var sweepTask: Task<Void, Never>?
    /// Risti-seiska: ässän arvon valinnan ilmoitus (`aceEnd`-tapahtuma) hetkeksi pöydälle.
    @State private var aceNotice: (n: Int, text: String)?
    @State private var aceNoticeTask: Task<Void, Never>?
    /// Kasino/laisto: mökkien merkkikortit ottopakoissa ja jaon mökit (oletusotto).
    @State private var mokkiMarks = MokkiMarks()
    @State private var mokkiTask: Task<Void, Never>?
    /// Paskahousun pakasta/piilosta paljastettu kortti, joka ei käynyt: edellinen pino pysyy näkyvissä nostolennon alkuun.
    @State private var revealHold: RevealHold?
    @State private var revealHoldTask: Task<Void, Never>?
    /// Tikin/oton lähtöpinot: edellinen sisältö pysyy näkyvissä, kunnes kunkin kortin lento alkaa (`TrickHold`).
    @State private var heldPiles: [String: [Card]] = [:]
    @State private var heldTokens: [String: Set<Int>] = [:]
    @State private var holdCounter = 0
    @State private var dealSummaryTask: Task<Void, Never>?
    /// Lyöjätieto heitettyjen korttien asetteluun ja joukkueiden ottopinojen kiinteät omistajat (ensimmäisen oton ottaja).
    @State private var playLedger = PlayLedger()
    @State private var pileOwners = TeamPileOwners()
    /// Risti-seiska: käden maaryhmien järjestys (pelkkä näkymäasetus) ja meneillään oleva ryhmän veto.
    @State private var handSuitOrder = HandGroups.defaultSuitOrder
    @State private var groupDrag: GroupDrag?
    /// Lyöntipakan viuhka: auki oleva pino (`open` false = sulkeutumassa).
    @State private var inspect: (pileID: String, open: Bool)?
    @State private var inspectTask: Task<Void, Never>?
    /// Tractor: aloittaja katsoo hautaamiaan pohjakortteja.
    @State private var kittyPeek = false

    /// Näytetty näkymä: käynnissä olevan vaiheen näkymä (kun sen aikajana on valmis), muuten viimeisin valmis vaihe (animaatiojono.md 3.3).
    private var shown: ClientView? {
        if let cur = session.queue.current, timeline?.token == session.queue.startToken { return cur.view }
        return session.shownView
    }
    private var base: BaseView? { shown?.base }
    private var moves: [LabeledMove] { shown?.legalMoves ?? [] }
    /// Aikajanan kehyksen aika (0, jos vaihetta ei ole käynnissä).
    private var activeTimeline: StepTimeline? { session.queue.current != nil ? timeline : nil }
    private var isSpectator: Bool { session.spectating || base?.viewer == .spectator || (session.mySeat == nil && base != nil) }
    private var mySeat: Int? {
        if let v = base?.viewer, case .seat(let i) = v { return i }
        return isSpectator ? nil : session.mySeat
    }
    private var hand: [Card] {
        guard let base, let s = mySeat, s < base.players.count else { return [] }
        // Lähtemättömät kortit pysyvät kädessä lentoonsa asti (kortit eivät katoa kädestä ennen lentoa).
        let departing = activeTimeline.map { FrameComposer.handDeparting(timeline: $0, mySeat: mySeat, t: frameT) } ?? []
        if gameType == "tractor" {
            // Kaksi pakkaa: lähtevä kortti säilyttää paikkansa edellisessä kädessä, vaikka samanlainen jäisi käteen.
            let prev = session.queue.displayed?.view.base
            return HandOrder.merged(next: base.players[s].handCards, departing: departing,
                                    prev: prev.flatMap { s < $0.players.count ? $0.players[s].handCards : nil } ?? [])
        }
        let cards = base.players[s].handCards + departing.filter { c in !base.players[s].handCards.contains(c) }
        if gameType == "ristiseiska" {
            return HandGroups.sorted(cards, suitOrder: groupDrag?.tentative ?? handSuitOrder, aceHigh: base.aceEnd == "high")
        }
        return HandOrder.sorted(cards, game: gameType, config: session.table?.variantConfig ?? [:])
    }
    private var isTractor: Bool { gameType == "tractor" }
    private var tractor: TractorState? { isTractor ? TractorState(raw: shown?.raw) : nil }
    /// Tikki pelaajittain; tikin keräyksen ajan edellinen tikki, kunnes kortit lähtevät.
    private var tractorPlays: [TractorPlay] {
        let prev = TractorState(raw: session.queue.displayed?.view.raw)?.trickPlays ?? []
        return TractorTrick.displayed(prev: prev, next: tractor?.trickPlays ?? [], events: session.queue.current?.events ?? [],
                                      timeline: activeTimeline, t: frameT)
    }
    /// Pohjakortit keskellä: jaon lopussa kaikille, muuten vain aloittajan pyynnöstä (muille palvelin ei lähetä kortteja).
    private var tractorKitty: [Card] {
        guard let s = tractor, s.stage == .handOver || kittyPeek, tractorPlays.isEmpty || kittyPeek else { return [] }
        return base?.piles.first { $0.id == "kitty" }?.visibleCards ?? []
    }
    private var pileInspectEnabled: Bool { session.table?.pileInspect ?? pileInspectDefault }
    private var pileInspectControl: PileInspectControl {
        PileInspectControl(enabled: pileInspectEnabled) { id, open in setInspect(id, open: open) }
    }

    private func setInspect(_ id: String, open: Bool) {
        inspectTask?.cancel()
        if open {
            inspect = (id, true)
        } else if inspect?.pileID == id {
            inspect = (id, false)
            inspectTask = Task {
                try? await Task.sleep(for: .milliseconds(reduceMotion ? 30 : 380))
                if !Task.isCancelled { inspect = nil }
            }
        }
    }
    /// Uusi peli -nappi: päättyneen pelin jälkeen istuvalle pelaajalle.
    private var canRematch: Bool { !isSpectator && mySeat != nil && session.result != nil && session.table?.status == .finished }

    private var myTurn: Bool { !isSpectator && session.isMyTurn && base?.phase != "finished" }
    /// Oma vuoro tai vuoron ulkopuolinen epäily (Valetta!): siirtopainikkeet näkyvät.
    private var canAct: Bool { !isSpectator && session.canAct && base?.phase != "finished" }
    private var mainPileCards: [Card] { base?.piles.first { $0.id == "pile" }?.visibleCards ?? [] }
    private var selectedCards: [Card] { selected.sorted().compactMap { $0 < hand.count ? hand[$0] : nil } }
    private var myTablePile: PileView? {
        guard let s = mySeat else { return nil }
        return base?.piles.first { $0.id == "table-\(s)" }
    }
    private var selectedTableCards: [Card] { MoveSelection.selectedTableCards(selectedTable, pile: myTablePile?.visibleCards ?? []) }
    /// Pöytäkortit ovat valittavissa omalla vuorolla, kun jokin pöytäkorttisiirto on laillinen.
    private var tablePick: TablePick? {
        guard myTurn, let pile = myTablePile else { return nil }
        let playable = MoveSelection.playableTableCards(moves)
        guard !playable.isEmpty else { return nil }
        return TablePick(pileID: pile.id, playable: playable, selected: selectedTable,
                         toggle: { i in if selectedTable.contains(i) { selectedTable.remove(i) } else { selectedTable.insert(i) } },
                         quickPlay: { card in if let m = MoveSelection.quickTableMove(for: card, in: moves) { play(m) } })
    }
    private var gameType: String { session.table?.gameType ?? base?.game ?? "" }
    /// Kasino/laistokasino: valitulla käsikortilla useita ottokombinaatioita -> valintanapit pöydän päällä.
    private var captureOptions: [CaptureOption] {
        guard myTurn, CaptureChoice.supports(game: gameType), selectedTable.isEmpty, let card = optionCard else { return [] }
        let o = CaptureChoice.options(for: card, in: moves)
        return CaptureChoice.isActive(o, hasTrail: CaptureChoice.trailMove(for: card, in: moves) != nil) ? o : []
    }
    private var optionCard: Card? {
        CaptureChoice.optionCard(selected: selectedCards, hovered: hoverIndex.flatMap { $0 < hand.count ? hand[$0] : nil })
    }
    private var previewOption: CaptureOption? {
        let o = captureOptions
        return previewIndex.flatMap { $0 < o.count ? o[$0] : nil }
    }
    private var highlightOption: CaptureOption? {
        previewOption ?? (captureOptions.count == 1 ? captureOptions[0] : nil)
    }
    private var automaticCapture: LabeledMove? {
        guard myTurn, CaptureChoice.supports(game: gameType), selectedCards.count == 1, let card = selectedCards.first else { return nil }
        return CaptureChoice.automaticMove(for: card, in: moves)
    }
    private var seats: [SeatDisplay] {
        // Pöytä-/piilokorttien määrät näkyvät jo keskialueen pinoissa: jätetään ne pois paikkakorteista (tilaa).
        let hasSeatPiles = base?.piles.contains { $0.id.hasPrefix("table-") } ?? false
        let all = SeatDisplay.make(table: session.table, base: base, activeSeats: session.turn.activeSeats.isEmpty ? (base?.activePlayers ?? []) : session.turn.effectiveTurnSeats,
                         mySeat: mySeat, playing: base?.phase != "finished" && session.table?.status != .waiting)
        // Vastustajan viuhka kasvaa vasta, kun kortit ovat laskeutuneet (F17).
        let pending = arrivals.pendingSeats
        let departing = activeTimeline.map { FrameComposer.seatDeparting(timeline: $0, mySeat: mySeat, t: frameT) } ?? [:]
        return all.map {
            var d = $0
            if hasSeatPiles { d.infoLines = [] }
            d.handCount = max(0, d.handCount - (pending[d.index] ?? 0) + (departing[d.index] ?? 0))
            return d
        }
    }
    /// Risti-seiska, antopeli: antamisen merkki näytetystä näkymästä (nil, kun kenenkään ei tarvitse antaa korttia).
    private var giveSign: GiveSign? { GiveSignLogic.sign(base: base, mySeat: mySeat) }
    /// Antajan omat kortit korostuvat vain, kun hän voi antaa.
    private var giveHighlight: Bool { giveSign?.role == .giver && canAct }
    private func seatName(_ i: Int) -> String { seats.first { $0.index == i }?.name ?? String(localized: "Paikka \(i + 1)", bundle: .module) }

    // Näkymän muuntimet on jaettu osiin: yhtenä ketjuna CI:n Swift-kääntäjä ei ehdi tarkistaa tyyppejä.
    private var layout: some View {
        VStack(spacing: 6) {
            statusLine
            if let t = tractor { TractorPanel(state: t, name: seatName) }
            felt.frame(minHeight: 230)
            if session.table?.status == .waiting { waitingControls }
            if let t = tractor { tractorBar(t) } else { moveBar }
            if let gs = giveSign {
                GiveHintView(text: GiveSignLogic.hint(gs, name: seatName), role: gs.role)
            }
            if isTractor { tractorHand } else { handView }
            panel
        }
        .padding(.horizontal, 8).padding(.bottom, 6)
        .background(GeometryReader { g in
            Color.clear
                .onAppear { containerWidth = g.size.width }
                .onChange(of: g.size.width) { _, w in containerWidth = w }
        })
        .animation(.snappy(duration: 0.35).unless(reduceMotion), value: session.seq)
        .animation(.snappy(duration: 0.25).unless(reduceMotion), value: selected)
        .animation(.snappy(duration: 0.25).unless(reduceMotion), value: selectedTable)
        .environment(\.tablePick, tablePick)
        .environment(\.pileTaps, pileTaps)
        .environment(\.pileInspect, pileInspectControl)
    }

    private var trackedLayout: some View {
        layout
        .onAppear {
            if let base { playLedger.observe(piles: base.piles) }
            if let cur = session.queue.current, timeline == nil { runStep(cur) } else { actions.startStepIfIdle() }
        }
        .onChange(of: session.queue.startToken) { _, _ in
            if let cur = session.queue.current { runStep(cur) }
        }
        .onChange(of: session.queue.fastForwardToken) { _, _ in fastForwarded() }
        .onChange(of: scenePhase) { _, phase in if phase == .active { actions.fastForwardIfBacklogged() } }
        .onChange(of: session.queue.isIdle) { _, idle in
            if idle, resultReactionPending, let r = session.result { resultReactionPending = false; react(ReactionMapper.reactions(result: r)) }
            scheduleResultAfterAnimations()
        }
        .onDisappear { stepTask?.cancel() }
        .environment(\.redKingReveal, redKingReveal)
        .onChange(of: session.seq) { _, _ in selected = []; selectedTable = []; previewIndex = nil; kittyPeek = false }
        .onChange(of: selected) { _, _ in previewIndex = nil }
        .onChange(of: hoverIndex) { _, _ in previewIndex = nil }
    }

    private var animatedLayout: some View {
        trackedLayout
        .overlayPreferenceValue(FlightAnchorKey.self) { anchors in
            FlightOverlay(batches: flightBatches, anchors: anchors, mySeat: mySeat, finnishIndex: finnishIndex,
                          landingDegrees: { card, pileID in landingDegrees(card, pileID) }) { b, f in
                // Luovutus: kohde tulee näkyviin ilman animaatiota samalla, kun kopio vielä näkyy (animaatiojono.md 3.4).
                var tx = Transaction(animation: nil)
                tx.disablesAnimations = true
                withTransaction(tx) { _ = landedFlights.insert(HiddenArrivals.landedKey(b, f)) }
            }
        }
        .overlayPreferenceValue(FlightAnchorKey.self) { anchors in
            GeometryReader { geo in
                if let ins = inspect, pileInspectEnabled, let pile = base?.piles.first(where: { $0.id == ins.pileID }).map({ playLedger.resolved($0) }),
                   let pr = anchors["pile:\(ins.pileID)"].map({ geo[$0] }), let c = anchors["center"].map({ geo[$0] }) {
                    let area = CGRect(x: 8, y: c.minY, width: geo.size.width - 16, height: c.height)
                    PileFanOverlay(cards: TrickHold.displayed(pile, held: heldPiles[pile.id]).visibleCards, origin: CGPoint(x: pr.midX, y: pr.midY), area: area,
                                   cardWidth: min(TableLayout.cardWidth(forTable: c.size), 64), open: ins.open, finnishIndex: finnishIndex)
                        .id(ins.pileID)
                }
            }
        }
        .overlayPreferenceValue(FlightAnchorKey.self) { anchors in
            // "Kaato!" piirretään lentokerroksen päälle, ettei lentävä kortti peitä tekstiä.
            GeometryReader { geo in
                if let tl = activeTimeline {
                    if let plan = FrameComposer.spritePlan(timeline: tl, t: frameT),
                       let pr = anchors["pile:\(plan.pileID)"].map({ geo[$0] }), let c = anchors["center"].map({ geo[$0] }) {
                        let cw = min(TableLayout.cardWidth(forTable: c.size), 64)
                        BurnStackView(plan: plan, start: stepStart, pile: pr, cardWidth: cw,
                                      exit: FlightAnchors.discardPile(center: c, canvas: geo.size, cardWidth: cw), finnishIndex: finnishIndex)
                            .id("\(tl.token)-\(plan.showAt)-sprite")
                    }
                    if let plan = FrameComposer.bannerPlan(timeline: tl, t: frameT) {
                        let r = anchors["center"].map { geo[$0] } ?? CGRect(origin: .zero, size: geo.size)
                        BurnBanner(subtitle: plan.claimLabel.flatMap(Int.init).map { CardIndex.rankText(rank: $0, finnish: finnishIndex) })
                            .id("\(tl.token)-\(plan.showAt)").position(x: r.midX, y: r.midY)
                    }
                }
                if let notice = aceNotice {
                    let r = anchors["center"].map { geo[$0] } ?? CGRect(origin: .zero, size: geo.size)
                    Text(notice.text)
                        .font(.callout.weight(.bold)).foregroundStyle(Color(hex: 0xFFD54F))
                        .multilineTextAlignment(.center)
                        .padding(.horizontal, 14).padding(.vertical, 6)
                        .background(Color.black.opacity(0.75), in: Capsule())
                        .id(notice.n).transition(.opacity)
                        .position(x: r.midX, y: r.minY + 12)
                        .accessibilityIdentifier("aceNotice")
                }
                if let token = sweepToken {
                    let r = anchors["center"].map { geo[$0] } ?? CGRect(origin: .zero, size: geo.size)
                    SweepBanner().id(token).position(x: r.midX, y: r.midY)
                }
            }
            .allowsHitTesting(false)
        }
    }

    private var layoutWithResults: some View {
        animatedLayout
        .onChange(of: session.result) { _, r in
            if let r {
                dealSummaryTask?.cancel()
                showDealSummary = false
                if session.queue.isIdle { react(ReactionMapper.reactions(result: r)) } else { resultReactionPending = true }
                resultHeld = true
                Task { await Task.yield(); scheduleResultAfterAnimations() }
            } else {
                resultDelayTask?.cancel()
                resultHeld = false
                resultReactionPending = false
            }
        }
        .onChange(of: flightBatches.isEmpty) { _, _ in scheduleResultAfterAnimations() }
        .onChange(of: revealHold == nil) { _, _ in scheduleResultAfterAnimations() }
        .overlay { if let r = session.result, showResult, !resultHeld { resultOverlay(r) } }
        .overlay {
            if showBurnHistory, let history = BurnHistoryDetails.from(details: session.result?.details) {
                burnHistoryOverlay(history)
            }
        }
        .overlay {
            if showDealSummary, session.result == nil, !dealHistory.isEmpty { dealSummaryOverlay }
        }
    }

    var body: some View {
        layoutWithResults
        #if DEBUG
        .task {
            // Simulaattoritarkistus: `-kpDemoReactions` laukaisee voitto/häviö-reaktion kaikille paikoille 3 s välein.
            guard ProcessInfo.processInfo.arguments.contains("-kpDemoReactions") else { return }
            var win = true
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(3))
                react(Dictionary(uniqueKeysWithValues: seats.map { ($0.index, win ? AvatarReaction.win : .lose) }))
                win.toggle()
            }
        }
        #endif
        // Kortin liike hoidetaan lentokerroksella (FlightOverlay), ei matchedGeometryEffectillä (ei kaksoisanimaatiota).
        .environment(\.cardMatchEnabled, false)
        .environment(\.hiddenArrivals, arrivals)
        .environment(\.throwContext, throwContext)
        .environment(\.captureHighlight, highlightOption.map { CaptureHighlight(preview: $0) })
        .environment(\.burnHighlight, activeTimeline.flatMap { FrameComposer.highlight(timeline: $0, t: frameT) })
    }

    /// Mökin merkkikortti kääntyy näkyviin vasta, kun oton lento on perillä.
    private func applyMokki(_ events: [JSONValue], delay: Double) {
        let partnership = session.table?.variantConfig["partnership"]?.boolValue ?? false
        mokkiTask?.cancel()
        if delay <= 0.05 || reduceMotion { mokkiMarks.apply(events: events, partnership: partnership); return }
        mokkiTask = Task {
            try? await Task.sleep(for: .seconds(delay))
            guard !Task.isCancelled else { return }
            mokkiMarks.apply(events: events, partnership: partnership)
        }
    }

    private func showAceNotice(_ text: String, delay: Double, seconds: Double = 2.6) {
        aceNoticeTask?.cancel()
        aceNoticeTask = Task {
            if delay > 0 { try? await Task.sleep(for: .seconds(delay)) }
            guard !Task.isCancelled else { return }
            withAnimation(.easeOut(duration: 0.2).unless(reduceMotion)) { aceNotice = ((aceNotice?.n ?? 0) + 1, text) }
            try? await Task.sleep(for: .seconds(seconds))
            if !Task.isCancelled { withAnimation(.easeOut(duration: 0.3).unless(reduceMotion)) { aceNotice = nil } }
        }
    }

    private func showSweep(delay: Double) {
        sweepCounter += 1
        let token = sweepCounter
        sweepTask?.cancel()
        sweepToken = nil
        sweepTask = Task {
            if delay > 0 { try? await Task.sleep(for: .seconds(delay)) }
            guard !Task.isCancelled else { return }
            sweepToken = token
            try? await Task.sleep(for: .seconds(1.6))
            guard !Task.isCancelled, sweepToken == token else { return }
            sweepToken = nil
        }
    }

    /// Pinon nosto napauttamalla pinoa, kun nosto on laillinen siirto (oma vuoro).
    private var pileTaps: [PileTap] {
        var taps: [PileTap] = []
        guard myTurn else { return taps }
        let countdown = AutoMoveCountdown.window(autoMoveAt: session.turn.autoMoveAt, arrival: session.autoMoveArrival)
            .map { PileCountdown(start: $0.start, end: $0.end) }
        if gameType == "paskahousu", let m = MoveSelection.pickUpMove(in: moves) {
            taps.append(PileTap(pileID: "pile", label: String(localized: "Nosta pino", bundle: .module), countdown: countdown) { play(m) })
        }
        // Nosto pakkaa napauttamalla: pakka korostuu, kun nosto on sallittu (nappi pois, VoiceOver-toiminto säilyy).
        if let m = MoveSelection.drawMove(in: moves), let deck = base?.piles.first(where: { DeckStack.isDeck($0) }) {
            taps.append(PileTap(pileID: deck.id, label: EngineText.label(m), countdown: countdown) { play(m) })
        }
        // Kokeile pakasta napauttamalla ottopakkaa (kaikki pelit, joilla on pakkasiirto).
        if let m = MoveSelection.tryDeckMove(in: moves),
           let deck = base?.piles.first(where: { DeckStack.isDeck($0) }) {
            taps.append(PileTap(pileID: deck.id, label: EngineText.label(m)) { play(m) })
        }
        return taps
    }

    /// Käynnistää jonosta vuorossa olevan vaiheen (animaatiojono.md 3.3): johtaa aikajanan, käynnistää sivuvaikutukset (reaktiot,
    /// ilmoitukset) aikajanan mukaan ja ajaa vaiheen loppuun asti. Seuraava vaihe alkaa vasta kun tämä on kokonaan valmis.
    private func runStep(_ step: Step) {
        stepTask?.cancel()
        let prev = session.queue.displayed?.view.base
        let next = step.view.base
        var seat: Int?
        if case .seat(let i) = next.viewer { seat = i } else if !isSpectator { seat = session.mySeat }
        var known: [String: [Card]] = [:]
        for p in prev?.piles ?? [] { known[p.id] = p.visibleCards }
        let newGame = step.kind == .initialDeal || prev.map { FlightPlanner.startsNewGame(prev: $0, next: next) } == true
        if newGame {
            pileOwners.reset()
            playLedger = PlayLedger()
            mokkiMarks.reset()
        }
        let fresh = step.events
        let evCtx = FlightContext(game: next.game, mySeat: seat, numPlayers: next.numPlayers, pileIDs: Set(next.piles.map(\.id)))
        if let r = RedKingRejection.latest(in: fresh) { showRejection(r) }
        playLedger.record(events: fresh, context: evCtx)
        pileOwners.record(events: fresh, context: evCtx)
        playLedger.observe(piles: next.piles)
        pileOwners.prune(piles: next.piles)

        var tl = StepTimeline.make(step: step, prev: prev, mySeat: seat, reduceMotion: reduceMotion, speed: session.queue.speed, known: known)
        tl.token = session.queue.startToken
        timeline = tl
        frameT = 0
        stepStart = Date()
        landedFlights = []
        heldPiles = [:]
        heldTokens = [:]
        revealHold = nil
        let batch = tl.flights.isEmpty ? nil : FlightBatch(id: tl.token, flights: tl.flights)
        flightBatches = batch.map { [$0] } ?? []
        if let batch {
            startPileHolds(TrickHold.holds(batch: batch, known: known))
            if next.game == "paskahousu", let hold = RevealHold.make(events: fresh, knownPile: known["pile"] ?? [], batch: batch) {
                revealHold = hold
                revealHoldTask?.cancel()
                revealHoldTask = Task {
                    try? await Task.sleep(for: .seconds(hold.release + 0.03))
                    if !Task.isCancelled { revealHold = nil }
                }
            }
        }

        // Sivuvaikutukset ajoitetaan vaiheen aikajanaan: avatar reagoi vasta, kun lyöty kortti on laskeutunut (F22).
        let landed = tl.contentEnd
        react(ReactionMapper.reactions(game: session.table?.gameType ?? next.game, events: fresh), delay: reduceMotion ? 0 : landed)
        if CaptureChoice.supports(game: next.game) { applyMokki(fresh, delay: reduceMotion ? 0 : landed) }
        if let t = SevensLogic.aceNoticeText(fresh, name: seatName) { showAceNotice(t, delay: landed) }
        if next.game == "tractor", let t = TractorText.notice(fresh, name: seatName) { showAceNotice(t, delay: 0, seconds: 4) }
        if SweepLogic.hasSweep(fresh) { showSweep(delay: landed) }
        if CaptureChoice.supports(game: next.game) {
            let r = DealSummaryLogic.apply(events: fresh, to: dealHistory, showing: showDealSummary, mySeat: seat)
            dealHistory = r.history
            showDealSummaryAfterFlights(r.show, queueRemaining: tl.duration)
        }

        let start = stepStart
        let seq = step.seq
        stepTask = Task {
            for b in tl.boundaries {
                try? await Task.sleep(for: .seconds(max(0, b - Date().timeIntervalSince(start))))
                guard !Task.isCancelled else { return }
                frameT = b
                if tl.burns.contains(where: { $0.showAt == b }) { BurnSound.play() }
            }
            try? await Task.sleep(for: .seconds(max(0, tl.duration - Date().timeIntervalSince(start))))
            guard !Task.isCancelled else { return }
            finishStep(seq, timeline: tl)
        }
    }

    /// Vaihe on valmis: näytetty tila etenee ja jono käynnistää seuraavan (vuoro vaihtuu vasta nyt).
    private func finishStep(_ seq: Int, timeline tl: StepTimeline) {
        #if DEBUG
        devCheckAtEnd(seq: seq)
        #endif
        actions.finishStep(seq)
        flightBatches = []
        landedFlights = []
        heldPiles = [:]
        heldTokens = [:]
        revealHold = nil
        // Ellei seuraava vaihe ole jo alkanut, aikajana nollataan (alkaneen vaiheen aikajana on jo asetettu `runStep`issä).
        if timeline?.token == tl.token { timeline = nil; frameT = 0 }
    }

    /// Pikakelaus (3.7): jono, aikajana ja pidätykset tyhjennetään; näytetty tila on uusin.
    private func fastForwarded() {
        if timeline?.token != session.queue.startToken || session.queue.current == nil {
            stepTask?.cancel()
            timeline = nil
            frameT = 0
            flightBatches = []
            landedFlights = []
            heldPiles = [:]
            heldTokens = [:]
            revealHold = nil
        }
        if let b = session.queue.displayed?.view.base {
            playLedger.observe(piles: b.piles)
            pileOwners.prune(piles: b.piles)
        }
    }

    #if DEBUG
    /// DEBUG-tarkistus (3.11): vaiheen lopussa renderöity käsi vastaa näytetyn vaiheen kättä; levossa käsi lähetetään palvelimelle.
    private func devCheckAtEnd(seq: Int) {
        guard let cur = session.queue.current, cur.seq == seq, let s = mySeat, s < cur.view.base.players.count else { return }
        let expected = cur.view.base.players[s].handCards
        let rendered = hand.filter { !hiddenHand.contains($0) }
        if Set(rendered.map(\.code)) != Set(expected.map(\.code)) || rendered.count != expected.count {
            DevCheck.record("[KP-DEV] hand mismatch seq=\(seq) rendered=\(rendered.map(\.code).joined(separator: ",")) expected=\(expected.map(\.code).joined(separator: ","))")
        }
        if session.queue.inbox.isEmpty, session.queue.latest?.seq == seq {
            actions.devCheck(seq, expected.map(\.code))
        }
    }
    #endif

    /// Lähtöpinon pidätys: edellinen sisältö näkyy, kunnes kunkin kortin lento alkaa; sen jälkeen pino palaa näkymän tilaan.
    private func startPileHolds(_ holds: [TrickHold]) {
        for hold in holds {
            holdCounter += 1
            let token = holdCounter, id = hold.pileID
            heldPiles[id] = CardMultiset.union(heldPiles[id] ?? [], hold.cards)
            heldTokens[id, default: []].insert(token)
            let byTime = Dictionary(grouping: hold.releases.keys, by: { hold.releases[$0] ?? 0 })
            Task {
                var elapsed = 0.0
                for t in byTime.keys.sorted() {
                    try? await Task.sleep(for: .seconds(max(0, t + 0.03 - elapsed)))
                    elapsed = max(elapsed, t + 0.03)
                    let gone = Set(byTime[t] ?? [])
                    heldPiles[id]?.removeAll { gone.contains($0) }
                }
                heldTokens[id]?.remove(token)
                if heldTokens[id]?.isEmpty != false { heldTokens[id] = nil; heldPiles[id] = nil }
            }
        }
    }

    /// Jaon yhteenveto avautuu vasta, kun jonossa olevat animaatiot ovat valmiit + hetki (S8); sulkeminen on heti.
    private func showDealSummaryAfterFlights(_ show: Bool, queueRemaining: Double) {
        dealSummaryTask?.cancel()
        guard show, !showDealSummary else {
            withAnimation(.easeInOut(duration: 0.2).unless(reduceMotion)) { showDealSummary = show }
            return
        }
        let delay = FlightPlanner.dealSummaryDelay(queueRemaining: queueRemaining, reduceMotion: reduceMotion)
        dealSummaryTask = Task {
            try? await Task.sleep(for: .seconds(delay))
            guard !Task.isCancelled else { return }
            withAnimation(.easeInOut(duration: 0.2).unless(reduceMotion)) { showDealSummary = true }
        }
    }

    private func scheduleResultAfterAnimations() {
        resultDelayTask?.cancel()
        guard session.result != nil, session.queue.isIdle, flightBatches.isEmpty, revealHold == nil else { return }
        resultDelayTask = Task {
            try? await Task.sleep(for: .seconds(3))
            guard !Task.isCancelled, session.queue.isIdle, flightBatches.isEmpty, revealHold == nil else { return }
            withAnimation(.easeInOut(duration: 0.3).unless(reduceMotion)) { resultHeld = false }
        }
    }

    /// Hover-ottovaihtoehdot pysyvät hetken näkyvissä, jotta osoittimen ehtii siirtää käsikortilta valintanapille.
    private func holdHover(card index: Int?, on: Bool) {
        hoverClearTask?.cancel()
        if on {
            if let index { hoverIndex = index }
        } else {
            hoverClearTask = Task {
                try? await Task.sleep(for: .milliseconds(900))
                if !Task.isCancelled { hoverIndex = nil }
            }
        }
    }

    /// Kaksi pakkaa: sama kortti voi olla usealla paikalla yhtä aikaa.
    private var hasDuplicateCards: Bool {
        let all = (base?.piles.flatMap { $0.visibleCards } ?? []) + hand
        return Set(all).count != all.count
    }

    /// Ristikontra: kielletyn punaisen kurkon hylkäysanimaatio (kaikille, myös katsojille).
    private func showRejection(_ r: RedKingRejection) {
        rejection = r
        rejectionTask?.cancel()
        let secs = RedKingTimeline.duration(reduceMotion: reduceMotion) + 0.1
        rejectionTask = Task {
            try? await Task.sleep(for: .seconds(secs))
            if !Task.isCancelled { rejection = nil }
        }
    }

    private var redKingReveal: RedKingReveal? {
        guard let r = rejection, let id = r.revealPileID, let card = r.revealed else { return nil }
        return RedKingReveal(pileID: id, card: card, start: r.start, reduceMotion: reduceMotion)
    }

    /// Näyttää kertaluonteiset reaktiot hetken ja tyhjentää ne.
    private func react(_ new: [Int: AvatarReaction], delay: Double = 0) {
        guard !new.isEmpty else { return }
        if delay > 0.05 {
            Task {
                try? await Task.sleep(for: .seconds(delay))
                react(new)
            }
            return
        }
        reactions.merge(new) { _, b in b }
        reactionTokens.bump(new.keys.sorted())
        reactionTask?.cancel()
        reactionTask = Task {
            try? await Task.sleep(for: .seconds(ReactionMapper.duration))
            if !Task.isCancelled { reactions = [:] }
        }
    }

    // MARK: Tilarivi

    private var statusText: String {
        EngineText.status(session.statusView?.base ?? base, mySeat: mySeat, nameOf: { i in seats.first { $0.index == i }?.name })
    }

    private var statusLine: some View {
        // Sirut ja tilateksti omille riveilleen: muuten teksti typistyy "Sinun vuorosi" -sirun vieressä.
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 8) {
                if isSpectator { chip(String(localized: "Katsoja", bundle: .module), systemImage: "eye", color: .gray) }
                if let t = session.table { StatusPill(status: t.status) }
                if myTurn { chip(String(localized: "Sinun vuorosi", bundle: .module), systemImage: "hand.point.right.fill", color: .yellow) }
                Spacer(minLength: 0)
                if session.result != nil, !showResult {
                    Button { showResult = true } label: { Text("Tulos", bundle: .module) }.buttonStyle(.bordered).controlSize(.small)
                }
                if canRematch, !showResult {
                    Button(action: actions.rematch) { Text("Uusi peli", bundle: .module) }.buttonStyle(.borderedProminent).controlSize(.small)
                }
            }
            Text(statusText)
                .font(.callout).lineLimit(3).minimumScaleFactor(0.8)
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
                .animation(nil, value: statusText) // ei ristiinhäivytystä: vanha ja uusi teksti näkyisivät päällekkäin
            if !isSpectator, MoveSelection.showsAutoAcceptHint(moves) {
                Text("Hyväksytään automaattisesti, ellei kukaan epäile", bundle: .module)
                    .font(.caption).foregroundStyle(.secondary)
            }
        }
        .padding(.top, 4)
        .animation(.easeInOut(duration: 0.3).unless(reduceMotion), value: myTurn)
    }

    private func chip(_ text: String, systemImage: String, color: Color) -> some View {
        Label(text, systemImage: systemImage)
            .font(.caption.bold()).padding(.horizontal, 8).padding(.vertical, 3)
            .background(color.opacity(0.25), in: Capsule())
            .foregroundStyle(color == .yellow ? Color.orange : color)
            .transition(.scale.combined(with: .opacity))
    }

    private var waitingControls: some View {
        VStack(spacing: 4) {
            if session.mySeat != nil {
                HStack {
                    Button(action: actions.start) { Text("Aloita (täytä boteilla)", bundle: .module) }.buttonStyle(.borderedProminent)
                    Button(action: actions.addBot) { Text("Lisää botti", bundle: .module) }.buttonStyle(.bordered)
                }
            }
            Text("Peli alkaa automaattisesti, kun kaikki paikat on täytetty.", bundle: .module).font(.caption).foregroundStyle(.secondary)
        }
    }

    // MARK: Huopa

    private var felt: some View {
        GeometryReader { geo in
            let size = geo.size
            let n = seats.count
            let scale = TableLayout.seatScale(forTable: size, count: n)
            let seatBox = CGSize(width: TableSeatView.size.width * scale, height: TableSeatView.size.height * scale)
            let order = TableLayout.displayOrder(count: n, mySeat: mySeat)
            let bubbleRoom = 26 * scale   // kuplan korkeus avatarin yläpuolella (skaalattuna)
            let center = TableLayout.centerSize(table: size, seatBox: seatBox, seatCount: n)
            ZStack {
                feltBackground(size)
                Group {
                    if isTractor, base != nil {
                        TractorCenterView(plays: tractorPlays, kitty: tractorKitty, order: order, size: center, finnishIndex: finnishIndex)
                    } else {
                        centerArea(in: center)
                    }
                }
                    .frame(width: center.width, height: center.height)
                    .flightAnchor("center")
                    .position(x: size.width / 2, y: size.height / 2)
                if !captureOptions.isEmpty {
                    // Oman paikan yläpuolelle (ei peitä nimeä/avataria eikä "Napauta uudelleen" -vihjettä sen päälle).
                    CaptureChooserView(options: captureOptions, preview: $previewIndex, finnishIndex: finnishIndex,
                                       onHoverChange: { holdHover(card: nil, on: $0) }) { opt in
                        previewIndex = nil
                        hoverIndex = nil
                        play(opt.move)
                    }
                    .frame(width: min(size.width - 24, 360))
                    .position(x: size.width / 2, y: TableLayout.captureChooserCenterY(tableHeight: size.height, seatHeight: seatBox.height, chooserHeight: CaptureChooserView.height))
                    .zIndex(4)
                }
                ForEach(Array(order.enumerated()), id: \.element) { slot, seatIndex in
                    if let seat = seats.first(where: { $0.index == seatIndex }) {
                        let pos = TableLayout.position(slot: slot, count: n, in: size, seatSize: seatBox)
                        TableSeatView(seat: seat, deadline: session.turn.deadline,
                                      turnTotal: TimeInterval(session.table?.turnTimeoutSec ?? 0),
                                      showFan: !seat.isMe, reaction: reactions[seat.index], reactionToken: reactionTokens[seat.index],
                                      propPlacement: TableLayout.propPlacement(seatCenter: pos, seatHeight: seatBox.height, needed: bubbleRoom, tableWidth: size.width))
                            .scaleEffect(scale)
                            .frame(width: seatBox.width, height: seatBox.height)
                            .flightAnchor("seat:\(seat.index)")
                            .position(pos)
                            .zIndex(reactions[seat.index] == nil ? 0 : 1)
                    }
                }
                // Kasino/laisto: ottopino ottajan (parikasinossa joukkueen ensimmäisen ottajan) paikan viereen, pysyvästi.
                ForEach(capturedPiles(order: order)) { entry in
                    if let slot = order.firstIndex(of: entry.seat) {
                        let pos = TableLayout.position(slot: slot, count: n, in: size, seatSize: seatBox)
                        let pileSize = CGSize(width: 44, height: 58)
                        CapturedPileStack(pile: entry.pile, marks: Int(entry.pile.id.dropFirst("taken-".count)).map { mokkiMarks.marks(unit: $0) } ?? [],
                                          finnishIndex: finnishIndex)
                            .position(TableLayout.capturedPilePosition(seat: pos, seatSize: seatBox, pileSize: pileSize, tableWidth: size.width))
                            .zIndex(2)
                    }
                }
                // Joukkueiden tikkipinot: kiinteästi yhden joukkueen pelaajan luona, pienet, syrjässä.
                let trickIDs = (base?.piles ?? []).map(\.id).filter(TrickPileLayout.isTrickPile)
                let trickSpots = TrickPileLayout.placements(piles: trickIDs, numPlayers: n, mySeat: mySeat, recorded: pileOwners.recorded,
                                                            table: size, seatBox: seatBox, center: center)
                ForEach((base?.piles ?? []).filter { trickSpots[$0.id] != nil }) { pile in
                    if let at = trickSpots[pile.id] {
                        TrickPileStack(pile: pile, finnishIndex: finnishIndex)
                            .position(at)
                            .zIndex(2)
                    }
                }
                if isTractor, let kitty = base?.piles.first(where: { $0.id == "kitty" }) {
                    // Huopa on soikea: kulma on aina vapaa.
                    TractorKittyStack(pile: kitty, canPeek: tractor?.stage == .play && !kitty.visibleCards.isEmpty, peeking: $kittyPeek)
                        .position(x: size.width - TrickPileLayout.size.width / 2 - 4, y: TrickPileLayout.size.height / 2 + 10)
                        .zIndex(2)
                }
                if let gs = giveSign, let gSlot = order.firstIndex(of: gs.giver), let rSlot = order.firstIndex(of: gs.receiver) {
                    GiveOverlayView(sign: gs,
                                    giverPos: TableLayout.position(slot: gSlot, count: n, in: size, seatSize: seatBox),
                                    receiverPos: TableLayout.position(slot: rSlot, count: n, in: size, seatSize: seatBox),
                                    table: size, compact: GiveSignLogic.isCompact(width: containerWidth), reduceMotion: reduceMotion)
                        .id("give-\(gs.giver)-\(gs.receiver)")
                        .zIndex(3)
                }
                if let r = rejection, let p = r.player, let slot = order.firstIndex(of: p) {
                    // Yrittäjän paikan viereen (kohti pöydän pystykeskilinjaa), jottei kortti peitä avataria eikä ottopakan paljastusta keskellä.
                    let pos = TableLayout.position(slot: slot, count: n, in: size, seatSize: seatBox)
                    let at = TableLayout.redKingAttemptPosition(seat: pos, seatWidth: seatBox.width, tableWidth: size.width)
                    RedKingAttemptView(rejection: r, width: 38, reduceMotion: reduceMotion, finnishIndex: finnishIndex)
                        .position(at)
                        .zIndex(5)
                }
            }
        }
    }

    private func feltBackground(_ size: CGSize) -> some View {
        let inset = TableSeatView.size.height * 0.0
        return ZStack {
            Ellipse()
                .fill(RadialGradient(colors: [Color(hex: 0x2E8B57), Color(hex: 0x14602F), Color(hex: 0x083A1C)],
                                     center: .center, startRadius: 4, endRadius: max(size.width, size.height) * 0.6))
            Ellipse()
                .strokeBorder(LinearGradient(colors: [Color(hex: 0x8B5A2B), Color(hex: 0x4E2E12), Color(hex: 0x7A4A1F)],
                                             startPoint: .topLeading, endPoint: .bottomTrailing), lineWidth: 12)
            Ellipse().inset(by: 12).strokeBorder(Color.black.opacity(0.35), lineWidth: 1.5)
            Ellipse().inset(by: 26).strokeBorder(Color.white.opacity(0.08), lineWidth: 1)
        }
        .padding(inset)
        .shadow(color: .black.opacity(0.45), radius: 10, y: 5)
        .padding(.horizontal, 2).padding(.vertical, 2)
        .accessibilityHidden(true)
    }

    @ViewBuilder
    private func centerArea(in size: CGSize) -> some View {
        if let base {
            let (rows, regular) = TableLayout.splitPiles(base.piles)
            let moveCapturedPiles = base.phase != "finished" && (gameType == "kasino" || gameType == "laistokasino")
            let centerPiles = TableLayout.centerPiles(regular, game: gameType).filter {
                (!moveCapturedPiles || !$0.id.hasPrefix("taken-")) && !TrickPileLayout.isTrickPile($0.id)
            }
            let cw = TableLayout.cardWidth(forTable: size)
            let rowCW = rows.isEmpty ? cw : min(cw, size.height / CGFloat(max(rows.count, 1)) / 1.55)
            // Paljon pinoja (ruotsalainen paskahousu: pöytä- ja piilopinot paikoittain): pienemmät kortit.
            let (seatPiles, others) = TableLayout.splitSeatPiles(centerPiles)
            let regularCW = centerPiles.count > 5 ? cw * 0.75 : cw
            ScaledToFit(available: size) {
            VStack(spacing: 6) {
                FlowLayout(spacing: 12) {
                    ForEach(others) { rawPile in
                        let pile = displayedPile(rawPile)
                        PileStackView(pile: pile, cardWidth: rows.isEmpty ? regularCW : rowCW,
                                      maxWidth: size.width, finnishIndex: finnishIndex, namespace: cardNS,
                                      showsCount: TableLayout.showsPileCount(game: gameType, pileID: pile.id),
                                      spread: (gameType == "kasino" || gameType == "laistokasino") && pile.id == "table")
                    }
                }
                if gameType == "paskahousu", session.result != nil, BurnHistoryDetails.from(details: session.result?.details) != nil {
                    // Poistopinoa ei näytetä pöydällä; pelin päätyttyä kaatohistorian voi avata tästä.
                    Button(String(localized: "Tarkastele poistopakkaa", bundle: .module)) { showBurnHistory = true }
                        .font(.caption.bold()).buttonStyle(.bordered).tint(.white)
                }
                if !seatPiles.isEmpty {
                    SeatPilesGrid(entries: seatPiles.map { e in
                                      (e.seat, TrickHold.displayed(e.table, held: heldPiles[e.table.id]), e.hidden)
                                  }, cardWidth: min(regularCW * 0.55, 24), maxWidth: size.width,
                                  finnishIndex: finnishIndex, namespace: cardNS)
                }
                if !rows.isEmpty, gameType == "ristiseiska" {
                    let aceText = SevensBoard.aceLabel(aceValue: base.aceValue, choicePending: base.aceChoicePending ?? false)
                    SevensBoardView(columns: SevensBoard.columns(piles: base.piles, aceEnd: base.aceEnd, rows: base.rows),
                                    metrics: SevensBoard.metrics(available: CGSize(width: size.width - 30, height: size.height), preferredCardWidth: cw,
                                                                 reservedTop: aceText == nil ? 0 : SevensBoard.aceChipHeight),
                                    finnishIndex: finnishIndex, aceText: aceText)
                } else if !rows.isEmpty {
                    VStack(spacing: 2) {
                        ForEach(rows) { pile in
                            PileRowView(pile: pile, cardWidth: rowCW, maxWidth: size.width,
                                        finnishIndex: finnishIndex, namespace: cardNS)
                        }
                    }
                }
            }
            }
        } else {
            Text(session.table?.status == .waiting ? String(localized: "Odotetaan pelaajia…", bundle: .module) : String(localized: "Odotetaan pelin tilaa…", bundle: .module))
                .font(.callout).foregroundStyle(.white.opacity(0.8))
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }

    struct CapturedEntry: Identifiable { var pile: PileView; var seat: Int; var id: String { pile.id } }

    /// Kasinon ottopinot paikkoineen: yksikkö = paikka (pino ottajan vieressä) tai pari (pino joukkueen ensimmäisen ottajan vieressä).
    private func capturedPiles(order: [Int]) -> [CapturedEntry] {
        guard let base, base.phase != "finished", gameType == "kasino" || gameType == "laistokasino" else { return [] }
        return base.piles.compactMap { pile in
            guard pile.id.hasPrefix("taken-"), let unit = Int(pile.id.dropFirst("taken-".count)) else { return nil }
            let seat = TrickPileLayout.capturedOwner(unit: unit, pileID: pile.id, numPlayers: base.numPlayers, mySeat: mySeat,
                                                      order: order, recorded: pileOwners.recorded)
            return seat.map { CapturedEntry(pile: pile, seat: $0) }
        }
    }

    // MARK: Siirtopalkki

    private var moveBar: some View {
        let sel = selectedCards, selTable = selectedTableCards
        let none = sel.isEmpty && selTable.isEmpty
        var shown = MoveSelection.matching(moves, selected: sel, selectedTable: selTable)
        // Kasino: ottokombinaatiot ovat valintanappeina pöydän päällä; muut siirrot (esim. "Lyö pöytään") jäävät tähän.
        if !captureOptions.isEmpty || automaticCapture != nil { shown = CaptureChoice.withoutCaptures(shown) }
        if myTurn, MoveSelection.drawMove(in: moves) != nil, base?.piles.contains(where: DeckStack.isDeck) == true {
            shown = MoveSelection.withoutDraw(shown)
        }
        // Paskahousu, neljä samaa: kaksi selkeää nappia (Kaada / Älä kaada) muiden siirtojen sijaan.
        // Napit näytetään vasta kun lyöntilento on perillä (Reduce Motion: ei lentoeriä -> heti); siirtoja ei silti listata yleisinä nappeina.
        let fourAll = myTurn ? MoveSelection.fourChoice(in: moves) : nil
        let four = MoveSelection.fourChoiceReady(fourAll, flightsActive: !session.queue.isIdle || !flightBatches.isEmpty)
        if fourAll != nil { shown = MoveSelection.withoutFourChoice(shown) }
        return VStack(spacing: 4) {
            if let four {
                fourChoiceButtons(four)
            }
            if canAct {
                if myTurn, !none && shown.isEmpty && captureOptions.isEmpty && automaticCapture == nil {
                    Text("Ei laillista siirtoa valituilla korteilla.", bundle: .module).font(.caption).foregroundStyle(.secondary)
                    if sel.count > 1 {
                        Button { explain(sel) } label: { Text("Miksi ei?", bundle: .module) }.buttonStyle(.bordered).controlSize(.small)
                    }
                } else if myTurn, giveSign == nil, none && shown.isEmpty && MoveSelection.hasCardMoves(moves) {
                    Text("Valitse kortti tai kortteja.", bundle: .module).font(.caption).foregroundStyle(.secondary)
                }
                if shown.contains(where: { $0.move["ace"] != nil }) {
                    Text("Valitse ässän arvo", bundle: .module).font(.caption.weight(.semibold)).foregroundStyle(.secondary)
                }
                let choice = MoveSelection.claimChoices(shown)
                if !choice.claims.isEmpty {
                    // Valepaskassa ilmoitusvaihtoehtoja on jopa 13: pieniä arvolaattoja ja yksi vahvistuspainike.
                    claimPicker(choice.claims)
                    if !choice.others.isEmpty || !none { moveButtons(choice.others, none: none) }
                } else if shown.count > 4 {
                    // Muut pelit: vieritettävä lista, ettei pöytä kutistu.
                    ScrollView(.vertical, showsIndicators: true) { moveButtons(shown, none: none) }
                        .frame(height: 150)
                } else {
                    moveButtons(shown, none: none)
                }
            }
            if let m = session.message { Text(m).font(.caption).foregroundStyle(.red) }
        }
    }

    /// Tractor: ilmoitukset, passi ja seuraava jako nappeina; hautauksessa ja pelissä yksi nappi lähettää valitut kortit.
    private func tractorBar(_ s: TractorState) -> some View {
        let sel = selectedCards
        return VStack(spacing: 4) {
            if canAct {
                let shown = TractorMoves.buttons(stage: s.stage, selected: sel, moves: moves)
                if shown.count > 6 {
                    ScrollView(.vertical) { moveButtons(shown, none: sel.isEmpty) }.frame(height: 110)
                } else if !shown.isEmpty {
                    moveButtons(shown, none: sel.isEmpty)
                }
                if TractorMoves.moveType(stage: s.stage) != nil {
                    let need = TractorMoves.requiredCount(s)
                    HStack(spacing: 10) {
                        Button { sendTractor(s, sel) } label: {
                            Group {
                                if s.stage == .bury { Text("Hautaa valitut (\(sel.count)/8)", bundle: .module) }
                                else if let need { Text("Lyö valitut (\(sel.count)/\(need))", bundle: .module) }
                                else { Text("Lyö valitut (\(sel.count))", bundle: .module) }
                            }
                            .monospacedDigit()
                        }
                        .buttonStyle(.borderedProminent).tint(Color(hex: 0x1B6B3A))
                        .disabled(sel.isEmpty)
                        .accessibilityIdentifier("tractorSend")
                        if !sel.isEmpty {
                            Button { selected = [] } label: { Text("Tyhjennä valinta", bundle: .module) }.buttonStyle(.bordered)
                        }
                    }
                }
            }
            if let m = session.message { Text(m).font(.caption).foregroundStyle(.red) }
        }
    }

    /// Palvelin ratkaisee laillisuuden: hylätty valinta jää valituksi, jotta sitä voi korjata.
    private func sendTractor(_ s: TractorState, _ cards: [Card]) {
        guard canAct, let move = TractorMoves.attempt(stage: s.stage, cards: cards, moves: moves) else { return }
        Task { _ = await actions.attempt(move) }
    }

    @ViewBuilder
    private var tractorHand: some View {
        if !isSpectator, !hand.isEmpty {
            let cards = hand
            // Kortit ovat 16 pistettä kapeammassa tilassa kuin näkymä (reunukset).
            let layout = TractorLayout.hand(count: cards.count, available: containerWidth - 24)
            TractorHandView(hand: cards, selected: selected, hidden: arrivals.hiddenIndices(in: "hand", among: cards),
                            playable: dimUnplayable && myTurn && MoveSelection.hasCardMoves(moves) ? MoveSelection.playableCards(moves) : nil,
                            layout: layout, finnishIndex: finnishIndex,
                            toggle: { i in selected.formSymmetricDifference([i]) },
                            quickPlay: { i in
                                // Kaksoisnapautus lyö vain yksittäisen kortin; useampi kortti lähetetään aina napista.
                                guard canAct, let s = tractor, s.stage == .play, selected.subtracting([i]).isEmpty, i < cards.count,
                                      let m = MoveSelection.quickMove(for: cards[i], in: moves) else { return }
                                play(m)
                            })
                .flightAnchor("hand")
                .onChange(of: cards) { old, new in selected = TractorMoves.remap(selected: selected, from: old, to: new) }
        }
    }

    private func fourChoiceButtons(_ four: (burn: LabeledMove, keep: LabeledMove)) -> some View {
        VStack(spacing: 6) {
            Text("Neljä samaa – kaadetaanko pino?", bundle: .module).font(.callout.weight(.semibold))
            HStack(spacing: 12) {
                Button { play(four.burn) } label: { Text("Kaada", bundle: .module).frame(minWidth: 90) }
                    .buttonStyle(.borderedProminent).tint(Color(hex: 0xC0392B))
                    .accessibilityIdentifier("burnFour")
                Button { play(four.keep) } label: { Text("Älä kaada", bundle: .module).frame(minWidth: 90) }
                    .buttonStyle(.borderedProminent).tint(Color(hex: 0x1B6B3A))
                    .accessibilityIdentifier("keepFour")
            }
            .controlSize(.large)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 4)
    }

    /// Valepaska: ilmoitettavan arvon laatat (2…A tai 1…13) ja "Lyö"-vahvistus valitulla arvolla.
    private func claimPicker(_ claims: [ClaimChoice]) -> some View {
        let chosen = claims.first { $0.rank == chosenClaim }
        return VStack(spacing: 6) {
            Text("Ilmoita arvo:", bundle: .module).font(.caption).foregroundStyle(.secondary)
            FlowLayout(spacing: 6) {
                ForEach(claims, id: \.rank) { c in
                    let on = c.rank == chosen?.rank
                    let text = CardIndex.rankText(rank: c.rank, finnish: finnishIndex)
                    Button { chosenClaim = c.rank } label: {
                        Text(text).font(.callout.bold()).frame(minWidth: 26)
                    }
                    .buttonStyle(.borderedProminent).tint(on ? Color(hex: 0x1B6B3A) : Color.gray.opacity(0.55))
                    .controlSize(.small)
                    .accessibilityIdentifier("claim-\(c.rank)")
                    .accessibilityLabel(Text("Ilmoita \(text)", bundle: .module))
                    .accessibilityAddTraits(on ? .isSelected : [])
                }
            }
            if let chosen {
                Button(EngineText.buttonLabel(chosen.move)) { chosenClaim = nil; play(chosen.move) }
                    .buttonStyle(.borderedProminent).tint(Color(hex: 0x1B6B3A))
                    .lineLimit(2).minimumScaleFactor(0.8)
                    .accessibilityLabel(EngineText.label(chosen.move))
                    .accessibilityIdentifier("claim-confirm")
            } else {
                Button { } label: { Text("Valitse ilmoitettava arvo", bundle: .module) }
                    .buttonStyle(.bordered).disabled(true)
                    .accessibilityIdentifier("claim-confirm")
            }
        }
        .frame(maxWidth: .infinity)
    }

    private func moveButtons(_ shown: [LabeledMove], none: Bool) -> some View {
        FlowLayout(spacing: 8) {
            ForEach(Array(shown.enumerated()), id: \.offset) { _, move in
                Button(EngineText.buttonLabel(move)) { play(move) }
                    .buttonStyle(.borderedProminent).tint(Color(hex: 0x1B6B3A))
                    .lineLimit(2).minimumScaleFactor(0.8)
                    .accessibilityLabel(EngineText.label(move))
            }
        }
        .frame(maxWidth: .infinity)
    }

    /// Kortin tuplanapautus: casinossa pöytäys (tai valittu otto), laistossa ainoa pakollinen otto;
    /// muissa peleissä pikasiirto, jos yksiselitteinen.
    private func doubleTapMove(for card: Card, index: Int? = nil) -> LabeledMove? {
        if CaptureChoice.supports(game: gameType) {
            // Valittu esikatseltu otto, muuten oletusotto (casinoDefaultMove: pisteet, padat, mökkimahdollisuus, kortit).
            if let p = previewOption, MoveSelection.sameCards(MoveSelection.cards(of: p.move), [card]) { return p.move }
            let table = base?.piles.first { $0.id == "table" }?.visibleCards ?? []
            let deck = base?.piles.first { DeckStack.isDeck($0) }?.count ?? 0
            if let m = CasinoDefaultContext.move(game: gameType, card: card, moves: moves, hand: base.flatMap { b in mySeat.flatMap { $0 < b.players.count ? b.players[$0].handCards : nil } } ?? hand,
                                                 table: table, config: session.table?.variantConfig ?? [:], mokit: mokkiMarks.mokit,
                                                 mySeat: mySeat, numPlayers: base?.numPlayers ?? seats.count, deckCount: deck,
                                                 unitScores: base?.unitScores) { return m }
            return CaptureChoice.doubleTapMove(for: card, preview: previewOption, in: moves)
        }
        // Pikalyönti: valitut samanarvoiset kortit + tuplanapautettu kortti kerralla (tuplanapautus ehtii vaihtaa valinnan kahdesti).
        guard let index else { return MoveSelection.quickMove(for: card, in: moves) }
        let idxs = selected.contains(index) ? selected : selected.union([index])
        let cards = idxs.sorted().compactMap { $0 < hand.count ? hand[$0] : nil }
        return MoveSelection.quickPlayMove(cards: cards, in: moves)
    }

    private var hiddenHand: Set<Card> { arrivals.cards["hand"] ?? [] }

    /// Vielä saapumattomat kortit: lentoerien mukaan (kohdepinot ja -käsi piilottavat ne kunnes lento laskeutuu).
    private var arrivals: HiddenArrivals {
        HiddenArrivals.make(batches: flightBatches, landed: landedFlights, mySeat: mySeat)
    }

    /// Pino sellaisena kuin se näytetään tällä hetkellä: kirjanpidon lyöjätiedot, kaatosarja, paljastus ja lähtöpidätys.
    private func displayedPile(_ raw: PileView) -> PileView {
        var pile = playLedger.resolved(raw)
        if let tl = activeTimeline { pile = FrameComposer.pile(pile, timeline: tl, t: frameT) }
        return TrickHold.displayed(RevealHold.displayed(pile, hold: revealHold), held: heldPiles[raw.id])
    }

    /// Heitetyn kortin lopullinen kiertymä pinossa (näytetyn pinon mukaan; 0, jos korttia ei vielä ole pinossa). Sama kiertymä kuin
    /// pinon kortilla, jotta lentokopion luovutus on saumaton.
    private func landingDegrees(_ card: Card, _ pileID: String) -> Double {
        guard !isTractor, let raw = base?.piles.first(where: { $0.id == pileID }) else { return 0 }
        let pile = displayedPile(raw)
        guard let i = pile.visibleCards.lastIndex(of: card) else { return 0 }
        // Sama järjestysnumero kuin PileStackView:n kasassa: pinon viimeinen kortti on numero `count - 1`.
        let move = PileHeap.moveIndex(pileCount: pile.count, visibleCount: pile.visibleCards.count, index: i)
        return throwContext.heapPose(pileID: pileID, card: card, index: move, cardWidth: 60)?.degrees ?? 0
    }

    private var throwContext: ThrowContext {
        let n = base?.numPlayers ?? seats.count
        return ThrowContext(ledger: playLedger, directions: ThrowContext.directions(order: TableLayout.displayOrder(count: n, mySeat: mySeat)))
    }

    private func play(_ move: LabeledMove) {
        selected = []
        selectedTable = []
        actions.move(move)
    }

    /// Laiton yritys: ravistus + (TableScreenin) sääntö-popup.
    private func explain(_ cards: [Card]) {
        guard myTurn, let last = cards.last else { return }
        Task {
            if await actions.explain(cards) { ruleShake = (last, (ruleShake?.n ?? 0) + 1) }
        }
    }

    // MARK: Liukuvalinta

    private func swipeAllowed(scrolls: Bool) -> Bool {
        #if os(macOS)
        return true
        #else
        return !scrolls
        #endif
    }

    /// Liukuvalinta usean kortin lyöntiin. minimumDistance 8 pitää napautuksen ja tuplanapautuksen ennallaan.
    /// Koordinaatit ovat korttiviuhkan (ZStack) omassa tilassa, joten kortti sijainnista lasketaan suoraan `SwipeSelection.cardIndex`illa.
    private func swipeGesture(step: CGFloat, cardWidth cw: CGFloat, grabTop: CGFloat? = nil) -> some Gesture {
        DragGesture(minimumDistance: 8)
            .onChanged { v in
                // Käden alalaidasta alkava veto siirtää maaryhmää (Risti-seiska), ei valitse kortteja.
                if swipeStart == nil, let grabTop, v.startLocation.y >= grabTop { return }
                if swipeStart == nil {
                    guard let s = SwipeSelection.cardIndex(atX: v.startLocation.x, count: hand.count, step: step, cardWidth: cw),
                          SwipeSelection.isEnabled(singleSelectGame: CaptureChoice.supports(game: gameType), myTurn: myTurn,
                                                   moves: moves, card: hand.indices.contains(s) ? hand[s] : nil) else { return }
                    swipeStart = s
                }
                guard let start = swipeStart else { return }
                let x = v.location.x
                let cur = x < 0 ? 0 : (SwipeSelection.cardIndex(atX: x, count: hand.count, step: step, cardWidth: cw) ?? hand.count - 1)
                let next = SwipeSelection.swept(hand: hand, start: start, current: cur, moves: moves)
                if next != swipeSel { swipeSel = next }
            }
            .onEnded { _ in
                defer { swipeStart = nil; swipeSel = [] }
                guard swipeStart != nil else { return }
                switch SwipeSelection.outcome(hand: hand, swept: swipeSel, moves: moves) {
                case .ignore: break
                case .play(let m): if myTurn { play(m) }
                case .rejected(let cards): explain(cards)
                }
            }
    }

    /// Maaryhmän veto (Risti-seiska): alalaidasta tartuttu maa seuraa sormea, muut ryhmät väistävät livenä; pudotus vahvistaa
    /// järjestyksen. Vain näkymäasetus (ei pelitilaa, ei lähetetä palvelimelle).
    private func groupDragGesture(step: CGFloat, cardWidth cw: CGFloat, total: CGFloat) -> some Gesture {
        DragGesture(minimumDistance: 4)
            .onChanged { v in
                let counts = Dictionary(hand.map { ($0.suit, 1) }, uniquingKeysWith: +)
                if groupDrag == nil {
                    guard let i = SwipeSelection.cardIndex(atX: v.startLocation.x, count: hand.count, step: step, cardWidth: cw),
                          let g = HandGroups.groups(hand).first(where: { $0.suit == hand[i].suit }) else { return }
                    selected = []; selectedTable = []; swipeStart = nil; swipeSel = []
                    groupDrag = GroupDrag(suit: g.suit, startLeft: CGFloat(g.start) * step, dx: 0, tentative: handSuitOrder)
                }
                guard var d = groupDrag else { return }
                d.dx = v.translation.width
                let n = counts[d.suit] ?? 0
                let gw = CGFloat(max(0, n - 1)) * step + cw
                let left = HandGroups.dragLeft(startLeft: d.startLeft, dx: d.dx, groupWidth: gw, total: total)
                d.tentative = HandGroups.reordered(order: handSuitOrder, counts: counts, moving: d.suit, left: left, step: step, cardWidth: cw)
                groupDrag = d
            }
            .onEnded { _ in
                if let d = groupDrag { withAnimation(.snappy(duration: 0.22).unless(reduceMotion)) { handSuitOrder = d.tentative; groupDrag = nil } }
            }
    }

    // MARK: Oma käsi

    @ViewBuilder
    private var handView: some View {
        if isSpectator {
            EmptyView()
        } else if !hand.isEmpty {
            GeometryReader { geo in
                let cw = TableLayout.handCardWidth(available: geo.size.width)
                let st = TableLayout.handStep(count: hand.count, cardWidth: cw, available: geo.size.width - 28,
                                              minimum: gameType == "ristiseiska" ? 10 : 18)
                let total = cw + st.step * CGFloat(max(0, hand.count - 1))
                let ids = TableLayout.uniqueIDs(hand)
                let angles = TableLayout.fanAngles(count: hand.count, step: 2.5, maxTotal: 22)
                let groupsEnabled = gameType == "ristiseiska" && !st.scrolls
                let groups = HandGroups.groups(hand)
                let contentHeight = cw * 1.4 + 22
                let content = ZStack(alignment: .topLeading) {
                    ForEach(Array(zip(ids, hand).enumerated()), id: \.element.0) { i, pair in
                        let card = pair.1
                        let swiping = swipeSel.contains(i)
                        let isSel = selected.contains(i) || swiping
                        let a = angles[i]
                        let dragged = groupDrag?.suit == card.suit
                        let groupInfo = groups.first { $0.suit == card.suit }
                        let x: CGFloat = {
                            guard dragged, let d = groupDrag, let g = groupInfo else { return CGFloat(i) * st.step }
                            let gw = CGFloat(g.count - 1) * st.step + cw
                            return HandGroups.dragLeft(startLeft: d.startLeft, dx: d.dx, groupWidth: gw, total: total) + CGFloat(i - g.start) * st.step
                        }()
                        CardFaceView(card: card, width: cw, finnishIndex: finnishIndex,
                                     dimmed: dimUnplayable && MoveSelection.isDimmed(card, moves: moves, myTurn: myTurn))
                            .cardMatch(id: pair.0, in: cardNS)
                            .modifier(GiveCardGlow(active: giveHighlight, cornerRadius: cw * 0.1, reduceMotion: reduceMotion))
                            .overlay {
                                // Liukuvalinnan korostus: kehys (näkyy myös ilman liikettä; Reduce Motion ei vaikuta kehykseen).
                                if swiping {
                                    RoundedRectangle(cornerRadius: cw * 0.1, style: .continuous).strokeBorder(Color.yellow, lineWidth: 3)
                                }
                            }
                            .rotationEffect(.degrees(a), anchor: .bottom)
                            .offset(x: x, y: (isSel ? 0 : (giveHighlight ? 7 : 16)) + CGFloat(abs(a)) * 0.35 - (dragged ? 8 : 0))
                            .shadow(color: .black.opacity(dragged ? 0.4 : 0), radius: dragged ? 6 : 0)
                            .flightAnchor("hand:\(card.code)")
                            .opacity(hiddenHand.contains(card) ? 0 : 1)
                            .keyframeAnimator(initialValue: CGFloat(0), trigger: (!reduceMotion && ruleShake?.card == card) ? ruleShake?.n ?? 0 : 0) { v, x in
                                v.offset(x: x)
                            } keyframes: { _ in
                                KeyframeTrack {
                                    LinearKeyframe(-7, duration: 0.07)
                                    LinearKeyframe(7, duration: 0.09)
                                    LinearKeyframe(-4, duration: 0.08)
                                    LinearKeyframe(4, duration: 0.08)
                                    LinearKeyframe(0, duration: 0.07)
                                }
                            }
                            .onTapGesture {
                                selected = CaptureChoice.supports(game: gameType)
                                    ? MoveSelection.toggledSelection(selected, index: i, singleSelect: true)
                                    : MoveSelection.toggledSelection(selected, index: i, hand: hand, moves: myTurn ? moves : nil)
                                // Himmennetty kortti ei käy: palvelin kertoo säännön (hylkäysanimaatio + popup).
                                if MoveSelection.isDimmed(card, moves: moves, myTurn: myTurn) { explain([card]) }
                            }
                            .simultaneousGesture(TapGesture(count: 2).onEnded {
                                if myTurn, let m = doubleTapMove(for: card, index: i) { play(m) }
                            })
                            .onHover { inside in if myTurn { holdHover(card: i, on: inside) } }
                            .accessibilityAddTraits(isSel ? .isSelected : [])
                            .accessibilityHint(myTurn ? Text("Napauta valitaksesi", bundle: .module) : Text(verbatim: ""))
                            .accessibilityAction(named: Text("Pelaa kortti", bundle: .module)) {
                                if let m = doubleTapMove(for: card) { play(m) }
                            }
                            .zIndex(Double(i) + (dragged ? 100 : 0))
                    }
                }
                .animation(reduceMotion ? nil : .snappy(duration: 0.22), value: groupDrag?.tentative)
                .frame(width: total + 4, height: contentHeight, alignment: .topLeading)
                .overlay(alignment: .bottomLeading) {
                    // Maaryhmän tarttumisalue: käden alalaita. Veto siirtää koko maan; kortin valinta/pelaus on napautus yläosaan.
                    if groupsEnabled {
                        Color.clear
                            .frame(width: total + 4, height: contentHeight * 0.3)
                            .contentShape(Rectangle())
                            .gesture(groupDragGesture(step: st.step, cardWidth: cw, total: total))
                            .zIndex(500)
                            .accessibilityHidden(true)
                    }
                }
                // Vaakasuuntainen vieritys (kortteja ei mahdu) veisi sormiliu'un iOS:llä → liukuvalinta pois siellä;
                // macOS:llä hiiren veto ei vieritä, joten se toimii aina.
                .simultaneousGesture(swipeGesture(step: st.step, cardWidth: cw, grabTop: groupsEnabled ? contentHeight * 0.7 : nil), including: swipeAllowed(scrolls: st.scrolls) ? .all : .subviews)
                if st.scrolls {
                    ScrollView(.horizontal, showsIndicators: false) {
                        content.padding(.horizontal, TableLayout.handSideOverhang(cardWidth: cw, count: hand.count))
                    }
                } else {
                    content.frame(width: geo.size.width, alignment: .center)
                }
            }
            .frame(height: TableLayout.handHeight(cardWidth: TableLayout.handCardWidth(available: containerWidth - 16)))
            .flightAnchor("hand")
        }
    }

    // MARK: Loki ja chat

    private var panel: some View {
        DisclosureGroup(isExpanded: $panelOpen) {
            VStack(alignment: .leading, spacing: 6) {
                let log = EventText.lines(game: session.table?.gameType ?? "", events: session.events, limit: 5, name: seatName)
                ForEach(Array(log.enumerated()), id: \.offset) { _, l in
                    Text(l).font(.caption).foregroundStyle(.secondary).lineLimit(2)
                }
                if !session.spectators.isEmpty {
                    Text("Katsojat", bundle: .module).font(.caption.bold())
                    ForEach(session.spectators) { s in
                        HStack {
                            Group {
                                if s.muted { Text("\(s.user.displayName) (hiljennetty)", bundle: .module) } else { Text(verbatim: s.user.displayName) }
                            }.font(.caption)
                            Spacer()
                            Button { actions.muteSpectator(s.user.id, !s.muted) } label: {
                                if s.muted { Text("Poista hiljennys", bundle: .module) } else { Text("Hiljennä", bundle: .module) }
                            }
                            .accessibilityLabel(s.muted ? String(localized: "Poista katsojan \(s.user.displayName) hiljennys", bundle: .module) : String(localized: "Hiljennä katsoja \(s.user.displayName)", bundle: .module))
                            if session.canBanSpectators {
                                Button(role: .destructive) { banTarget = s.user } label: { Text("Bannaa", bundle: .module) }
                                    .accessibilityLabel(String(localized: "Bannaa katsoja \(s.user.displayName)", bundle: .module))
                            }
                        }
                        .buttonStyle(.bordered).controlSize(.mini)
                    }
                }
                if !session.chat.isEmpty { Divider() }
                ForEach(Array(session.chat.suffix(20).enumerated()), id: \.offset) { _, m in
                    let line = (Text(m.from.displayName + ": ").bold() + Text(m.text)).font(.caption)
                    if let me = actions.selfId, me != m.from.id {
                        line.contextMenu {
                            Button { reportTarget = m } label: { Label { Text("Ilmianna", bundle: .module) } icon: { Image(systemName: "flag") } }
                            Button(role: .destructive) { blockTarget = m.from } label: { Label { Text("Estä", bundle: .module) } icon: { Image(systemName: "nosign") } }
                        }
                    } else {
                        line
                    }
                }
                HStack {
                    TextField(String(localized: "Viesti", bundle: .module), text: $chatText)
                        .textFieldStyle(.roundedBorder)
                        .onSubmit(sendChat)
                    Button(action: sendChat) { Text("Lähetä", bundle: .module) }.disabled(chatText.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        } label: {
            Label { Text("Loki ja chat", bundle: .module) } icon: { Image(systemName: "text.bubble") }.font(.callout)
        }
        .padding(8)
        .background(.thinMaterial, in: RoundedRectangle(cornerRadius: 10))
        .confirmationDialog(String(localized: "Miksi ilmiannat viestin?", bundle: .module),
                            isPresented: Binding(get: { reportTarget != nil }, set: { if !$0 { reportTarget = nil } }),
                            titleVisibility: .visible, presenting: reportTarget) { m in
            ForEach(ReportReason.allCases, id: \.self) { r in
                Button(r.title) { actions.report(m, r) }
            }
            Button(String(localized: "Peruuta", bundle: .module), role: .cancel) {}
        } message: { m in
            Text(verbatim: "\(m.from.displayName): \(m.text)")
        }
        .alert(String(localized: "Estetäänkö käyttäjä?", bundle: .module),
               isPresented: Binding(get: { blockTarget != nil }, set: { if !$0 { blockTarget = nil } }),
               presenting: blockTarget) { u in
            Button(String(localized: "Estä", bundle: .module), role: .destructive) { actions.block(u) }
            Button(String(localized: "Peruuta", bundle: .module), role: .cancel) {}
        } message: { u in
            Text("\(u.displayName) ei voi enää lähettää sinulle viestejä, ja hänen viestinsä piilotetaan. Eston voi poistaa asetuksista.", bundle: .module)
        }
        .alert(String(localized: "Bannataanko katsoja?", bundle: .module),
               isPresented: Binding(get: { banTarget != nil }, set: { if !$0 { banTarget = nil } }),
               presenting: banTarget) { u in
            Button(String(localized: "Bannaa katsoja", bundle: .module), role: .destructive) { actions.banSpectator(u.id) }
            Button(String(localized: "Peruuta", bundle: .module), role: .cancel) {}
        } message: { u in
            Text("\(u.displayName) poistetaan pöydästä, eikä hän voi liittyä tähän pöytään uudelleen katsojaksi eikä pelaajaksi.", bundle: .module)
        }
    }

    private func sendChat() {
        let t = chatText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty else { return }
        actions.chat(t)
        chatText = ""
    }

    // MARK: Tulos

    private var isRoundGame: Bool { gameType == "laistokasino" }

    /// Jaon lopun pisteyhteenveto (sulkeutuu napista tai kun seuraavan jaon ensimmäinen siirto tehdään).
    private var dealSummaryOverlay: some View {
        ZStack {
            Color.black.opacity(0.55).ignoresSafeArea()
                .onTapGesture { showDealSummary = false }
                .accessibilityHidden(true)
            DealSummaryCard(deals: dealHistory, lowerIsBetter: isRoundGame, isRound: isRoundGame, name: seatName,
                            onClose: { showDealSummary = false })
        }
        .transition(.opacity)
    }

    private func resultOverlay(_ r: GameResult) -> some View {
        if let details = CasinoResultDetails.from(details: r.details) {
            return AnyView(casinoResultOverlay(r, details))
        }
        return AnyView(plainResultOverlay(r))
    }

    private func burnHistoryOverlay(_ history: BurnHistoryDetails) -> some View {
        ZStack {
            Color.black.opacity(0.55).ignoresSafeArea()
                .onTapGesture { showBurnHistory = false }
                .accessibilityHidden(true)
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    HStack {
                        Text("Poistopakka", bundle: .module).font(.title2.bold())
                        Spacer()
                        Button { showBurnHistory = false } label: {
                            Image(systemName: "xmark.circle.fill").font(.title2)
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(Text("Sulje", bundle: .module))
                    }
                    if !history.removedBeforeDeal.isEmpty {
                        burnHistoryGroup(
                            title: String(localized: "Poistettu ennen jakoa", bundle: .module),
                            cards: history.removedBeforeDeal,
                            burnCard: nil
                        )
                    }
                    ForEach(Array(history.burns.enumerated()), id: \.offset) { index, burn in
                        burnHistoryGroup(
                            title: String(localized: "Kaato \(index + 1)", bundle: .module),
                            cards: burn.cards,
                            burnCard: burn.burnCard
                        )
                    }
                }
                .padding(18)
            }
            .frame(maxWidth: 560, maxHeight: 620)
            .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 16))
            .padding()
        }
        .transition(.opacity)
    }

    private func burnHistoryGroup(title: String, cards: [Card], burnCard: Card?) -> some View {
        VStack(alignment: .leading, spacing: 7) {
            Text(title).font(.headline)
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 52), spacing: 8)], spacing: 8) {
                ForEach(Array(cards.enumerated()), id: \.offset) { _, card in
                    VStack(spacing: 3) {
                        CardFaceView(card: card, width: 46, finnishIndex: finnishIndex)
                        if card == burnCard {
                            Text("Kaatokortti", bundle: .module)
                                .font(.caption2.bold())
                                .foregroundStyle(.orange)
                        }
                    }
                }
            }
        }
        .padding(10)
        .background(.thinMaterial, in: RoundedRectangle(cornerRadius: 10))
    }

    private func casinoResultOverlay(_ r: GameResult, _ d: CasinoResultDetails) -> some View {
        ZStack {
            Color.black.opacity(0.55).ignoresSafeArea()
            DealSummaryCard(
                deals: d.deals, lowerIsBetter: d.lowerIsBetter, isRound: isRoundGame, name: seatName,
                header: AnyView(VStack(alignment: .leading, spacing: 4) {
                    Text("Peli päättyi", bundle: .module).font(.title2.bold())
                    Text(casinoTitle(r, d))
                    if !r.winners.isEmpty {
                        Text("Voittajat: \(r.winners.map(seatName).joined(separator: ", "))", bundle: .module).font(.callout.bold()).foregroundStyle(.green)
                    }
                }),
                footer: AnyView(HStack {
                    Button { showResult = false } label: { Text("Näytä pöytä", bundle: .module) }.buttonStyle(.bordered)
                    if !isSpectator { Button(action: actions.leave) { Text("Poistu", bundle: .module) }.buttonStyle(.bordered) }
                    if canRematch { Button(action: actions.rematch) { Text("Uusi peli", bundle: .module) }.buttonStyle(.borderedProminent) }
                    else { Button(action: actions.back) { Text("Takaisin lobbyyn", bundle: .module) }.buttonStyle(.borderedProminent) }
                })
            )
        }
        .transition(.opacity)
    }

    /// Otsikko pelaajien nimillä (engine tuntee vain paikkanumerot); palvelimen teksti jos ei voittajaa/häviäjää.
    private func casinoTitle(_ r: GameResult, _ d: CasinoResultDetails) -> String {
        guard let t = d.title(for: r) else { return EngineText.summary(r, name: seatName) }
        let names = t.seatGroups.map { $0.map(seatName).joined(separator: " + ") }.joined(separator: ", ")
        if t.isPlural {
            return t.lost
                ? String(localized: "\(names) hävisivät \(t.points) pisteellä", bundle: .module)
                : String(localized: "\(names) voittivat \(t.points) pisteellä", bundle: .module)
        }
        return t.lost
            ? String(localized: "\(names) hävisi \(t.points) pisteellä", bundle: .module)
            : String(localized: "\(names) voitti \(t.points) pisteellä", bundle: .module)
    }

    private func plainResultOverlay(_ r: GameResult) -> some View {
        ZStack {
            Color.black.opacity(0.55).ignoresSafeArea()
            VStack(spacing: 10) {
                Text("Peli päättyi", bundle: .module).font(.title2.bold())
                Text(EngineText.summary(r, name: seatName)).multilineTextAlignment(.center)
                if !r.winners.isEmpty {
                    Text("Voittajat: \(r.winners.map(seatName).joined(separator: ", "))", bundle: .module).font(.callout.bold()).foregroundStyle(.green)
                }
                if !r.losers.isEmpty {
                    Text("Häviäjät: \(r.losers.map(seatName).joined(separator: ", "))", bundle: .module).font(.callout.bold()).foregroundStyle(.red)
                }
                if let sc = r.scores {
                    VStack(alignment: .leading, spacing: 2) {
                        ForEach(Array(sc.enumerated()), id: \.offset) { i, v in
                            HStack { Text(seatName(i)); Spacer(); Text(SeatDisplay.scoreText(v)).monospacedDigit() }.font(.callout)
                        }
                    }
                    .padding(8).background(.quaternary, in: RoundedRectangle(cornerRadius: 8))
                }
                HStack {
                    Button { showResult = false } label: { Text("Näytä pöytä", bundle: .module) }.buttonStyle(.bordered)
                    if !isSpectator { Button(action: actions.leave) { Text("Poistu", bundle: .module) }.buttonStyle(.bordered) }
                    if canRematch { Button(action: actions.rematch) { Text("Uusi peli", bundle: .module) }.buttonStyle(.borderedProminent) }
                    else { Button(action: actions.back) { Text("Takaisin lobbyyn", bundle: .module) }.buttonStyle(.borderedProminent) }
                }
            }
            .padding(20)
            .frame(maxWidth: 380)
            .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 16))
            .padding()
        }
        .transition(.opacity)
    }
}

struct BurnHistoryDetails: Equatable, Sendable {
    struct Burn: Equatable, Sendable {
        let cards: [Card]
        let burnCard: Card?
    }

    let removedBeforeDeal: [Card]
    let burns: [Burn]

    static func from(details: JSONValue?) -> BurnHistoryDetails? {
        guard let details = details?.objectValue else { return nil }
        let removed = cards(details["removedBeforeDeal"])
        let burns = details["burnHistory"]?.arrayValue?.compactMap { value -> Burn? in
            guard let item = value.objectValue else { return nil }
            let group = cards(item["cards"])
            guard !group.isEmpty else { return nil }
            return Burn(cards: group, burnCard: item["burnCard"]?.stringValue.flatMap(Card.init))
        } ?? []
        guard !removed.isEmpty || !burns.isEmpty else { return nil }
        return BurnHistoryDetails(removedBeforeDeal: removed, burns: burns)
    }

    private static func cards(_ value: JSONValue?) -> [Card] {
        value?.arrayValue?.compactMap { $0.stringValue.flatMap(Card.init) } ?? []
    }
}

extension ReportReason {
    /// Syyn nimi käyttöliittymässä.
    var title: String {
        switch self {
        case .offensive: return String(localized: "Loukkaava sisältö", bundle: .module)
        case .harassment: return String(localized: "Häirintä", bundle: .module)
        case .spam: return String(localized: "Roskaviesti", bundle: .module)
        case .other: return String(localized: "Muu syy", bundle: .module)
        }
    }
}

/// Pienentää sisällön tarvittaessa niin, että se mahtuu annettuun alueeseen (ei koskaan suurenna).
/// Sisältö asetellaan alueen leveydelle ja mitataan luonnollisella korkeudellaan.
struct ScaledToFit<Content: View>: View {
    let available: CGSize
    var minScale: CGFloat = 0.3
    @ViewBuilder var content: () -> Content
    @State private var natural: CGSize = .zero

    private var scale: CGFloat {
        guard natural.height > 0, natural.width > 0 else { return 1 }
        return max(minScale, min(1, available.height / natural.height, available.width / natural.width))
    }

    var body: some View {
        content()
            .frame(width: available.width)
            .fixedSize(horizontal: false, vertical: true)
            .background(GeometryReader { g in
                Color.clear
                    .onAppear { natural = g.size }
                    .onChange(of: g.size) { _, new in natural = new }
            })
            .scaleEffect(scale)
            .frame(width: available.width, height: available.height)
    }
}
