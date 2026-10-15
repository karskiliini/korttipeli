import SwiftUI
import KorttipeliCore
import KorttipeliNet

struct ConnectionBanner: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        if model.connection != .connected {
            HStack(spacing: 8) {
                ProgressView().controlSize(.small)
                Text(text).font(.callout)
                Spacer()
            }
            .padding(10)
            .background(.orange.opacity(0.2), in: RoundedRectangle(cornerRadius: 10))
        }
    }

    private var text: String {
        switch model.connection {
        case .connecting(let n) where n > 0: return String(localized: "Yhdistetään uudelleen… (yritys \(n + 1))", bundle: .module)
        case .connecting: return String(localized: "Yhdistetään palvelimeen…", bundle: .module)
        default: return String(localized: "Ei yhteyttä palvelimeen. Yritetään uudelleen…", bundle: .module)
        }
    }
}

struct SettingsView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @AppStorage(CardIndex.storageKey) private var finnishIndex = false
    @AppStorage(CardIndex.fourColorKey) private var fourColor = false
    @AppStorage(BurnSound.storageKey) private var sounds = true
    @AppStorage(RuleHints.storageKey) private var rulePopups = true
    @AppStorage(DimPreference.storageKey) private var dimUnplayable = true
    @State private var confirmDelete = false

    var body: some View {
        @Bindable var model = model
        NavigationStack {
            Form {
                if let user = model.user {
                    Section(String(localized: "Tili", bundle: .module)) {
                        HStack(spacing: 12) {
                            AvatarBadge(avatarId: user.avatarId, name: user.displayName, size: 44)
                            Text(user.displayName).font(.headline)
                        }
                    }
                }
                Section {
                    Toggle(isOn: $finnishIndex) { Text("Suomalaiset indeksit (1, 11–13)", bundle: .module) }
                    Toggle(isOn: $fourColor) { Text("Nelivärinen pakka", bundle: .module) }
                    Toggle(isOn: $sounds) { Text("Äänet", bundle: .module) }
                    Toggle(isOn: $rulePopups) { Text("Näytä sääntöviestit laittomista siirroista", bundle: .module) }
                    Toggle(isOn: $dimUnplayable) { Text("Tummenna pelaamattomat kortit", bundle: .module) }
                } header: {
                    Text("Kortit", bundle: .module)
                }
                Section {
                    TextField("ws://localhost:8080", text: $model.serverURLString)
                        .autocorrectionDisabled()
                        #if os(iOS)
                        .textInputAutocapitalization(.never)
                        .keyboardType(.URL)
                        #endif
                    Button { model.reconnect() } label: { Text("Yhdistä uudelleen", bundle: .module) }
                } header: {
                    Text("Palvelin", bundle: .module)
                } footer: {
                    Text("Kehityksessä: ws://localhost:8080. Osoitteen vaihto tulee voimaan yhdistettäessä uudelleen.", bundle: .module)
                }
                Section {
                    if model.blockedUsers.isEmpty {
                        Text("Ei estettyjä käyttäjiä.", bundle: .module).foregroundStyle(.secondary)
                    } else {
                        ForEach(model.blockedUsers) { u in
                            HStack(spacing: 12) {
                                AvatarBadge(avatarId: u.avatarId, name: u.displayName, size: 32)
                                Text(u.displayName)
                                Spacer()
                                Button { Task { await model.unblock(userId: u.id) } } label: { Text("Poista esto", bundle: .module) }
                                    .buttonStyle(.borderless)
                            }
                            .swipeActions {
                                Button { Task { await model.unblock(userId: u.id) } } label: { Text("Poista esto", bundle: .module) }
                            }
                        }
                    }
                } header: {
                    Text("Estetyt käyttäjät", bundle: .module)
                } footer: {
                    Text("Estetyn käyttäjän chat-viestejä ei näytetä. Voit estää käyttäjän painamalla hänen viestiään pitkään pöydän chatissa.", bundle: .module)
                }
                Section {
                    Button(role: .destructive) {
                        dismiss()
                        model.signOut()
                    } label: { Text("Kirjaudu ulos", bundle: .module) }
                    Button(role: .destructive) {
                        confirmDelete = true
                    } label: { Text("Poista tili", bundle: .module) }
                    .disabled(model.isBusy)
                }
            }
            .formStyle(.grouped)
            .task { await model.loadBlocks() }
            .alert(String(localized: "Poistetaanko tili?", bundle: .module), isPresented: $confirmDelete) {
                Button(String(localized: "Poista tili pysyvästi", bundle: .module), role: .destructive) {
                    Task {
                        if await model.deleteAccount() { dismiss() }
                    }
                }
                Button(String(localized: "Peruuta", bundle: .module), role: .cancel) {}
            } message: {
                Text("Tilisi, kirjautumisesi ja ilmoitustilauksesi poistetaan pysyvästi, eikä sitä voi perua. Kesken olevissa peleissä paikkasi siirtyy botille.", bundle: .module)
            }
            .navigationTitle(String(localized: "Asetukset", bundle: .module))
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button(String(localized: "Valmis", bundle: .module)) { dismiss() } }
            }
        }
        #if os(macOS)
        .frame(minWidth: 420, minHeight: 360)
        #endif
    }
}
