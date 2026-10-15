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
        case .turnReminder: return String(localized: "Vuorosi odottaa – pian aikaraja!", bundle: .module)
        case .turnTimeout: return String(localized: "Aika loppui – botti pelasi siirtosi.", bundle: .module)
        case .autopilotOn: return String(localized: "Autopilotti päällä: botti pelaa puolestasi.", bundle: .module)
        case .autopilotOff: return String(localized: "Autopilotti pois päältä.", bundle: .module)
        case .replacedByBot: return String(localized: "Paikkasi siirtyi botille.", bundle: .module)
        case .unknown:
            let text = EngineText.text(notice.msg, fallback: notice.message)
            return text.isEmpty ? nil : text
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
