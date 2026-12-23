import SwiftUI
import KorttipeliCore

/// Pöytäruutu: kytkee `TableView`n (esitys) `AppModel`iin (tila ja toiminnot).
struct TableScreen: View {
    @Environment(AppModel.self) private var model
    @AppStorage(CardIndex.storageKey) private var finnishIndex = false
    @AppStorage(CardIndex.fourColorKey) private var fourColor = false
    @AppStorage(RuleHints.storageKey) private var rulePopups = true
    @Environment(\.kpReduceMotion) private var reduceMotion
    @State private var drawerOpen = false
    @State private var showGuide = false
    @State private var rulePopup: RulePopupItem?
    @State private var popupTask: Task<Void, Never>?
    let tableId: String

    @State private var confirmLeave = false
    struct RulePopupItem: Equatable { var id: Int; var text: String }

    private var session: TableSession? { model.sessions[tableId] }

    /// Kesken pelin istuva pelaaja vahvistaa poistumisen (botti ottaa paikan); muuten poistutaan heti.
    private func requestLeave() {
        let s = session
        let seated = s?.mySeat != nil && s?.spectating != true
        if seated && s?.table?.status == .playing && s?.result == nil { confirmLeave = true }
        else { Task { await model.leave(tableId) } }
    }

    static func title(_ t: TableSummary, gameName: String) -> String {
        t.number.map { String(localized: "\(gameName), pöytä \($0)", bundle: .module) } ?? gameName
    }

    var body: some View {
        VStack(spacing: 0) {
            ConnectionBanner().padding(.horizontal, 8)
            // Sääntö-toast pöydän ulkopuolella (oma rivi pöydän yläpuolella): ei peitä pöytää eikä kättä.
            if let p = rulePopup, rulePopups {
                RulePopupView(text: p.text, onClose: { rulePopup = nil })
                    .id(p.id)
                    .transition(reduceMotion ? .opacity : .move(edge: .top).combined(with: .opacity))
            }
            if let session {
                TableView(session: session, pileInspectDefault: session.table.flatMap { model.game($0.gameType)?.pileInspectDefault } ?? false, actions: TableActions(
                    move: { m in Task { await model.sendMove(m, tableId: tableId) } },
                    chat: { t in Task { await model.sendChat(t, tableId: tableId) } },
                    rematch: { Task { await model.rematch(tableId) } },
                    leave: { requestLeave() },
                    start: { Task { await model.startTable(tableId) } },
                    addBot: { Task { await model.addBot(tableId) } },
                    back: { model.navigationPath.removeAll { $0 == tableId } },
                    selfId: model.user?.id,
                    report: { m, r in Task { await model.report(message: m, reason: r) } },
                    block: { u in Task { await model.block(user: u) } },
                    muteSpectator: { u, muted in Task { await model.muteSpectator(u, muted: muted, tableId: tableId) } },
                    banSpectator: { u in Task { await model.banSpectator(u, tableId: tableId) } },
                    explain: { cards in await explainIllegal(cards) },
                    attempt: { move in await attempt(move) },
                    finishStep: { seq in model.finishStep(tableId, seq: seq) },
                    startStepIfIdle: { model.startStepIfIdle(tableId) },
                    fastForwardIfBacklogged: { model.fastForwardIfBacklogged(tableId) },
                    devCheck: { seq, hand in
                        #if DEBUG
                        model.sendDevCheck(tableId, seq: seq, hand: hand)
                        #endif
                    }))
            } else {
                ProgressView { Text("Avataan pöytää…", bundle: .module) }.frame(maxHeight: .infinity)
            }
        }
        .navigationTitle(session?.table.map { Self.title($0, gameName: model.gameName($0.gameType, fallback: $0.gameName)) } ?? String(localized: "Pöytä", bundle: .module))
        #if os(iOS)
        // Inline-otsikko: suuri otsikko piirtyisi pöydän yläpuolelle lisätyn sääntö-toastin päälle (livehavainto, SE).
        .navigationBarTitleDisplayMode(.inline)
        #endif
        .alert(String(localized: "Poistutaanko pöydästä?", bundle: .module), isPresented: $confirmLeave) {
            Button(String(localized: "Poistu", bundle: .module), role: .destructive) { Task { await model.leave(tableId) } }
            Button(String(localized: "Peruuta", bundle: .module), role: .cancel) {}
        } message: {
            Text("Peli on kesken. Poistuessasi botti ottaa paikkasi ja peli jatkuu ilman sinua.", bundle: .module)
        }
        .animation(reduceMotion ? nil : .snappy(duration: 0.3), value: rulePopup)
        .overlay {
            OptionsDrawer(isOpen: $drawerOpen, onOpenRules: { drawerOpen = false; showGuide = true },
                          onLeave: { drawerOpen = false; requestLeave() })
        }
        .sheet(isPresented: $showGuide) {
            if let t = session?.table {
                let game = model.game(t.gameType)
                let settings = TableSettingsSummary.lines(game: game, table: t)
                RulesGuideView(gameId: t.gameType, gameName: model.gameName(t.gameType, fallback: t.gameName), settings: settings)
            }
        }
        .toolbar {
            #if os(iOS)
            // Pitkä otsikko (esim. "Laistokasino, pöytä 10") ei katkea kapealla näytöllä: pienenee tarvittaessa.
            ToolbarItem(placement: .principal) {
                Text(session?.table.map { Self.title($0, gameName: model.gameName($0.gameType, fallback: $0.gameName)) } ?? String(localized: "Pöytä", bundle: .module))
                    .font(.headline).lineLimit(1).minimumScaleFactor(0.6)
            }
            #endif
            ToolbarItem(placement: .primaryAction) {
                // Säännöt-nappi aina näkyvissä: avaa sääntöoppaan kesken pelin (peli ei keskeydy).
                Button { showGuide = true } label: {
                    Label { Text("Säännöt", bundle: .module) } icon: { Image(systemName: "book") }
                }
                .accessibilityIdentifier("rulesButton")
            }
            ToolbarItem(placement: .primaryAction) {
                Button { drawerOpen = true } label: {
                    Label { Text("Valinnat", bundle: .module) } icon: { Image(systemName: "ellipsis.circle") }
                }
            }
        }
    }

    /// Laiton yritys palvelimelle: sääntö-popup (jos päällä) ja paluuarvo hylkäysanimaatiolle.
    private func explainIllegal(_ cards: [Card]) async -> Bool {
        guard let move = RuleHints.attemptMove(session?.view?.legalMoves ?? [], cards: cards, gameId: session?.table?.gameType),
              let msg = await model.explainIllegal(move: move, tableId: tableId) else { return false }
        return showRule(msg)
    }

    /// Lähettää kootun siirron; hylätystä näytetään sääntö popupina, tai pöydän viestirivillä kun popupit ovat pois.
    private func attempt(_ move: JSONValue) async -> Bool {
        guard let msg = await model.attemptMove(move, tableId: tableId, showsRule: !rulePopups) else { return false }
        return showRule(msg)
    }

    private func showRule(_ msg: Msg) -> Bool {
        let text = EngineText.text(msg, fallback: "")
        guard !text.isEmpty else { return false }
        if rulePopups {
            rulePopup = RulePopupItem(id: (rulePopup?.id ?? 0) + 1, text: text)
            popupTask?.cancel()
            let id = rulePopup?.id
            popupTask = Task {
                try? await Task.sleep(for: .seconds(RuleHints.popupSeconds))
                if !Task.isCancelled, rulePopup?.id == id { rulePopup = nil }
            }
        }
        return true
    }
}
