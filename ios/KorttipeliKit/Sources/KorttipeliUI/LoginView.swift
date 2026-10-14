import SwiftUI
import KorttipeliCore

struct LoginView: View {
    @Environment(AppModel.self) private var model
    @State private var name = ""
    @State private var avatarId = Avatar.defaultAvatar.id
    @State private var showServer = false

    var body: some View {
        @Bindable var model = model
        ScrollView {
            VStack(spacing: 24) {
                VStack(spacing: 6) {
                    Image(systemName: "suit.spade.fill").font(.system(size: 54)).foregroundStyle(.green)
                    Text("Korttipeli", bundle: .module).font(.largeTitle.bold())
                    Text("Suomalaiset korttipelit verkossa", bundle: .module).foregroundStyle(.secondary)
                }
                .padding(.top, 32)

                VStack(alignment: .leading, spacing: 8) {
                    Text("Nimesi", bundle: .module).font(.headline)
                    TextField(String(localized: "Esim. Pelaaja", bundle: .module), text: $name)
                        .textFieldStyle(.roundedBorder)
                        .onSubmit(signIn)
                        #if os(iOS)
                        .textInputAutocapitalization(.words)
                        #endif
                }

                VStack(alignment: .leading, spacing: 8) {
                    Text("Hahmosi", bundle: .module).font(.headline)
                    AvatarPicker(selection: $avatarId)
                }

                VStack(spacing: 10) {
                    Button(action: signIn) {
                        HStack {
                            if model.isBusy { ProgressView().controlSize(.small) }
                            Text("Kirjaudu vieraana", bundle: .module).frame(maxWidth: .infinity)
                        }
                        .padding(.vertical, 6)
                    }
                    .buttonStyle(.borderedProminent)
                    .disabled(name.trimmingCharacters(in: .whitespaces).isEmpty || model.isBusy)
                    .keyboardShortcut(.defaultAction)

                    // TODO (vaihe 2.1/5): Sign in with Apple (AuthenticationServices) kun palvelimen /auth/apple on valmis.
                    Button {} label: {
                        Label { Text("Kirjaudu Apple-tunnuksella", bundle: .module) } icon: { Image(systemName: "apple.logo") }
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 6)
                    }
                    .buttonStyle(.bordered)
                    .disabled(true)
                    Text("Apple-kirjautuminen tulossa myöhemmin.", bundle: .module).font(.caption).foregroundStyle(.secondary)
                }

                DisclosureGroup("Palvelin", isExpanded: $showServer) {
                    VStack(alignment: .leading, spacing: 6) {
                        TextField("ws://localhost:8080", text: $model.serverURLString)
                            .textFieldStyle(.roundedBorder)
                            .autocorrectionDisabled()
                            #if os(iOS)
                            .textInputAutocapitalization(.never)
                            .keyboardType(.URL)
                            #endif
                        Text("Osoite muodossa ws://osoite:portti tai wss://osoite.", bundle: .module).font(.caption).foregroundStyle(.secondary)
                    }
                    .padding(.top, 6)
                }
            }
            .padding(24)
            .frame(maxWidth: 440)
            .frame(maxWidth: .infinity)
        }
        .onAppear {
            if name.isEmpty { name = model.lastDisplayName }
            avatarId = model.lastAvatarId
        }
    }

    private func signIn() {
        Task { await model.signInAsGuest(displayName: name, avatarId: avatarId) }
    }
}
