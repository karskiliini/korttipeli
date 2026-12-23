import SwiftUI
import KorttipeliCore

/// Pelaamattomien korttien tummennuksen kytkin (Options-paneeli, pelaajakohtainen); oletus päällä.
enum DimPreference {
    static let storageKey = "korttipeli.dimUnplayable"
}

/// Ottopakan esitys: paksuus kerroksina, ei korttimäärää numerona (SPEC §10).
enum DeckStack {
    /// Pakan pile-tunnisteet (ottopakka). Muiden pinojen esitys ei muutu.
    static let pileIDs: Set<String> = ["deck", "stock"]

    static func isDeck(_ pile: PileView) -> Bool { pileIDs.contains(pile.id) }

    /// Kerrosten määrä: 1, 2, 3, 4–5 -> 4, 6–10 -> 5, 11+ -> 6; 0 -> 0 (pino katoaa).
    static func layers(count: Int) -> Int {
        switch count {
        case ..<1: return 0
        case 1, 2, 3: return count
        case 4...5: return 4
        case 6...10: return 5
        default: return 6
        }
    }
}

/// Kasinon/laiston kääntöpakka pelaajan paikan vieressä. Tarkkaa korttimäärää ei näytetä.
struct CapturedPileStack: View {
    let pile: PileView
    var width: CGFloat = 30
    /// Mökkien merkkikortit (kuvapuoli ylös), yksi per voimassa oleva mökki.
    var marks: [Card] = []
    var finnishIndex = false
    @Environment(\.hiddenArrivals) private var hiddenArrivals

    var body: some View {
        // Vielä lentämässä olevat kortit eivät kasvata pinoa ennen laskeutumista.
        let layers = CapturedPileLayout.layers(count: pile.count - hiddenArrivals.pendingBack(in: pile.id, among: []))
        ZStack {
            Color.clear.frame(width: width + 14, height: width * 1.4 + 14)
            ForEach(0..<layers, id: \.self) { index in
                let at = CapturedPileLayout.scatter(seed: pile.id, index: index)
                CardBackView(width: width)
                    .rotationEffect(.degrees(at.degrees))
                    .offset(x: at.x, y: at.y)
            }
            ForEach(Array(marks.enumerated()), id: \.offset) { i, card in
                MokkiMarkCard(card: card, width: width * 0.8, finnishIndex: finnishIndex, tilt: Double(i * 14 - 7))
                    .offset(x: CGFloat(i) * 5, y: CGFloat(i) * -4)
                    .transition(.cardFlip)
            }
        }
        .animation(.easeInOut(duration: 0.45), value: marks)
        .flightAnchor("pile:\(pile.id)")
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(EngineText.label(pile)))
    }
}

/// Käden järjestys. Paskahousu (redTwoOrdinary päällä): punaiset kakkoset (tavallisia, alle kolmosen) vasemmalle,
/// mustat kakkoset (kovia) oikealle suurimpien joukkoon ässän jälkeen. Muuten palvelimen järjestys säilyy.
enum HandOrder {
    static func redTwoOrdinary(game: String, config: VariantConfig) -> Bool {
        guard game == "paskahousu" else { return false }
        if case .bool(let b)? = config["redTwoOrdinary"] { return b }
        return true
    }

    /// Näytettävä käsi, kun osa korteista odottaa vielä lentoaan: edellisen käden järjestys, sitten uudet kortit.
    static func merged(next: [Card], departing: [Card], prev: [Card]) -> [Card] {
        guard !departing.isEmpty else { return next }
        let all = next + departing
        let gone = CardMultiset.subtract(prev, all)
        let kept = CardMultiset.subtract(prev, gone)
        return kept + CardMultiset.subtract(all, kept)
    }

    static func sorted(_ hand: [Card], game: String, config: VariantConfig) -> [Card] {
        guard redTwoOrdinary(game: game, config: config) else { return hand }
        func key(_ c: Card) -> Int {
            switch c.rank {
            case 2: return c.suit.isRed ? 0 : 15
            case 1: return 14
            default: return c.rank
            }
        }
        let order: [Suit] = [.clubs, .diamonds, .hearts, .spades]
        return hand.enumerated().sorted { a, b in
            let ka = key(a.element), kb = key(b.element)
            if ka != kb { return ka < kb }
            let sa = order.firstIndex(of: a.element.suit) ?? 0, sb = order.firstIndex(of: b.element.suit) ?? 0
            return sa != sb ? sa < sb : a.offset < b.offset
        }.map(\.element)
    }
}

extension MoveSelection {
    /// Ottopakan kokeilu (`tryDeck`), jos laillinen.
    static func tryDeckMove(in moves: [LabeledMove]) -> LabeledMove? {
        moves.first { $0.move["type"]?.stringValue == "tryDeck" }
    }

    /// Paskahousun "Neljä samaa" -valinta: molemmat siirrot laillisia.
    static func fourChoice(in moves: [LabeledMove]) -> (burn: LabeledMove, keep: LabeledMove)? {
        guard let b = moves.first(where: { $0.move["type"]?.stringValue == "burnFour" }),
              let k = moves.first(where: { $0.move["type"]?.stringValue == "keepFour" }) else { return nil }
        return (b, k)
    }

    /// Neljä samaa -napit odottavat käynnissä olevaa lentoa.
    static func fourChoiceReady(_ four: (burn: LabeledMove, keep: LabeledMove)?, flightsActive: Bool) -> (burn: LabeledMove, keep: LabeledMove)? {
        flightsActive ? nil : four
    }

    static func withoutFourChoice(_ moves: [LabeledMove]) -> [LabeledMove] {
        moves.filter { !["burnFour", "keepFour"].contains($0.move["type"]?.stringValue ?? "") }
    }
}
