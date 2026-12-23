import SwiftUI
import KorttipeliCore

/// Tiivis jaon tila: taso, valtti, pelinviejät, joukkueiden tasot, puolustajien pisteet ja edellisen jaon tulos.
struct TractorPanel: View {
    let state: TractorState
    let name: (Int) -> String
    @State private var showLast = false

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            FlowLayout(spacing: 5, alignment: .leading) {
                chip(Text("Jako \(state.hand)", bundle: .module))
                chip(Text("Tasoarvo \(TractorText.level(state.level))", bundle: .module))
                chip(trump).accessibilityLabel(Text("Valtti: \(TractorText.trump(state.trump))", bundle: .module))
                if let t = state.declarerTeam {
                    chip(Text("Pelinviejät: \(TractorText.team(t, name: name))", bundle: .module))
                }
                chip(Text("Puolustajien pisteet: \(state.attackerPoints)", bundle: .module))
                if state.levels.count == 2 {
                    ForEach(0..<2, id: \.self) { t in
                        chip(Text("\(TractorText.team(t, name: name)): taso \(TractorText.level(state.levels[t]))", bundle: .module))
                    }
                }
                if state.lastHand != nil, state.stage != .handOver {
                    Button { showLast.toggle() } label: { Text("Edellinen jako", bundle: .module) }
                        .buttonStyle(.bordered).controlSize(.mini)
                }
            }
            if let r = state.lastHand, showLast || state.stage == .handOver {
                Text(TractorText.result(r, name: name))
                    .font(state.stage == .handOver ? .callout.weight(.semibold) : .caption)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityIdentifier("tractorLastHand")
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityIdentifier("tractorPanel")
    }

    private var trump: Text {
        if let s = state.trump.flatMap(Suit.init) { return Text("Valtti \(s.symbol)", bundle: .module) }
        return Text("Valtti: \(TractorText.trump(state.trump))", bundle: .module)
    }

    private func chip(_ text: Text) -> some View {
        text.font(.caption2.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.7)
            .padding(.horizontal, 6).padding(.vertical, 2)
            .background(.quaternary, in: Capsule())
    }
}

/// Pöydän keskialue: tikin lyönnit lyöjänsä puolella, tai pohjakortit kun ne näytetään.
struct TractorCenterView: View {
    let plays: [TractorPlay]
    let kitty: [Card]
    /// Paikat näyttöjärjestyksessä (slotti 0 = alhaalla).
    let order: [Int]
    let size: CGSize
    var finnishIndex = false
    @Environment(\.hiddenArrivals) private var hiddenArrivals

    var body: some View {
        Group {
            if !kitty.isEmpty { kittyRow } else { trick }
        }
        .frame(width: size.width, height: size.height)
    }

    private var trick: some View {
        let m = TractorLayout.trick(center: size, cards: plays.map(\.cards.count).max() ?? 1)
        let all = plays.flatMap(\.cards)
        let hidden = hiddenArrivals.hiddenIndices(in: "trick", among: all)
        // Lyönnin ensimmäisen kortin paikka koko tikin korttilistassa.
        let starts = plays.indices.map { i in plays[..<i].reduce(0) { $0 + $1.cards.count } }
        return ZStack {
            Color.clear
            ForEach(Array(plays.enumerated()), id: \.offset) { i, p in
                row(p.cards, width: m.cardWidth, step: m.step) { hidden.contains(starts[i] + $0) }
                    .position(TractorLayout.trickPosition(slot: order.firstIndex(of: p.player) ?? 0, center: size))
                    .zIndex(Double(i))
            }
        }
        .contentShape(Rectangle())
        .flightAnchor("pile:trick")
        .modifier(PileInspectModifier(pileID: "trick", cardCount: all.count))
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Text("Tikki", bundle: .module))
    }

    private var kittyRow: some View {
        let w = min(56, max(24, size.width / 3.6))
        let step = TableLayout.pileStep(count: kitty.count, cardWidth: w, available: size.width)
        return VStack(spacing: 4) {
            Text("Pohjakortit", bundle: .module).font(.caption.weight(.semibold)).foregroundStyle(.white)
            row(kitty, width: w, step: step) { _ in false }
        }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("tractorKitty")
    }

    private func row(_ cards: [Card], width: CGFloat, step: CGFloat, hidden: @escaping (Int) -> Bool) -> some View {
        ZStack(alignment: .leading) {
            ForEach(Array(cards.enumerated()), id: \.offset) { i, card in
                CardFaceView(card: card, width: width, finnishIndex: finnishIndex)
                    .flightAnchor("card:\(card.code)")
                    .opacity(hidden(i) ? 0 : 1)
                    .offset(x: CGFloat(i) * step)
                    .transition(.identity)
            }
        }
        .frame(width: width + step * CGFloat(max(0, cards.count - 1)), height: width * 1.4, alignment: .leading)
    }
}

/// Pohja pöydän kulmassa. Aloittaja voi katsoa hautaamansa kortit napauttamalla.
struct TractorKittyStack: View {
    let pile: PileView
    let canPeek: Bool
    @Binding var peeking: Bool

    var body: some View {
        if canPeek {
            Button { peeking.toggle() } label: { stack }
                .buttonStyle(.plain)
                .accessibilityLabel(peeking ? Text("Piilota haudatut kortit", bundle: .module) : Text("Näytä haudatut kortit", bundle: .module))
        } else {
            stack.accessibilityElement(children: .combine)
        }
    }

    private var stack: some View {
        VStack(spacing: 0) {
            TrickPileStack(pile: pile)
            Text("Pohja", bundle: .module).font(.caption2.weight(.semibold))
        }
    }
}

/// Oma käsi (25–33 korttia) ilman vieritystä yhdellä tai kahdella rivillä. Valinta on paikkakohtainen: samanlaiset kortit valitaan erikseen.
struct TractorHandView: View {
    let hand: [Card]
    let selected: Set<Int>
    let hidden: Set<Int>
    /// Himmennettävät kortit (ei missään laillisessa siirrossa); nil = ei himmennystä.
    let playable: Set<Card>?
    let layout: TractorLayout.Hand
    var finnishIndex = false
    let toggle: (Int) -> Void
    let quickPlay: (Int) -> Void

    var body: some View {
        let ids = TableLayout.uniqueIDs(hand)
        let width = layout.rowWidth(0, count: hand.count)
        ZStack(alignment: .topLeading) {
            ForEach(Array(zip(ids, hand).enumerated()), id: \.element.0) { i, pair in
                let on = selected.contains(i)
                let at = layout.position(i)
                CardFaceView(card: pair.1, width: layout.cardWidth, finnishIndex: finnishIndex,
                             dimmed: playable.map { !$0.contains(pair.1) } ?? false)
                    .overlay {
                        if on {
                            RoundedRectangle(cornerRadius: layout.cardWidth * 0.1, style: .continuous).strokeBorder(Color.yellow, lineWidth: 2.5)
                        }
                    }
                    .flightAnchor("hand:\(pair.1.code)")
                    .opacity(hidden.contains(i) ? 0 : 1)
                    .contentShape(Rectangle())
                    .onTapGesture { toggle(i) }
                    .simultaneousGesture(TapGesture(count: 2).onEnded { quickPlay(i) })
                    .offset(x: at.x, y: at.y + (on ? 0 : TractorLayout.lift))
                    .accessibilityAddTraits(on ? [.isButton, .isSelected] : .isButton)
                    .accessibilityHint(Text("Napauta valitaksesi", bundle: .module))
                    .accessibilityAction { toggle(i) }
                    .zIndex(Double(i))
            }
        }
        .frame(width: width, height: layout.height, alignment: .topLeading)
        .frame(maxWidth: .infinity)
    }
}
