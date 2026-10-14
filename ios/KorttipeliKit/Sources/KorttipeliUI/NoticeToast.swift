import SwiftUI
import KorttipeliCore

/// Lyhyt in-app-ilmoitus (table.notice).
public struct Toast: Equatable, Identifiable, Sendable {
    public let id: Int
    public var tableId: String?
    public var text: String
}

public enum NoticeText {
    /// Lyhyt suomenkielinen teksti ilmoituslajille; tuntemattomalle käytetään palvelimen viestiä.
    public static func text(for notice: TableNotice) -> String? {
        switch notice.kind {
        case .turnReminder: return "Vuorosi odottaa – pian aikaraja!"
        case .turnTimeout: return "Aika loppui – botti pelasi siirtosi."
        case .autopilotOn: return "Autopilotti päällä: botti pelaa puolestasi."
        case .autopilotOff: return "Autopilotti pois päältä."
        case .replacedByBot: return "Paikkasi siirtyi botille."
        case .unknown: return notice.message.isEmpty ? nil : notice.message
        }
    }
}

struct ToastBanner: View {
    let toast: Toast
    let onTap: () -> Void

    var body: some View {
        Text(toast.text)
            .font(.callout.weight(.medium))
            .multilineTextAlignment(.center)
            .padding(.horizontal, 16).padding(.vertical, 10)
            .background(.regularMaterial, in: Capsule())
            .shadow(radius: 4, y: 2)
            .padding(.top, 8)
            .onTapGesture(perform: onTap)
            .accessibilityAddTraits(.isStaticText)
    }
}
