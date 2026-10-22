import Foundation
import KorttipeliCore

/// Jakoportti (SPEC §10 "Jakoanimaatio"): kortti saa näkyä kädessä (oma käsi, vastustajan selät, pöytään jaettava pino) vasta, kun
/// sen lento pakasta on laskeutunut. Uusi pelinäkymä renderöidään ennen kuin siitä johdettu lentoerä ehtii jonoon
/// (`onChange` ajetaan renderin jälkeen), joten ilman porttia uudet kortit vilahtaisivat täynnä kädessä ennen lentoa. Portti
/// johdetaan synkronisesti samasta renderöinnistä: näkymän ja edellisen näkymän erotus on piilossa, kunnes lentoerä ottaa vastuun.
enum DealGate {
    /// Piilotettavat saapumattomat kortit. `prev == nil` tai `initial`: koko aloitusjako (kädet + pöytä- ja piilopinot).
    static func hidden(prev: BaseView?, next: BaseView, mySeat: Int?, initial: Bool) -> HiddenArrivals {
        var d = HiddenArrivals()
        let fresh = prev == nil || initial
        for s in next.players.indices {
            let count = next.players[s].handCount
            if s == mySeat {
                let mine = next.players[s].handCards
                let old = fresh || s >= (prev?.players.count ?? 0) ? [] : (prev?.players[s].handCards ?? [])
                let added = newCards(old: old, new: mine)
                if !added.isEmpty { d.cards["hand"] = Set(added) }
            } else {
                let before = fresh || s >= (prev?.players.count ?? 0) ? 0 : (prev?.players[s].handCount ?? 0)
                if count > before { d.pendingSeats[s] = count - before }
            }
        }
        if fresh {
            for pile in next.piles where pile.id == "table" || pile.id.hasPrefix("hidden-") || pile.id.hasPrefix("table-") {
                d.cards[pile.id] = Set(pile.visibleCards)
                d.pending[pile.id] = pile.count
            }
        }
        return d
    }

    /// Uudet kortit (monijoukkoerotus; kaksi samaa korttia lasketaan oikein).
    static func newCards(old: [Card], new: [Card]) -> [Card] {
        var rest = old
        var added: [Card] = []
        for c in new {
            if let i = rest.firstIndex(of: c) { rest.remove(at: i) } else { added.append(c) }
        }
        return added
    }

    /// Näkyvä korttimäärä paikoittain jaon aikana: oma käsi miinus piilotetut, muut käden koko miinus saapumattomat.
    static func visibleHandCounts(view: BaseView, mySeat: Int?, hidden: HiddenArrivals) -> [Int: Int] {
        var out: [Int: Int] = [:]
        for s in view.players.indices {
            if s == mySeat {
                let h = view.players[s].handCards
                out[s] = h.filter { !hidden.isHidden($0, in: "hand") }.count
            } else {
                out[s] = max(0, view.players[s].handCount - (hidden.pendingSeats[s] ?? 0))
            }
        }
        return out
    }
}

extension HiddenArrivals {
    /// Kaksi lähdettä (lentoerät + jakoportti) kuvaavat samoja kortteja: yhdistelmä on unioni, määrät maksimi.
    func merged(with other: HiddenArrivals) -> HiddenArrivals {
        var r = self
        for (k, v) in other.cards { r.cards[k, default: []].formUnion(v) }
        r.pending.merge(other.pending) { max($0, $1) }
        r.pendingSeats.merge(other.pendingSeats) { max($0, $1) }
        return r
    }
}
