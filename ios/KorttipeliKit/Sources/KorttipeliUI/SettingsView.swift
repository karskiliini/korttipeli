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
        case .connecting(let n) where n > 0: return "Yhdistetään uudelleen… (yritys \(n + 1))"
        case .connecting: return "Yhdistetään palvelimeen…"
        default: return "Ei yhteyttä palvelimeen. Yritetään uudelleen…"
        }
    }
}

struct SettingsView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @AppStorage(CardIndex.storageKey) private var finnishIndex = false
    @AppStorage(CardIndex.fourColorKey) private var fourColor = false

    var body: some View {
        @Bindable var model = model
        NavigationStack {
            Form {
                if let user = model.user {
                    Section("Tili") {
                        HStack(spacing: 12) {
                            AvatarBadge(avatarId: user.avatarId, name: user.displayName, size: 44)
                            Text(user.displayName).font(.headline)
                        }
                    }
                }
                Section {
                    Toggle(isOn: $finnishIndex) { Text("Suomalaiset indeksit (1, 11–13)", bundle: .module) }
                    Toggle(isOn: $fourColor) { Text("Nelivärinen pakka", bundle: .module) }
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
                    Button("Yhdistä uudelleen") { model.reconnect() }
                } header: {
                    Text("Palvelin")
                } footer: {
                    Text("Kehityksessä: ws://localhost:8080. Osoitteen vaihto tulee voimaan yhdistettäessä uudelleen.")
                }
                Section {
                    Button("Kirjaudu ulos", role: .destructive) {
                        dismiss()
                        model.signOut()
                    }
                }
            }
            .formStyle(.grouped)
            .navigationTitle("Asetukset")
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Valmis") { dismiss() } }
            }
        }
        #if os(macOS)
        .frame(minWidth: 420, minHeight: 360)
        #endif
    }
}
