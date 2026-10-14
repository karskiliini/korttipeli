import SwiftUI

/// Reduce Motion -valinta: järjestelmäasetus TAI testiohitus (käynnistysargumentti `-kpReduceMotion` tai ympäristömuuttuja
/// `KP_REDUCE_MOTION=1`; vain DEBUG-buildeissa, simulaattoritarkistuksia varten).
enum MotionPreference {
    static func resolve(system: Bool, arguments: [String], environment: [String: String]) -> Bool {
        if system { return true }
        return arguments.contains("-kpReduceMotion") || environment["KP_REDUCE_MOTION"] == "1"
    }

    static func current(system: Bool) -> Bool {
        #if DEBUG
        resolve(system: system, arguments: ProcessInfo.processInfo.arguments, environment: ProcessInfo.processInfo.environment)
        #else
        system
        #endif
    }
}

private struct KPReduceMotionKey: EnvironmentKey { static let defaultValue = false }

extension EnvironmentValues {
    /// Todellinen Reduce Motion (järjestelmä + testiohitus). Asetetaan `ReduceMotionInjector`illa juurinäkymässä.
    var kpReduceMotion: Bool {
        get { self[KPReduceMotionKey.self] }
        set { self[KPReduceMotionKey.self] = newValue }
    }
}

struct ReduceMotionInjector: ViewModifier {
    @Environment(\.accessibilityReduceMotion) private var system
    func body(content: Content) -> some View {
        content.environment(\.kpReduceMotion, MotionPreference.current(system: system))
    }
}

extension Animation {
    /// `nil` (ei animaatiota) kun Reduce Motion on päällä.
    func unless(_ reduce: Bool) -> Animation? { reduce ? nil : self }
}
