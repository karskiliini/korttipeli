import Foundation
import Testing
import KorttipeliCore
import KorttipeliNet
@testable import KorttipeliUI

/// Palvelimen rakenteiset viestit (srv.*): käännös asiakkaan kielellä, varateksti ja push-rekisteröinnin kieli.
@MainActor
@Suite("Palvelimen viestit (srv.*)")
struct ServerTextTests {
    private struct Row: Decodable {
        var msg: Msg
        var fi: String
        var en: String
    }

    /// Referenssi: protokollapaketin renderSrv (ios/tools/gen-srv-fixture.ts) tuottaa odotetut tekstit kaikille avaimille.
    @Test func matchesServerRendererInBothLanguages() throws {
        let rows = try JSONDecoder().decode([Row].self, from: UIFixture.data("server_msgs"))
        #expect(rows.count > 70)
        for r in rows {
            #expect(EngineText.text(r.msg, fallback: "FALLBACK", loc: .finnish) == r.fi, "fi \(r.msg.key)")
            #expect(EngineText.text(r.msg, fallback: "FALLBACK", loc: .english) == r.en, "en \(r.msg.key)")
            #expect(!r.en.contains("{"), Comment(rawValue: r.msg.key))
        }
    }

    @Test func describeUsesMsgThenFallback() {
        let m = Msg(key: "srv.table.notFound")
        let server = NetError.server(code: .notFound, message: "Pöytää ei löydy", msg: m)
        #expect(AppModel.describe(server, fallback: "x", loc: .english) == "Table not found")
        #expect(AppModel.describe(server, fallback: "x", loc: .finnish) == "Pöytää ei löydy")
        let http = NetError.http(status: 400, message: "Token puuttuu", msg: Msg(key: "srv.auth.tokenMissing"))
        #expect(AppModel.describe(http, fallback: "x", loc: .english) == "Token is missing")
        // ei msg:tä -> palvelimen teksti; tuntematon avain -> palvelimen teksti
        #expect(AppModel.describe(NetError.http(status: 400, message: "Vanha teksti"), fallback: "x", loc: .english) == "Vanha teksti")
        let unknown = NetError.server(code: .internal, message: "Palvelinvirhe", msg: Msg(key: "srv.uusi.avain"))
        #expect(AppModel.describe(unknown, fallback: "x", loc: .english) == "Palvelinvirhe")
    }

    @Test func wsErrorAndNoticeShowTranslatedText() {
        let h = Harness()
        h.model.handle(.error(reqId: nil, code: .rateLimited, message: "Liian monta viestiä", msg: Msg(key: "srv.ws.rateLimited")))
        #expect(h.model.errorMessage == EngineText.text(Msg(key: "srv.ws.rateLimited"), fallback: "", loc: .current))
        h.model.handle(.error(reqId: nil, code: .internal, message: "Vanha palvelin"))
        #expect(h.model.errorMessage == "Vanha palvelin")
        // tuntematon ilmoituslaji: msg käännetään, muuten message
        h.model.handle(.tableNotice(TableNotice(tableId: "A", kind: .unknown, seat: 0, message: "Uusi", msg: Msg(key: "srv.table.removed"))))
        #expect(h.model.toast?.text == EngineText.text(Msg(key: "srv.table.removed"), fallback: "", loc: .current))
        h.model.handle(.tableNotice(TableNotice(tableId: "A", kind: .unknown, seat: 0, message: "Uusi")))
        #expect(h.model.toast?.text == "Uusi")
    }

    @Test func pushRegistrationCarriesLanguage() async throws {
        let h = Harness(token: "saved")
        h.model.restoreSession()
        h.connect()
        h.model.didRegisterForRemoteNotifications(deviceToken: Data(repeating: 0xab, count: 32))
        let call = try await eventually { h.rest.pushCalls.first }
        #expect(call.lang == EventLoc.current.lang)
        #expect(call.lang == "fi" || call.lang == "en")
    }
}
