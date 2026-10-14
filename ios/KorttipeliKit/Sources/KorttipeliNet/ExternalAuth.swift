import Foundation

/// Mitkä ulkoiset kirjautumistavat on otettu käyttöön. Oletus: ei mitään (vain vieraskirjautuminen).
public struct AuthConfig: Equatable, Sendable {
    public var appleSignIn: Bool
    public var supabase: SupabaseConfig?

    public init(appleSignIn: Bool = false, supabase: SupabaseConfig? = nil) {
        self.appleSignIn = appleSignIn; self.supabase = supabase
    }

    public static let disabled = AuthConfig()

    /// Info.plist-avaimet: `KorttipeliAppleSignIn` (Bool), `KorttipeliSupabaseURL`, `KorttipeliSupabaseAnonKey` (String).
    /// Tyhjä tai ratkaisematon `$(...)`-arvo = pois käytöstä.
    public init(info: [String: Any]?) {
        func str(_ key: String) -> String? {
            guard let s = (info?[key] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines),
                  !s.isEmpty, !s.hasPrefix("$(") else { return nil }
            return s
        }
        let apple: Bool
        if let b = info?["KorttipeliAppleSignIn"] as? Bool { apple = b } else { apple = ["YES", "true", "1"].contains(str("KorttipeliAppleSignIn")) }
        self.init(appleSignIn: apple,
                  supabase: SupabaseConfig(url: str("KorttipeliSupabaseURL"), anonKey: str("KorttipeliSupabaseAnonKey")))
    }

    public static var current: AuthConfig { AuthConfig(info: Bundle.main.infoDictionary) }
}

public struct SupabaseConfig: Equatable, Sendable {
    public var url: URL
    public var anonKey: String

    public init(url: URL, anonKey: String) { self.url = url; self.anonKey = anonKey }

    /// nil jos jompikumpi puuttuu tai URL ei ole kelvollinen http(s)-osoite.
    public init?(url: String?, anonKey: String?) {
        guard let url, let anonKey, !anonKey.isEmpty,
              let u = URL(string: url.hasSuffix("/") ? String(url.dropLast()) : url),
              let scheme = u.scheme?.lowercased(), scheme == "https" || scheme == "http", u.host != nil else { return nil }
        self.init(url: u, anonKey: anonKey)
    }
}

/// Sähköpostikoodikirjautuminen (Supabase Auth, kertakäyttökoodi).
public protocol EmailAuthAPI: Sendable {
    /// Lähettää koodin sähköpostiin (luo käyttäjän tarvittaessa).
    func sendCode(email: String) async throws
    /// Tarkistaa koodin; palauttaa Supabasen access_tokenin (vaihdetaan `POST /auth/exchange`lla).
    func verifyCode(email: String, code: String) async throws -> String
}

/// Supabase Auth REST ilman SDK:ta (sama rajapinta kuin webissä).
public struct SupabaseAuthClient: EmailAuthAPI {
    public let config: SupabaseConfig
    private let session: URLSession

    public init(config: SupabaseConfig, session: URLSession = .shared) {
        self.config = config; self.session = session
    }

    private func post(_ path: String, _ body: [String: Any], failure: String) async throws -> Data {
        var req = URLRequest(url: config.url.appendingPathComponent("auth/v1/" + path))
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue(config.anonKey, forHTTPHeaderField: "apikey")
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, response): (Data, URLResponse)
        do { (data, response) = try await session.data(for: req) } catch { throw NetError.notConnected }
        guard let http = response as? HTTPURLResponse else { throw NetError.invalidResponse }
        guard (200..<300).contains(http.statusCode) else {
            throw NetError.http(status: http.statusCode,
                                message: http.statusCode == 429 ? NetText.string("Liian monta yritystä, yritä hetken kuluttua.") : failure)
        }
        return data
    }

    public func sendCode(email: String) async throws {
        _ = try await post("otp", ["email": email, "create_user": true], failure: NetText.string("Koodin lähetys epäonnistui, tarkista osoite."))
    }

    public func verifyCode(email: String, code: String) async throws -> String {
        let data = try await post("verify", ["type": "email", "email": email, "token": code],
                                  failure: NetText.string("Koodi on virheellinen tai vanhentunut."))
        struct Body: Decodable { var access_token: String? }
        guard let token = (try? JSONDecoder().decode(Body.self, from: data))?.access_token, !token.isEmpty else {
            throw NetError.invalidResponse
        }
        return token
    }
}
