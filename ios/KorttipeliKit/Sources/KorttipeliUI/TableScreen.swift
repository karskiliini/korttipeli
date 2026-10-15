import SwiftUI
import KorttipeliCore

/// Pöytäruutu: kytkee `TableView`n (esitys) `AppModel`iin (tila ja toiminnot).
struct TableScreen: View {
    @Environment(AppModel.self) private var model
    @AppStorage(CardIndex.storageKey) private var finnishIndex = false
    @AppStorage(CardIndex.fourColorKey) private var fourColor = false
    let tableId: String

    @State private var confirmLeave = false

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
            if let session {
                TableView(session: session, actions: TableActions(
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
                    banSpectator: { u in Task { await model.banSpectator(u, tableId: tableId) } }))
            } else {
                ProgressView { Text("Avataan pöytää…", bundle: .module) }.frame(maxHeight: .infinity)
            }
        }
        .navigationTitle(session?.table.map { Self.title($0, gameName: model.gameName($0.gameType, fallback: $0.gameName)) } ?? String(localized: "Pöytä", bundle: .module))
        .alert(String(localized: "Poistutaanko pöydästä?", bundle: .module), isPresented: $confirmLeave) {
            Button(String(localized: "Poistu", bundle: .module), role: .destructive) { Task { await model.leave(tableId) } }
            Button(String(localized: "Peruuta", bundle: .module), role: .cancel) {}
        } message: {
            Text("Peli on kesken. Poistuessasi botti ottaa paikkasi ja peli jatkuu ilman sinua.", bundle: .module)
        }
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Menu {
                    Toggle(isOn: $finnishIndex) { Text("Suomalaiset indeksit (1, 11–13)", bundle: .module) }
                    Toggle(isOn: $fourColor) { Text("Nelivärinen pakka", bundle: .module) }
                    Button(role: .destructive) { requestLeave() } label: { Text("Poistu pöydästä", bundle: .module) }
                } label: {
                    Label { Text("Valinnat", bundle: .module) } icon: { Image(systemName: "ellipsis.circle") }
                }
            }
        }
    }
}
