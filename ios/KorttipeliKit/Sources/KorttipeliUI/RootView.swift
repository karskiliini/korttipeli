import SwiftUI
import KorttipeliCore

/// Sovelluksen juurinäkymä: kirjautuminen tai lobby + pöytänavigaatio.
public struct RootView: View {
    @State private var model: AppModel

    public init(model: AppModel) {
        _model = State(initialValue: model)
    }

    public var body: some View {
        Group {
            switch model.phase {
            case .signedOut: LoginView()
            case .signedIn: MainView()
            }
        }
        .environment(model)
        .modifier(ReduceMotionInjector())
        .onOpenURL { _ = model.handle(url: $0) }
        .task {
            PushRouter.shared.attach(model)
            model.restoreSession()
            #if DEBUG
            await model.runDemoIfRequested()
            #endif
        }
        .overlay(alignment: .top) {
            if let toast = model.toast {
                ToastBanner(toast: toast) { model.dismissToast(id: toast.id) }
                    .transition(.move(edge: .top).combined(with: .opacity))
                    .task(id: toast.id) {
                        try? await Task.sleep(for: .seconds(4))
                        model.dismissToast(id: toast.id)
                    }
            }
        }
        .animation(.easeInOut(duration: 0.25), value: model.toast)
        .alert(String(localized: "Virhe", bundle: .module), isPresented: Binding(get: { model.errorMessage != nil }, set: { if !$0 { model.errorMessage = nil } })) {
            Button(role: .cancel) {} label: { Text("OK", bundle: .module) }
        } message: {
            Text(model.errorMessage ?? "")
        }
        #if os(macOS)
        .frame(minWidth: 560, minHeight: 520)
        #endif
    }
}

struct MainView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        @Bindable var model = model
        NavigationStack(path: $model.navigationPath) {
            LobbyView()
                .navigationDestination(for: String.self) { id in
                    TableScreen(tableId: id)
                }
        }
    }
}
