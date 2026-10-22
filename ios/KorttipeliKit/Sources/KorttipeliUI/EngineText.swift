import Foundation
import KorttipeliCore

/// Moottorin näyttötekstit (Msg) asiakkaan kielellä. Mallit ovat String Catalogissa avaimilla `eng.*`
/// (fi + en, sama sisältö kuin engine/src/i18n/msg-fi.ts ja msg-en.ts); jos viestiä tai avainta ei ole,
/// näytetään palvelimen suomenkielinen teksti.
enum EngineText {
    private static let missing = "\u{1}missing\u{1}"

    static func renderer(_ loc: EventLoc) -> MsgRenderer {
        let fi = EventLoc.finnish
        func find(_ l: EventLoc, _ key: String) -> String? {
            let v = l.bundle.localizedString(forKey: key, value: missing, table: nil)
            // Avaimeton käännös palautuu avaimena (lähdekielen oletus): käsitellään puuttuvana.
            return v == missing || v == key ? nil : v
        }
        return MsgRenderer(lookup: { find(loc, $0) }, fallback: { find(fi, $0) })
    }

    /// Msg kielellä `loc`; `fallback` jos viestiä ei ole tai sen avain on tuntematon.
    static func text(_ m: Msg?, fallback: String, loc: EventLoc = .current) -> String {
        guard let m, let t = renderer(loc).render(m) else { return fallback }
        return t
    }

    static func text(json: JSONValue?, fallback: String, loc: EventLoc = .current) -> String {
        text(Msg(json: json), fallback: fallback, loc: loc)
    }

    static func label(_ pile: PileView, loc: EventLoc = .current) -> String { text(pile.labelMsg, fallback: pile.label, loc: loc) }
    static func label(_ move: LabeledMove, loc: EventLoc = .current) -> String { text(move.labelMsg, fallback: move.label, loc: loc) }
    /// Siirtopainikkeen lyhyt teksti: kolmen tai useamman kortin lista (`*Cards`-parametri) tiivistetään
    /// ("Lyö 4 × kuningas" / "Lyö 3 korttia"), jottei painike levennä pöytää. Täysi teksti kuuluu `label(_:)`:sta
    /// saavutettavuusotsikkoon.
    static func buttonLabel(_ move: LabeledMove, loc: EventLoc = .current) -> String {
        guard let m = move.labelMsg else { return label(move, loc: loc) }
        let r = renderer(loc)
        var p = m.params
        var changed = false
        for (k, v) in m.params where k.hasSuffix("Cards") {
            guard let s = v.stringValue else { continue }
            let codes = s.split(separator: ",", omittingEmptySubsequences: false).map(String.init)
            guard codes.count >= 3, codes.allSatisfy({ $0.count == 2 }) else { continue }
            let ranks = Set(codes.map { $0.first! })
            var short = loc.string("\(codes.count) korttia")
            if ranks.count == 1, let name = r.render(Msg(key: "eng.rank.\(codes[0].first!)")) {
                short = "\(codes.count) × \(name)"
            }
            p[k] = .string(short)   // ei pilkkua eikä 2-merkkistä koodia -> renderöijä jättää sellaisenaan
            changed = true
        }
        guard changed, let t = r.render(Msg(key: m.key, params: p)) else { return label(move, loc: loc) }
        return t
    }
    static func summary(_ result: GameResult, loc: EventLoc = .current) -> String { text(result.summaryMsg, fallback: result.summary, loc: loc) }

    /// Tulosviesti pelaajien nimillä (`name` = paikka 0-pohjaisesti nimeksi): jos viestille on `.named`-malli, paikkanumerot
    /// korvataan nimillä; muuten kuten `text`.
    static func text(_ m: Msg?, fallback: String, name: (Int) -> String, loc: EventLoc = .current) -> String {
        if let named = m?.named(name), let t = renderer(loc).render(named) { return t }
        return text(m, fallback: fallback, loc: loc)
    }

    static func summary(_ result: GameResult, name: (Int) -> String, loc: EventLoc = .current) -> String {
        text(result.summaryMsg, fallback: result.summary, name: name, loc: loc)
    }

    /// Tilarivi. Vuoroparametrilla alkava viesti muotoillaan "Sinun vuorosi: …" / "Vuorossa <nimi>: …" (kuten web);
    /// muuten moottorin oma "Paikan N vuoro: …".
    static func status(_ base: BaseView?, mySeat: Int?, nameOf: @escaping (Int) -> String?, loc: EventLoc = .current) -> String {
        guard let base else { return "" }
        guard let m = base.statusMsg else { return base.status ?? "" }
        let turnFormat: (Int, String) -> String? = { seat, rest in
            if seat == mySeat { return loc.string("Sinun vuorosi: \(rest)") }
            return nameOf(seat).map { loc.string("Vuorossa \($0): \(rest)") }
        }
        // Pelin päätyttyä tilarivi = tulosviesti: paikkanumerot nimillä kuten tulosikkunassa.
        if let named = m.named({ nameOf($0) ?? loc.string("Paikka \($0 + 1)") }), let t = renderer(loc).render(named) { return t }
        return renderer(loc).render(m, turnFormat: turnFormat) ?? base.status ?? ""
    }
}
