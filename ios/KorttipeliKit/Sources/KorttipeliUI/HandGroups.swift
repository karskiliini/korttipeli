import CoreGraphics
import KorttipeliCore

/// Risti-seiskan käden järjestys (rules/risti-seiska.md "Käden järjestys"): maat ryhmiksi ja kunkin maan sisällä suuruusjärjestys.
/// Maaryhmää voi siirtää vetämällä käden alalaidasta (vain asiakkaan näkymä). Puhdas logiikka; näkymä (TableView.handView) syöttää sijainnit.
enum HandGroups {
    static let defaultSuitOrder: [Suit] = SevensBoard.suitOrder

    /// Maan sisäinen suuruus: ässä alimmaisena (A=1) tai ylimmäisenä (A=14).
    static func rankKey(_ c: Card, aceHigh: Bool) -> Int { c.rank == 1 && aceHigh ? 14 : c.rank }

    /// Kortit maaryhmittäin `suitOrder`in mukaan, ryhmän sisällä suuruusjärjestyksessä.
    static func sorted(_ hand: [Card], suitOrder: [Suit], aceHigh: Bool) -> [Card] {
        let order = normalized(suitOrder)
        return hand.enumerated().sorted { a, b in
            let sa = order.firstIndex(of: a.element.suit) ?? 0, sb = order.firstIndex(of: b.element.suit) ?? 0
            if sa != sb { return sa < sb }
            let ra = rankKey(a.element, aceHigh: aceHigh), rb = rankKey(b.element, aceHigh: aceHigh)
            return ra != rb ? ra < rb : a.offset < b.offset
        }.map(\.element)
    }

    /// Täydentää järjestyksen kaikilla neljällä maalla (tuntematon/puuttuva maa loppuun oletusjärjestyksessä).
    static func normalized(_ order: [Suit]) -> [Suit] {
        var out: [Suit] = []
        for s in order + defaultSuitOrder where !out.contains(s) { out.append(s) }
        return out
    }

    struct Group: Equatable {
        var suit: Suit
        var start: Int
        var count: Int
    }

    /// Peräkkäiset samanmaiset kortit (käsi on jo ryhmitelty).
    static func groups(_ hand: [Card]) -> [Group] {
        var out: [Group] = []
        for (i, c) in hand.enumerated() {
            if let last = out.last, last.suit == c.suit { out[out.count - 1].count += 1 }
            else { out.append(Group(suit: c.suit, start: i, count: 1)) }
        }
        return out
    }

    /// Maaryhmän vetäminen: uusi maajärjestys, kun `moving`-maan ryhmän vasen reuna on x:ssä (viuhkan koordinaatit).
    /// Ryhmä siirtyy toisen ryhmän ohi, kun sen keskikohta ylittää tuon ryhmän keskikohdan (alkuperäisessä asettelussa `order`).
    static func reordered(order: [Suit], counts: [Suit: Int], moving: Suit, left: CGFloat,
                          step: CGFloat, cardWidth: CGFloat) -> [Suit] {
        let order = normalized(order)
        let n = counts[moving] ?? 0
        guard n > 0 else { return order }
        func width(_ c: Int) -> CGFloat { CGFloat(c - 1) * step + cardWidth }
        let center = left + width(n) / 2
        var idx = 0
        var passed: [Suit] = []
        var presentOthers: [Suit] = []
        for s in order {
            let c = counts[s] ?? 0
            guard c > 0 else { continue }
            if s != moving {
                presentOthers.append(s)
                let mid = CGFloat(idx) * step + width(c) / 2
                if mid < center { passed.append(s) }
            }
            idx += c
        }
        let others = order.filter { $0 != moving }
        var result = others
        let at: Int
        if passed.count >= presentOthers.count {
            at = presentOthers.last.flatMap { others.firstIndex(of: $0) }.map { $0 + 1 } ?? 0
        } else {
            at = others.firstIndex(of: presentOthers[passed.count]) ?? 0
        }
        result.insert(moving, at: at)
        return result
    }

    /// Ryhmän vasen reuna vedon aikana: alkupaikka + siirtymä, pidettynä käden sisällä.
    static func dragLeft(startLeft: CGFloat, dx: CGFloat, groupWidth: CGFloat, total: CGFloat) -> CGFloat {
        min(max(0, startLeft + dx), max(0, total - groupWidth))
    }

    /// Veto alkaa käden alalaidasta (viuhkan korkeudesta alin `fraction`).
    static func isGrabZone(y: CGFloat, height: CGFloat, fraction: CGFloat = 0.3) -> Bool {
        height > 0 && y >= height * (1 - fraction)
    }
}

/// Meneillään oleva maaryhmän veto (näkymän tila).
struct GroupDrag: Equatable {
    var suit: Suit
    /// Ryhmän vasen reuna vedon alussa ja siirtymä.
    var startLeft: CGFloat
    var dx: CGFloat
    /// Järjestys, joka tulee voimaan, jos ryhmä pudotetaan nyt.
    var tentative: [Suit]
}
