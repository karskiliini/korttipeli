import Foundation
import Testing
import KorttipeliCore
import KorttipeliNet
@testable import KorttipeliUI

@MainActor
@Suite("Push, toast ja istunto")
struct PushTests {
    @Test func deviceTokenToHex() {
        #expect(PushPayload.hexString(Data([0x00, 0x0f, 0xab, 0xff])) == "000fabff")
        let long = Data((0..<32).map { UInt8($0) })
        let hex = PushPayload.hexString(long)
        #expect(hex.count == 64 && hex.allSatisfy(\.isHexDigit))
    }

    @Test func deepLinkFromUserInfo() {
        let info: [AnyHashable: Any] = ["aps": ["alert": ["body": "x"]], "deepLink": "korttipeli://table/abc-1", "tableId": "zzz", "kind": "turn"]
        #expect(PushPayload.deepLink(from: info)?.absoluteString == "korttipeli://table/abc-1")
        #expect(PushPayload.tableId(from: info) == "abc-1")
        // pelkkä tableId
        #expect(PushPayload.deepLink(from: ["tableId": "t9"])?.absoluteString == "korttipeli://table/t9")
        // virheellinen / vieras linkki ei kelpaa
        #expect(PushPayload.deepLink(from: ["deepLink": "https://evil.example/table/1"]) == nil)
        #expect(PushPayload.deepLink(from: ["tableId": "../x"]) == nil)
        #expect(PushPayload.deepLink(from: [:]) == nil)
    }

    @Test func permissionAskedOnlyOnFirstJoin() async {
        let h = Harness(token: "saved")
        h.model.restoreSession()
        h.connect()
        #expect(h.push.authRequests == 0)   // ei heti käynnistyksessä
        #expect(h.push.registerCalls == 0)
        await h.model.join("T1")
        #expect(h.push.authRequests == 1)
        #expect(h.push.registerCalls == 1)
        await h.model.join("T2")
        #expect(h.push.authRequests == 1)
    }

    @Test func deniedPermissionDoesNotRegister() async {
        let h = Harness(token: "saved")
        h.push.granted = false
        h.model.restoreSession()
        h.connect()
        await h.model.join("T1")
        #expect(h.push.authRequests == 1 && h.push.registerCalls == 0)
    }

    @Test func deviceTokenIsPostedToServer() async throws {
        let h = Harness(token: "saved")
        h.model.restoreSession()
        h.connect()
        h.model.didRegisterForRemoteNotifications(deviceToken: Data(repeating: 0xab, count: 32))
        let call = try await eventually { h.rest.pushCalls.first }
        #expect(call.token == String(repeating: "ab", count: 32))
        #expect(call.bearer == "saved")
        #expect(call.environment == PushEnvironment.current)
        // sama token + sessio ei lähde uudelleen
        h.model.registerPushIfPossible()
        try await Task.sleep(for: .milliseconds(30))
        #expect(h.rest.pushCalls.count == 1)
    }

    @Test func push401ExpiresSession() async throws {
        let h = Harness(token: "saved")
        h.rest.pushResult = .failure(.http(status: 401, message: ""))
        h.model.restoreSession()
        h.connect()
        h.model.didRegisterForRemoteNotifications(deviceToken: Data(repeating: 1, count: 32))
        try await eventually { h.model.phase == .signedOut ? true : nil }
        #expect(h.tokens.load() == nil)
        #expect(h.model.errorMessage == String(localized: "Istunto vanheni, kirjaudu uudelleen", bundle: .module))
    }

    @Test func foregroundPresentationSuppressedForOpenTable() {
        let h = Harness()
        h.model.openTable("A")
        #expect(h.model.shouldPresentForeground(tableId: "A") == false)
        #expect(h.model.shouldPresentForeground(tableId: "B") == true)
        #expect(h.model.shouldPresentForeground(tableId: nil) == true)
    }

    @Test func notificationTapOpensTable() async throws {
        let h = Harness(token: "saved")
        h.model.restoreSession()
        h.connect()
        let url = try #require(PushPayload.deepLink(from: ["deepLink": "korttipeli://table/xyz"]))
        h.model.handle(url: url)
        #expect(h.model.navigationPath == ["xyz"])
    }

    @Test func noticeShowsLocalizedToast() {
        // Teksti tulee String Catalogista (lähde fi, käännös en); odotettu arvo haetaan samasta katalogista.
        let h = Harness()
        h.model.handle(.tableNotice(TableNotice(tableId: "A", kind: .turnReminder, seat: 0, message: "x")))
        #expect(h.model.toast?.text == String(localized: "Vuorosi odottaa – pian aikaraja!", bundle: .module))
        #expect(h.model.toast?.tableId == "A")
        let id = h.model.toast!.id
        h.model.handle(.tableNotice(TableNotice(tableId: "A", kind: .autopilotOn, seat: 0, message: "")))
        #expect(h.model.toast?.text == String(localized: "Autopilotti päällä: botti pelaa puolestasi.", bundle: .module))
        h.model.dismissToast(id: id)   // vanha id ei sulje uutta
        #expect(h.model.toast != nil)
        h.model.dismissToast()
        #expect(h.model.toast == nil)
        for kind in [TableNoticeKind.turnTimeout, .autopilotOff, .replacedByBot] {
            h.model.handle(.tableNotice(TableNotice(tableId: "A", kind: kind, seat: 0, message: "")))
            #expect(h.model.toast?.text.isEmpty == false)
        }
    }

    @Test func closedUnauthorizedSignsOut() {
        let h = Harness(token: "old")
        h.model.restoreSession()
        h.connect()
        h.model.handle(.closed(.unauthorized))
        #expect(h.model.phase == .signedOut)
        #expect(h.tokens.load() == nil)
        #expect(h.model.errorMessage == String(localized: "Istunto vanheni, kirjaudu uudelleen", bundle: .module))
    }

    @Test func closedReplacedKeepsSessionAndShowsMessage() {
        let h = Harness(token: "tok")
        h.model.restoreSession()
        h.connect()
        h.model.handle(.closed(.replaced))
        #expect(h.model.phase == .signedIn)
        #expect(h.tokens.load() == "tok")
        #expect(h.model.connection == .disconnected)
        #expect(h.model.errorMessage != nil)
    }
}
