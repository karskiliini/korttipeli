import SwiftUI
import KorttipeliCore

/// Valittujen korttien ja laillisten siirtojen yhdistäminen (puhdas logiikka).
enum MoveSelection {
    static func cards(of move: LabeledMove) -> [Card] {
        (move.move["cards"]?.arrayValue ?? []).compactMap { $0.stringValue.flatMap(Card.init) }
    }

    private static func sorted(_ cards: [Card]) -> [String] { cards.map(\.code).sorted() }

    /// Sama korttimultijoukko järjestyksestä riippumatta.
    static func sameCards(_ a: [Card], _ b: [Card]) -> Bool { sorted(a) == sorted(b) }

    /// Pöytäkorttisiirron (paskahousu `playTable`) kortit: `tableCards` (useampi) tai `card` (yksi). Muilla siirroilla tyhjä.
    static func tableCards(of move: LabeledMove) -> [Card] {
        guard move.move["type"]?.stringValue == "playTable" else { return [] }
        if let arr = move.move["tableCards"]?.arrayValue { return arr.compactMap { $0.stringValue.flatMap(Card.init) } }
        if let c = move.move["card"]?.stringValue.flatMap(Card.init) { return [c] }
        return []
    }

    /// Ei valintaa → siirrot ilman kortteja; muuten siirrot, joiden kädestä ja pöydältä lyötävät kortit == valinta.
    static func matching(_ moves: [LabeledMove], selected: [Card], selectedTable: [Card] = []) -> [LabeledMove] {
        if selected.isEmpty && selectedTable.isEmpty {
            return moves.filter { cards(of: $0).isEmpty && tableCards(of: $0).isEmpty }
        }
        return moves.filter { sameCards(cards(of: $0), selected) && sameCards(tableCards(of: $0), selectedTable) }
    }

    static func hasCardMoves(_ moves: [LabeledMove]) -> Bool {
        moves.contains { !cards(of: $0).isEmpty || !tableCards(of: $0).isEmpty }
    }

    /// Kortit, jotka esiintyvät jossain laillisessa siirrossa.
    static func playableCards(_ moves: [LabeledMove]) -> Set<Card> {
        Set(moves.flatMap { cards(of: $0) })
    }

    /// Omat avoimet pöytäkortit, jotka esiintyvät jossain laillisessa pöytäkorttisiirrossa (valittavissa).
    static func playableTableCards(_ moves: [LabeledMove]) -> Set<Card> {
        Set(moves.flatMap { tableCards(of: $0) })
    }

    /// Valepaska: ilmoitettu kaato odottaa (sekä challenge että accept laillisia) → palvelin hyväksyy sen itsestään.
    static func showsAutoAcceptHint(_ moves: [LabeledMove]) -> Bool {
        func has(_ t: String) -> Bool { moves.contains { $0.move["type"]?.stringValue == t } }
        return has("accept") && has("challenge")
    }

    /// Valepaska: ilmoitetun arvon (1–13) koodaus siirron `claim`-kentästä (A,2..9,T,J,Q,K); muilla siirroilla nil.
    static func claimRank(of move: LabeledMove) -> Int? {
        guard move.move["type"]?.stringValue == "play", let ch = move.move["claim"]?.stringValue,
              ch.count == 1, let card = Card(ch + "S") else { return nil }
        return card.rank
    }

    /// Jakaa näytettävät siirrot ilmoitusvalinnaksi (vain ilmoitettavan arvon mukaan eroavat lyönnit, arvojärjestyksessä)
    /// ja muiksi siirroiksi. Ilmoitusvalinta tehdään vain, kun vaihtoehtoja on yli `minClaims`; muuten kaikki jäävät `others`iin.
    static func claimChoices(_ shown: [LabeledMove], minClaims: Int = 4) -> (claims: [ClaimChoice], others: [LabeledMove]) {
        let claims = shown.compactMap { m in claimRank(of: m).map { ClaimChoice(rank: $0, move: m) } }
        guard claims.count > minClaims else { return ([], shown) }
        return (claims.sorted { $0.rank < $1.rank }, shown.filter { claimRank(of: $0) == nil })
    }

    /// Käsikortin valinnan vaihto. Kasino/laisto (`singleSelect`): vain yksi kortti kerrallaan – toisen kortin valinta
    /// korvaa aiemman, saman uudelleen valinta poistaa valinnan. Muut pelit: monivalinta.
    static func toggledSelection(_ current: Set<Int>, index: Int, singleSelect: Bool) -> Set<Int> {
        if current.contains(index) { return current.subtracting([index]) }
        return singleSelect ? [index] : current.union([index])
    }

    /// Monivalinta laillisten siirtojen rajaamana: uusi kortti lisätään valintaan vain, jos jokin laillinen siirto sisältää
    /// koko valinnan + uuden kortin (käytännössä samanarvoiset kortit, pelin rajoitukset huomioiden). Muuten aiemmat
    /// valinnat poistuvat ja valituksi jää vain uusi kortti. `moves == nil` (ei omaa vuoroa) = vapaa monivalinta.
    static func toggledSelection(_ current: Set<Int>, index: Int, hand: [Card], moves: [LabeledMove]?) -> Set<Int> {
        if current.contains(index) { return current.subtracting([index]) }
        let next = current.union([index])
        guard let moves, !current.isEmpty, hasCardMoves(moves) else { return next }
        let chosen = next.sorted().compactMap { $0 < hand.count ? hand[$0] : nil }
        return moves.contains { isSubMultiset(chosen, of: cards(of: $0)) } ? next : [index]
    }

    private static func isSubMultiset(_ sub: [Card], of all: [Card]) -> Bool {
        var left = all.map(\.code)
        for c in sub {
            guard let i = left.firstIndex(of: c.code) else { return false }
            left.remove(at: i)
        }
        return true
    }

    /// Pikalyönti: valitut kortit (+ tuplanapautettu) lyödään kerralla, jos täsmälleen yksi laillinen siirto vastaa
    /// tätä korttijoukkoa (ei pöytäkortteja). Yhdelle kortille sama kuin `quickMove`.
    static func quickPlayMove(cards chosen: [Card], in moves: [LabeledMove]) -> LabeledMove? {
        if chosen.isEmpty { return nil }
        if chosen.count == 1 { return quickMove(for: chosen[0], in: moves) }
        let m = moves.filter { tableCards(of: $0).isEmpty && sameCards(cards(of: $0), chosen) }
        return m.count == 1 ? m[0] : nil
    }

    /// Pinon nosto (paskahousun `pickUp`), jos laillinen.
    static func pickUpMove(in moves: [LabeledMove]) -> LabeledMove? {
        moves.first { $0.move["type"]?.stringValue == "pickUp" }
    }

    /// Himmennetäänkö kortti: vain omalla vuorolla ja kun laillisia siirtoja on.
    static func isDimmed(_ card: Card, moves: [LabeledMove], myTurn: Bool) -> Bool {
        guard myTurn, !moves.isEmpty else { return false }
        return !playableCards(moves).contains(card)
    }

    /// Siirto, jonka voi pelata kortin kaksoisnapautuksella: täsmälleen yksi siirto, jonka kortit == [kortti].
    static func quickMove(for card: Card, in moves: [LabeledMove]) -> LabeledMove? {
        let m = moves.filter { sameCards(cards(of: $0), [card]) }
        return m.count == 1 ? m[0] : nil
    }

    /// Pöytäkortin kaksoisnapautus: täsmälleen yksi siirto, joka lyö vain tämän pöytäkortin (ei käsikortteja).
    static func quickTableMove(for card: Card, in moves: [LabeledMove]) -> LabeledMove? {
        let m = moves.filter { cards(of: $0).isEmpty && sameCards(tableCards(of: $0), [card]) }
        return m.count == 1 ? m[0] : nil
    }

    /// Valitut pöytäkortit (indeksit pöytäpinon näkyviin kortteihin); ylimenevät indeksit ohitetaan.
    static func selectedTableCards(_ selected: Set<Int>, pile: [Card]) -> [Card] {
        selected.sorted().compactMap { $0 < pile.count ? pile[$0] : nil }
    }
}

/// Yksi ilmoitettava arvo ja sen lyöntisiirto (valepaskan ilmoitusvalinta).
struct ClaimChoice: Equatable {
    let rank: Int
    let move: LabeledMove
}

/// Korttien indeksiteksti (asetus: suomalaiset indeksit ässä 1, J 11, Q 12, K 13).
enum CardIndex {
    static let storageKey = "finnishCardIndex"
    static let fourColorKey = "fourColorDeck"

    /// Tyyliopas: 2 väriä (punainen/musta) tai nelivärinen pakka (♠ musta, ♥ punainen, ♦ sininen, ♣ vihreä).
    static func color(_ card: Card, fourColor: Bool) -> Color {
        // Jokereilla on aina vain kaksi väriä.
        suitColor(card.suit, fourColor: fourColor && !card.isJoker)
    }

    static func suitColor(_ suit: Suit, fourColor: Bool) -> Color {
        if fourColor {
            switch suit {
            case .spades: return Color(hex: 0x1A1A1A)
            case .hearts: return Color(hex: 0xC62828)
            case .diamonds: return Color(hex: 0x1E5BB8)
            case .clubs: return Color(hex: 0x1F7A3A)
            }
        }
        return suit.isRed ? Color(hex: 0xC62828) : Color(hex: 0x1A1A1A)
    }

    static func rankText(_ card: Card, finnish: Bool) -> String {
        finnish && !card.isJoker ? String(card.rank) : card.rankLabel
    }

    /// Ilmoitetun arvon teksti (rank 1–13): A,2…10,J,Q,K tai suomalaisella indeksillä 1…13.
    static func rankText(rank: Int, finnish: Bool) -> String {
        rankText(Card(rank: rank, suit: .spades), finnish: finnish)
    }

    /// Kuvakortit saavat keskelle ison kirjaimen.
    static func faceLetter(_ card: Card) -> String? {
        switch card.rank { case 11: return "J"; case 12: return "Q"; case 13: return "K"; default: return nil }
    }
}


/// Pakkosiirron laskuri (palvelin tekee siirron `autoMoveAt`-hetkellä, kun ainoa laillinen siirto on pakkosiirto).
/// Ankkuroitu viestin saapumishetkeen: kesto = autoMoveAt - saapumishetki (rajattu), ei asiakkaan kellon absoluuttiseen aikaan.
enum AutoMoveCountdown {
    /// Laskurin alku ja loppu; nil, kun kenttä puuttuu/ei jäsenny tai saapumishetkeä ei ole.
    static func window(autoMoveAt: String?, arrival: Date?, maxSeconds: TimeInterval = 10) -> (start: Date, end: Date)? {
        guard let arrival, let at = TurnTimer.parse(autoMoveAt) else { return nil }
        let span = min(max(0, at.timeIntervalSince(arrival)), maxSeconds)
        return (arrival, arrival.addingTimeInterval(span))
    }

    /// Edistyminen 0…1 (1 = aika täynnä); alkamattomana 0.
    static func progress(window: (start: Date, end: Date), now: Date) -> Double {
        let total = window.end.timeIntervalSince(window.start)
        guard total > 0 else { return 1 }
        return min(1, max(0, now.timeIntervalSince(window.start) / total))
    }
}

extension MoveSelection {
    /// Pakan nosto (`draw`, ilman kortteja), jos laillinen: napautetaan pakkaa.
    static func drawMove(in moves: [LabeledMove]) -> LabeledMove? {
        moves.first { $0.move["type"]?.stringValue == "draw" && cards(of: $0).isEmpty }
    }

    /// Siirtopalkin siirrot ilman pakan nostoa (nosto on pakan napautus; saavutettavuustoiminto säilyy pakassa).
    static func withoutDraw(_ moves: [LabeledMove]) -> [LabeledMove] {
        moves.filter { !($0.move["type"]?.stringValue == "draw" && cards(of: $0).isEmpty) }
    }
}
