import Foundation

/// Casinon ja Laistocasinon tuplanapautuksen oletusotto (portti engine/src/games/casino-default.ts, rules/casino.md ja
/// rules/laistocasino.md). Puhdas, deterministinen funktio: valitsee kädessä olevalle kortille oletussiirron laillisista siirroista.
///
/// Vertailujärjestys (Casino; Laisto on käänteinen kussakin kohdassa paitsi tasapelin ratkaisussa):
/// 1. pisteet (pata-2 1, ruutu-10 2, ässät 1/kpl, mökkilisä), 2. padat, 3. mökkimahdollisuus seuraavalle,
/// 4. korttien määrä, 5. pienin otettujen korttien kanoninen merkkijono.
public enum CasinoDefault {
    public struct Move: Hashable, Sendable {
        public var type: String
        public var cards: [Card]
        public var take: [Card]
        public init(type: String, cards: [Card], take: [Card] = []) { self.type = type; self.cards = cards; self.take = take }
    }

    public enum MokkiMode: String, Sendable { case normal, none, onlyOne }

    public struct Config: Sendable {
        public var mokkiMode: MokkiMode
        public var mokkiInLastDeal: Bool
        public var noMokkiAfter10: Bool
        public var faceCardsNumeric: Bool
        public init(mokkiMode: MokkiMode = .normal, mokkiInLastDeal: Bool = false, noMokkiAfter10: Bool = false, faceCardsNumeric: Bool = true) {
            self.mokkiMode = mokkiMode; self.mokkiInLastDeal = mokkiInLastDeal
            self.noMokkiAfter10 = noMokkiAfter10; self.faceCardsNumeric = faceCardsNumeric
        }
    }

    public struct Input: Sendable {
        public var laisto: Bool
        public var card: Card
        public var hand: [Card]
        public var table: [Card]
        public var moves: [Move]
        public var config: Config
        public var mokit: [Int]
        public var unit: Int
        public var nextUnit: Int
        /// Pakan korttimäärä; 0 = viimeinen jako.
        public var deckCount: Int
        public var scoresAtDealStart: [Int]?
        public init(laisto: Bool, card: Card, hand: [Card], table: [Card], moves: [Move], config: Config, mokit: [Int],
                    unit: Int, nextUnit: Int, deckCount: Int, scoresAtDealStart: [Int]? = nil) {
            self.laisto = laisto; self.card = card; self.hand = hand; self.table = table; self.moves = moves
            self.config = config; self.mokit = mokit; self.unit = unit; self.nextUnit = nextUnit
            self.deckCount = deckCount; self.scoresAtDealStart = scoresAtDealStart
        }
    }

    // MARK: Apurit (kasino.ts)

    /// Kortin arvo kädessä: A=14, pata-2=15, ruutu-10=16, muut 2–13.
    public static func handValue(_ c: Card) -> Int {
        if c.code == "2S" { return 15 }
        if c.code == "TD" { return 16 }
        return c.rank == 1 ? 14 : c.rank
    }

    static func partialPoints(_ pile: [Card], mokit: Int) -> Int {
        var p = mokit
        for c in pile {
            if c.code == "TD" { p += 2 } else if c.code == "2S" { p += 1 } else if c.rank == 1 { p += 1 }
        }
        return p
    }

    static func mokkiAfterSweep(_ mokit: [Int], unit: Int, mode: MokkiMode, blocked: Bool) -> [Int] {
        var m = mokit
        if mode == .none || blocked { return m }
        if mode == .onlyOne && m[unit] >= 1 { return m }
        let others = m.indices.filter { $0 != unit }
        if !others.isEmpty && others.allSatisfy({ m[$0] > 0 }) {
            for i in others { m[i] -= 1 }
            return m
        }
        m[unit] += 1
        return m
    }

    /// Korttien kanoninen järjestys: arvo, sitten maa (C, D, H, S).
    static func sorted(_ cards: [Card]) -> [Card] {
        let order: [Suit] = [.clubs, .diamonds, .hearts, .spades]
        return cards.enumerated().sorted { a, b in
            if a.element.rank != b.element.rank { return a.element.rank < b.element.rank }
            let sa = order.firstIndex(of: a.element.suit)!, sb = order.firstIndex(of: b.element.suit)!
            return sa != sb ? sa < sb : a.offset < b.offset
        }.map(\.element)
    }

    static func key(_ cards: [Card]) -> String { sorted(cards).map(\.code).joined(separator: ",") }

    /// Voiko kortti `handValue` ottaa koko pöydän: pöytä osittuu ryhmiin, joiden arvosumma = käsikortin arvo
    /// (kuvakortit vain yksin samanarvoisella, ellei faceCardsNumeric). Vastaa `captureOptions`in täysottoa.
    static func canTakeAll(_ rest: [Card], value v: Int, faceCardsNumeric: Bool) -> Bool {
        var usable: [Int] = []
        for c in rest {
            if !faceCardsNumeric && c.rank >= 11 {
                if c.rank != v { return false } // kuvakortti jää ottamatta -> ei täysottoa
            } else {
                usable.append(c.rank)
            }
        }
        var memo: [UInt64: Bool] = [:]
        let n = usable.count
        func solve(_ mask: UInt64) -> Bool {
            if mask == 0 { return true }
            if let m = memo[mask] { return m }
            let first = mask.trailingZeroBitCount
            let rest = mask & ~(1 << UInt64(first))
            var found = false
            func pick(_ from: Int, _ remaining: Int, _ chosen: UInt64) {
                if found { return }
                if remaining == 0 {
                    if solve(rest & ~chosen) { found = true }
                    return
                }
                if from >= n { return }
                for i in from..<n where rest & (1 << UInt64(i)) != 0 && usable[i] <= remaining {
                    pick(i + 1, remaining - usable[i], chosen | (1 << UInt64(i)))
                    if found { return }
                }
            }
            if usable[first] <= v { pick(0, v - usable[first], 0) }
            memo[mask] = found
            return found
        }
        guard n <= 30 else { return false }
        return solve(n == 0 ? 0 : (1 << UInt64(n)) - 1)
    }

    // MARK: Valinta

    struct Key {
        var points: Int, spades: Int, chance: Bool, cards: Int, tie: String
    }

    static func mokkiBlocked(_ input: Input, unit: Int) -> Bool {
        let lastDeal = input.deckCount == 0 && !input.config.mokkiInLastDeal
        let after10 = input.config.noMokkiAfter10 && (input.scoresAtDealStart?[safe: unit] ?? 0) >= 10
        return lastDeal || after10
    }

    static func sweepGain(_ input: Input, take: [Card]) -> Int {
        if take.count != input.table.count { return 0 }
        let after = mokkiAfterSweep(input.mokit, unit: input.unit, mode: input.config.mokkiMode, blocked: mokkiBlocked(input, unit: input.unit))
        return after[input.unit] - (input.mokit[safe: input.unit] ?? 0)
    }

    static func sweepChance(_ input: Input, take: [Card], memo: inout [String: Bool]) -> Bool {
        let rest = input.table.filter { !take.contains($0) }
        if rest.isEmpty { return false }
        let mode = input.config.mokkiMode
        if mode == .none { return false }
        if mokkiBlocked(input, unit: input.nextUnit) { return false }
        if mode == .onlyOne && (input.mokit[safe: input.nextUnit] ?? 0) >= 1 { return false }
        let k = key(rest)
        if let hit = memo[k] { return hit }
        let known = Set(input.table + input.hand + [input.card])
        var seen = Set<Int>()
        var result = false
        for suit in Suit.allCases {
            for rank in 1...13 {
                let c = Card(rank: rank, suit: suit)
                if known.contains(c) { continue }
                let v = handValue(c)
                if !seen.insert(v).inserted { continue }
                if canTakeAll(rest, value: v, faceCardsNumeric: input.config.faceCardsNumeric) { result = true; break }
            }
            if result { break }
        }
        memo[k] = result
        return result
    }

    static func keyOf(_ input: Input, _ m: Move, memo: inout [String: Bool]) -> Key {
        let got = [input.card] + m.take
        return Key(points: partialPoints(got, mokit: sweepGain(input, take: m.take)),
                   spades: got.filter { $0.suit == .spades }.count,
                   chance: sweepChance(input, take: m.take, memo: &memo),
                   cards: got.count, tie: key(m.take))
    }

    /// Negatiivinen = a on parempi kuin b.
    static func compare(laisto: Bool, _ a: Key, _ b: Key) -> Int {
        let dir = laisto ? 1 : -1
        if a.points != b.points { return dir * (a.points - b.points) }
        if a.spades != b.spades { return dir * (a.spades - b.spades) }
        if a.chance != b.chance {
            let aBetter = laisto ? a.chance : !a.chance
            return aBetter ? -1 : 1
        }
        if a.cards != b.cards { return dir * (a.cards - b.cards) }
        return a.tie < b.tie ? -1 : (a.tie > b.tie ? 1 : 0)
    }

    /// Valitsee kortille `input.card` oletusoton: indeksi `input.moves`-listaan. Ottoja on -> paras otto; ei ottoja -> kortin
    /// pöytään laitto, jos se on listalla; muuten nil.
    public static func defaultMoveIndex(_ input: Input) -> Int? {
        let mine = input.moves.indices.filter { input.moves[$0].cards == [input.card] }
        let captures = mine.filter { input.moves[$0].type == "capture" }
        guard var best = captures.first else { return mine.first { input.moves[$0].type == "trail" } }
        var memo: [String: Bool] = [:]
        var bestKey = keyOf(input, input.moves[best], memo: &memo)
        for i in captures.dropFirst() {
            let k = keyOf(input, input.moves[i], memo: &memo)
            if compare(laisto: input.laisto, k, bestKey) < 0 { best = i; bestKey = k }
        }
        return best
    }
}

extension Array {
    subscript(safe i: Int) -> Element? { indices.contains(i) ? self[i] : nil }
}
