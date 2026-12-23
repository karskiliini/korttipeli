import Foundation

/// Moottorin rakenteinen näyttöviesti (engine/src/core/msg.ts): avain + parametrit. Asiakas kääntää sen omalla kielellään
/// (`MsgRenderer`); palvelimen suomenkielinen teksti on varalla, jos viestiä ei ole tai avainta ei tunneta.
public struct Msg: Codable, Hashable, Sendable {
    public var key: String
    public var params: [String: JSONValue]

    public init(key: String, params: [String: JSONValue] = [:]) {
        self.key = key; self.params = params
    }

    enum CodingKeys: String, CodingKey { case key, params }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        key = try c.decode(String.self, forKey: .key)
        params = try c.decodeIfPresent([String: JSONValue].self, forKey: .params) ?? [:]
    }

    /// Lukee viestin raaka-JSONista (esim. tapahtuman `reasonMsg`); nil jos muoto ei täsmää.
    public init?(json: JSONValue?) {
        guard let obj = json?.objectValue, let key = obj["key"]?.stringValue else { return nil }
        self.key = key
        self.params = obj["params"]?.objectValue ?? [:]
    }
}

/// Msg-renderöijä: sama parametrisopimus kuin engine/src/core/msg.ts (`expandParams`/`renderMsgWith`).
///  - `*Card` korttikoodi, `*Cards` lista ", ", `*CardsSum` lista " + ", `*Suit` C/D/H/S, `*Rank` A,2..9,T,J,Q,K,
///    `*Key` toinen katalogiavain, `*Seats` "1,3" -> "paikka 1, paikka 3", `count` valitsee `.one`/`.other`.
///  - `turn` (1-pohjainen paikka) lisää tilarivin alkuun "Paikan N vuoro: " tai `turnFormat`in tuottaman alun.
public struct MsgRenderer {
    /// Mallin haku kielellä (nil = avainta ei ole).
    public var lookup: (String) -> String?
    /// Varasanakirja (suomi), jos avain puuttuu valitulta kieleltä.
    public var fallback: (String) -> String?

    public init(lookup: @escaping (String) -> String?, fallback: @escaping (String) -> String? = { _ in nil }) {
        self.lookup = lookup; self.fallback = fallback
    }

    /// Monikkoluokka (fi ja en: yksikkö vain 1).
    static func category(_ n: Double) -> String { n == 1 ? "one" : "other" }

    /// Malli avaimelle (huomioi `count`-monikon); nil jos avainta ei löydy kummastakaan sanakirjasta.
    func template(_ key: String, count: Double?) -> String? {
        for dict in [lookup, fallback] {
            if let n = count, let t = dict("\(key).\(Self.category(n))") ?? dict("\(key).other") { return t }
            if let t = dict(key) { return t }
        }
        return nil
    }

    func tr(_ key: String, _ params: [String: JSONValue] = [:]) -> String {
        let count: Double? = params["count"].flatMap { v in
            switch v {
            case .int(let i): return Double(i)
            case .double(let d): return d
            default: return nil
            }
        }
        guard let tpl = template(key, count: count) else { return key }
        return Self.interpolate(tpl, params)
    }

    static func interpolate(_ template: String, _ params: [String: JSONValue]) -> String {
        guard template.contains("{") else { return template }
        var out = ""
        var rest = Substring(template)
        while let open = rest.firstIndex(of: "{") {
            out += rest[rest.startIndex..<open]
            let after = rest.index(after: open)
            if let close = rest[after...].firstIndex(of: "}") {
                let name = String(rest[after..<close])
                let isWord = !name.isEmpty && name.allSatisfy { $0.isLetter || $0.isNumber || $0 == "_" }
                if isWord, let v = params[name] {
                    out += v.stringValue ?? v.compactDescription
                    rest = rest[rest.index(after: close)...]
                    continue
                }
            }
            out.append("{")
            rest = rest[after...]
        }
        out += rest
        return out
    }

    func cardName(_ code: String) -> String {
        let chars = Array(code)
        guard chars.count == 2 else { return code }   // virheellinen koodi ei saa kaataa asiakasta
        if code == "XR" || code == "XB" { return tr("eng.card.\(code)", [:]) }   // jokereilla on omat avaimet
        return tr("eng.card", ["suit": .string(tr("eng.suit.\(chars[1])")), "rank": .string(tr("eng.rank.\(chars[0])"))])
    }

    func expand(_ params: [String: JSONValue]) -> [String: JSONValue] {
        var out: [String: JSONValue] = [:]
        for (k, v) in params {
            guard let s = v.stringValue else { out[k] = v; continue }
            if k.hasSuffix("CardsSum") || k.hasSuffix("Cards") {
                let sep = k.hasSuffix("CardsSum") ? " + " : ", "
                out[k] = .string(s.isEmpty ? "" : s.split(separator: ",", omittingEmptySubsequences: false).map { cardName(String($0)) }.joined(separator: sep))
            } else if k.hasSuffix("Card") && s.count == 2 {
                out[k] = .string(cardName(s))
            } else if k.hasSuffix("Key") {
                out[k] = .string(tr(s))
            } else if k.hasSuffix("Seats") {
                out[k] = .string(s.split(separator: ",", omittingEmptySubsequences: false).map { tr("eng.common.seatLower", ["n": .string(String($0))]) }.joined(separator: ", "))
            } else if !s.isEmpty && k.hasSuffix("Suit") {
                out[k] = .string(tr("eng.suit.\(s)"))
            } else if !s.isEmpty && k.hasSuffix("Rank") {
                out[k] = .string(tr("eng.rank.\(s)"))
            } else {
                out[k] = v
            }
        }
        return out
    }

    /// Viestin teksti; `turnFormat(paikka0, loppuosa)` korvaa tilarivin alun (`turn`-parametri), tai nil = moottorin oma muoto.
    /// Palauttaa nil, jos viestin pääavainta ei tunneta (kutsuja käyttää silloin palvelimen suomenkielistä tekstiä).
    public func render(_ m: Msg, turnFormat: ((Int, String) -> String?)? = nil) -> String? {
        var rest = m.params
        let turn = rest.removeValue(forKey: "turn")?.intValue
        let count: Double? = rest["count"].flatMap { v in
            switch v {
            case .int(let i): return Double(i)
            case .double(let d): return d
            default: return nil
            }
        }
        guard template(m.key, count: count) != nil else { return nil }
        let text = tr(m.key, expand(rest))
        guard let turn else { return text }
        if let custom = turnFormat?(turn - 1, text) { return custom }
        return tr("eng.common.turn", ["seat": .int(turn), "rest": .string(text)])
    }
}

// MARK: - Tulosviesti pelaajien nimillä

public extension Msg {
    /// Paikkaparametrit, jotka tulosviestissä voidaan korvata nimillä (peilaa engine/src/core/msg.ts `NAMED_SEATS`):
    /// avain -> [paikkaparametri: nimiparametri].
    private static let namedSeats: [String: [String: String]] = {
        var m: [String: [String: String]] = [
            "eng.paskahousu.result.loser": ["seat": "seat"],
            "eng.ramina.result.win": ["seat": "seat"],
            "eng.ramina.result.winPot": ["seat": "seat"],
            "eng.ristiseiska.status.pending": ["from": "from", "to": "to"],
            "eng.ristiseiska.status.pending.ace": ["from": "from", "to": "to"],
            "eng.ristiseiska.status.start": ["seat": "seat"],
            "eng.ristiseiska.status.start.ace": ["seat": "seat"],
            "eng.ristiseiska.status.turn": ["seat": "seat"],
            "eng.ristiseiska.status.turn.ace": ["seat": "seat"],
            "eng.ristiseiska.result.win": ["seat": "seat"],
            "eng.ristiseiska.result.win.ace": ["seat": "seat"],
            "eng.ristiseiska.result.winScored": ["seat": "seat"],
            "eng.ristiseiska.result.winScored.ace": ["seat": "seat"],
            "eng.seiskanvaihto.result.win": ["seat": "seat"],
            "eng.seiskanvaihto.result.stalled": ["winnerSeats": "names"],
            "eng.marjapussi.result.pair.1": ["a": "a"],
            "eng.marjapussi.result.pair.2": ["a": "a", "b": "b"],
            "eng.marjapussi.result.seat.1": ["a": "a"],
            "eng.marjapussi.result.seat.2": ["a": "a", "b": "b"],
            "eng.marjapussi.result.seat.3": ["a": "a", "b": "b", "c": "c"],
        ]
        for k in ["kusilappi", "lappi", "kusi", "lost"] {
            m["eng.ristikontra.result.\(k)"] = ["w1": "w1", "w2": "w2", "l1": "l1", "l2": "l2"]
        }
        for k in ["match", "attackers", "declarers"] { m["eng.tractor.result.\(k)"] = ["w1": "w1", "w2": "w2"] }
        return m
    }()

    /// Paikka(luettelo) nimiksi: 5 -> nimi, "1,3" -> "A, C", "1+3" -> "A + C"; tuntematon muoto jää ennalleen.
    private static func seatNames(_ v: JSONValue, _ name: (Int) -> String) -> String? {
        if let n = v.intValue { return name(n - 1) }
        guard let s = v.stringValue else { return nil }
        let parts = s.split(omittingEmptySubsequences: false, whereSeparator: { $0 == "+" || $0 == "," })
        let nums = parts.compactMap { Int($0) }
        guard nums.count == parts.count, !nums.isEmpty else { return s }
        return nums.map { name($0 - 1) }.joined(separator: s.contains("+") ? " + " : ", ")
    }

    /// Tulosviestin `.named`-muoto (paikkanumerot korvattu `name`-funktion nimillä, paikka 0-pohjainen), tai nil jos viestille
    /// ei ole nimettyä muotoa. Kutsuja renderöi tuloksen; jos `.named`-mallia ei ole katalogissa, renderöinti palauttaa nil
    /// ja kutsuja näyttää alkuperäisen viestin.
    func named(_ name: (Int) -> String) -> Msg? {
        guard let map = Self.namedSeats[key] else { return nil }
        var p = params
        for (from, to) in map {
            guard let v = p.removeValue(forKey: from), let text = Self.seatNames(v, name) else { return nil }
            p[to] = .string(text)
        }
        return Msg(key: key + ".named", params: p)
    }
}
