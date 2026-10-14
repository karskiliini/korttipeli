import SwiftUI
import KorttipeliUI

@main
struct KorttipeliApp: App {
    @State private var model = AppModel()

    var body: some Scene {
        WindowGroup {
            RootView(model: model)
        }
    }
}
