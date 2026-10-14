import SwiftUI
import AuthenticationServices
import CryptoKit
import KorttipeliCore

struct LoginView: View {
    @Environment(AppModel.self) private var model
    @State private var name = ""
    @State private var avatarId = Avatar.defaultAvatar.id
    @State private var showServer = false
    @State private var email = ""
    @State private var code = ""
    @State private var codeSent = false
    @State private var appleRawNonce = ""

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

                    if model.authConfig.appleSignIn {
                        // Vaatii Sign in with Apple -capabilityn (ks. ios/README.md); ilman sitä avain `KorttipeliAppleSignIn` on false.
                        SignInWithAppleButton(.signIn) { request in
                            request.requestedScopes = []
                            // Toistohyökkäyksen esto: pyyntöön hashattu nonce, palvelimelle alkuperäinen.
                            let raw = Self.randomNonce()
                            appleRawNonce = raw
                            request.nonce = Self.sha256Hex(raw)
                        } onCompletion: { result in
                            handleApple(result)
                        }
                        .frame(height: 44)
                        .disabled(model.isBusy)
                    }
                }

                if model.authConfig.supabase != nil {
                    emailSection
                }

                DisclosureGroup(String(localized: "Palvelin", bundle: .module), isExpanded: $showServer) {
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

    private var emailSection: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Sähköposti", bundle: .module).font(.headline)
            TextField(String(localized: "Sähköposti", bundle: .module), text: $email)
                .textFieldStyle(.roundedBorder)
                .autocorrectionDisabled()
                .disabled(codeSent)
                #if os(iOS)
                .textInputAutocapitalization(.never)
                .keyboardType(.emailAddress)
                .textContentType(.emailAddress)
                #endif
            if codeSent {
                TextField(String(localized: "Koodi sähköpostista", bundle: .module), text: $code)
                    .textFieldStyle(.roundedBorder)
                    .autocorrectionDisabled()
                    #if os(iOS)
                    .keyboardType(.numberPad)
                    .textContentType(.oneTimeCode)
                    #endif
                    .onSubmit(verifyCode)
                Button(action: verifyCode) {
                    Text("Kirjaudu koodilla", bundle: .module).frame(maxWidth: .infinity).padding(.vertical, 6)
                }
                .buttonStyle(.borderedProminent)
                .disabled(code.trimmingCharacters(in: .whitespaces).isEmpty || model.isBusy)
                Button {
                    codeSent = false; code = ""
                } label: { Text("Vaihda osoite", bundle: .module) }
                .buttonStyle(.borderless)
            } else {
                Button(action: sendCode) {
                    Text("Lähetä koodi", bundle: .module).frame(maxWidth: .infinity).padding(.vertical, 6)
                }
                .buttonStyle(.bordered)
                .disabled(email.trimmingCharacters(in: .whitespaces).isEmpty || model.isBusy)
            }
        }
    }

    private func sendCode() {
        Task { codeSent = await model.sendEmailCode(email: email) }
    }

    private func verifyCode() {
        Task { await model.signInWithEmailCode(email: email, code: code) }
    }

    private func handleApple(_ result: Result<ASAuthorization, Error>) {
        switch result {
        case .success(let auth):
            let credential = auth.credential as? ASAuthorizationAppleIDCredential
            let token = credential?.identityToken
            let code = credential?.authorizationCode
            Task { await model.signInWithApple(identityToken: token, rawNonce: appleRawNonce, authorizationCode: code) }
        case .failure(let error):
            // Käyttäjän peruutus ei ole virhe.
            if (error as? ASAuthorizationError)?.code == .canceled { return }
            Task { await model.signInWithApple(identityToken: nil, rawNonce: nil) }
        }
    }

    static func randomNonce() -> String {
        var bytes = [UInt8](repeating: 0, count: 32)
        let status = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
        if status != errSecSuccess { bytes = (0..<32).map { _ in UInt8.random(in: 0...255) } }
        return bytes.map { String(format: "%02x", $0) }.joined()
    }

    static func sha256Hex(_ input: String) -> String {
        SHA256.hash(data: Data(input.utf8)).map { String(format: "%02x", $0) }.joined()
    }

    private func signIn() {
        Task { await model.signInAsGuest(displayName: name, avatarId: avatarId) }
    }
}
