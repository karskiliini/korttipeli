import Foundation
import UserNotifications
import os
import KorttipeliCore
#if canImport(UIKit)
import UIKit
#elseif canImport(AppKit)
import AppKit
#endif

let pushLog = Logger(subsystem: "fi.korttipeli.app", category: "push")

/// Puhtaat apufunktiot push-ilmoitusten käsittelyyn (testattavissa ilman järjestelmää).
public enum PushPayload {
    /// APNs device token → pieni heksamerkkijono (palvelin vaatii 64–200 heksamerkkiä).
    public static func hexString(_ deviceToken: Data) -> String {
        deviceToken.map { String(format: "%02x", $0) }.joined()
    }

    /// Ilmoituksen userInfo → pöydän id (`tableId`, tai `deepLink`istä).
    public static func tableId(from userInfo: [AnyHashable: Any]) -> String? {
        if let link = deepLink(from: userInfo), let id = tableId(fromLink: link) { return id }
        if let id = userInfo["tableId"] as? String, !id.isEmpty { return id }
        return nil
    }

    /// Ilmoituksen userInfo → avattava deep link. `deepLink` ensisijainen; muuten rakennetaan `tableId`:stä.
    public static func deepLink(from userInfo: [AnyHashable: Any]) -> URL? {
        if let s = userInfo["deepLink"] as? String, let url = URL(string: s),
           url.scheme?.lowercased() == "korttipeli", tableId(fromLink: url) != nil {
            return url
        }
        if let id = userInfo["tableId"] as? String, !id.isEmpty,
           id.allSatisfy({ $0.isLetter || $0.isNumber || $0 == "-" || $0 == "_" }) {
            return URL(string: "korttipeli://table/\(id)")
        }
        return nil
    }

    static func tableId(fromLink url: URL) -> String? {
        var parts = url.pathComponents.filter { $0 != "/" }
        if let host = url.host(), !host.isEmpty { parts.insert(host, at: 0) }
        guard parts.count >= 2, parts[0] == "table" else { return nil }
        return parts[1]
    }
}

/// Järjestelmän push-toiminnot (lupa + APNs-rekisteröinti); testeissä korvataan mockilla.
@MainActor
public protocol PushPlatform {
    /// Pyytää ilmoitusluvan; true jos myönnetty.
    func requestAuthorization() async -> Bool
    /// Pyytää APNs-laitetokenin (tulos tulee AppDelegatelle → `PushRouter`).
    func registerForRemoteNotifications()
}

@MainActor
public struct SystemPushPlatform: PushPlatform {
    public init() {}

    public func requestAuthorization() async -> Bool {
        do {
            return try await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])
        } catch {
            pushLog.error("Ilmoituslupa epäonnistui: \(error.localizedDescription)")
            return false
        }
    }

    public func registerForRemoteNotifications() {
        #if canImport(UIKit)
        UIApplication.shared.registerForRemoteNotifications()
        #elseif canImport(AppKit)
        NSApplication.shared.registerForRemoteNotifications()
        #endif
    }
}

/// Silta AppDelegaten ja AppModelin välillä. Sovelluksen AppDelegate kutsuu tätä; `RootView` liittää mallin.
/// Tallettaa laitetokenin / napautetun linkin, jos ne saapuvat ennen mallia.
@MainActor
public final class PushRouter: NSObject, UNUserNotificationCenterDelegate {
    public static let shared = PushRouter()

    private weak var model: AppModel?
    private var pendingToken: Data?
    private var pendingLink: URL?
    private var installed = false

    /// Asettaa ilmoituskeskuksen delegaatin. Kutsu sovelluksen käynnistyessä (AppDelegate).
    public func install() {
        guard !installed else { return }
        installed = true
        UNUserNotificationCenter.current().delegate = self
    }

    public func attach(_ model: AppModel) {
        self.model = model
        if let t = pendingToken { pendingToken = nil; model.didRegisterForRemoteNotifications(deviceToken: t) }
        if let u = pendingLink { pendingLink = nil; model.handle(url: u) }
    }

    public func didRegister(deviceToken: Data) {
        if let model { model.didRegisterForRemoteNotifications(deviceToken: deviceToken) } else { pendingToken = deviceToken }
    }

    public func didFailToRegister(error: any Error) {
        if let model { model.didFailToRegisterForRemoteNotifications(error: error) }
        else { pushLog.error("APNs-rekisteröinti epäonnistui: \(error.localizedDescription)") }
    }

    func open(userInfo: [String: String]) {
        guard let url = PushPayload.deepLink(from: userInfo) else { return }
        if let model { model.handle(url: url) } else { pendingLink = url }
    }

    func shouldPresent(userInfo: [String: String]) -> Bool {
        model?.shouldPresentForeground(tableId: PushPayload.tableId(from: userInfo)) ?? true
    }

    // MARK: UNUserNotificationCenterDelegate

    private nonisolated static func strings(_ info: [AnyHashable: Any]) -> [String: String] {
        var out: [String: String] = [:]
        for key in ["deepLink", "tableId", "kind"] { if let v = info[key] as? String { out[key] = v } }
        return out
    }

    public nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter, willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping @Sendable (UNNotificationPresentationOptions) -> Void
    ) {
        let info = Self.strings(notification.request.content.userInfo)
        Task { @MainActor in
            completionHandler(PushRouter.shared.shouldPresent(userInfo: info) ? [.banner, .list, .sound] : [])
        }
    }

    public nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping @Sendable () -> Void
    ) {
        let info = Self.strings(response.notification.request.content.userInfo)
        let isDefault = response.actionIdentifier == UNNotificationDefaultActionIdentifier
        Task { @MainActor in
            if isDefault { PushRouter.shared.open(userInfo: info) }
            completionHandler()
        }
    }
}
