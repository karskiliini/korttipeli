import SwiftUI
import KorttipeliCore

/// PLACEHOLDER (vaihe 3.4 korvaa pyöreällä huopanäkymällä): näyttää tilarivin, kortit ja lailliset
/// siirrot painikkeina, jotta peliä voi jo pelata.
struct TableScreen: View {
    @Environment(AppModel.self) private var model
    let tableId: String

    private var session: TableSession? { model.sessions[tableId] }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                ConnectionBanner()
                if let session {
                    header(session)
                    controls(session)
                    gameBody(session)
                } else {
                    ProgressView("Avataan pöytää…")
                }
            }
            .padding()
            .frame(maxWidth: 720, alignment: .leading)
            .frame(maxWidth: .infinity)
        }
        .navigationTitle(session?.table?.title ?? "Pöytä")
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Button("Poistu pöydästä", role: .destructive) { Task { await model.leave(tableId) } }
            }
        }
    }

    @ViewBuilder
    private func header(_ s: TableSession) -> some View {
        if let t = s.table {
            HStack {
                StatusPill(status: t.status)
                if s.spectating { Label("Katsojana", systemImage: "eye").font(.caption) }
                Spacer()
            }
            HStack(spacing: 12) {
                ForEach(t.seats) { seat in
                    VStack(spacing: 4) {
                        SeatDot(seat: seat)
                        Text(seat.user?.displayName ?? (seat.isBot ? "Botti" : "Vapaa")).font(.caption2).lineLimit(1)
                    }
                    .padding(4)
                    .background(s.turn.activeSeats.contains(seat.index) && t.status == .playing
                                ? Color.green.opacity(0.25) : Color.clear, in: RoundedRectangle(cornerRadius: 8))
                }
            }
        }
    }

    @ViewBuilder
    private func controls(_ s: TableSession) -> some View {
        if s.table?.status == .waiting, s.mySeat != nil {
            HStack {
                Button("Aloita (täytä boteilla)") { Task { await model.startTable(tableId) } }.buttonStyle(.borderedProminent)
                Button("Lisää botti") { Task { await model.addBot(tableId) } }.buttonStyle(.bordered)
            }
            Text("Peli alkaa automaattisesti, kun kaikki paikat on täytetty.").font(.caption).foregroundStyle(.secondary)
        }
    }

    @ViewBuilder
    private func gameBody(_ s: TableSession) -> some View {
        if let view = s.view {
            let base = view.base
            if let status = base.status { Text(status).font(.headline) }
            if s.isMyTurn { Text("Sinun vuorosi").font(.subheadline.bold()).foregroundStyle(.green) }

            ForEach(base.piles) { pile in
                HStack(alignment: .firstTextBaseline) {
                    Text("\(pile.label) (\(pile.count))").font(.subheadline.bold())
                    Text(pile.visibleCards.map(\.symbolLabel).joined(separator: " ")).font(.title3.monospaced())
                }
            }
            ForEach(Array(base.players.enumerated()), id: \.offset) { i, p in
                HStack(alignment: .firstTextBaseline) {
                    Text("Paikka \(i + 1)\(base.viewer == .seat(i) ? " (sinä)" : ""): \(p.handCount) korttia")
                        .font(.subheadline)
                    if !p.handCards.isEmpty {
                        Text(p.handCards.map(\.symbolLabel).joined(separator: " ")).font(.title3.monospaced())
                    }
                }
            }

            if !view.legalMoves.isEmpty {
                Text("Siirrot").font(.headline)
                FlowButtons(moves: view.legalMoves) { move in
                    Task { await model.sendMove(move, tableId: tableId) }
                }
            }
            if let r = s.result { resultBox(r) }
            DisclosureGroup("Näkymän JSON (kehitys)") {
                Text(view.raw.compactDescription).font(.caption.monospaced()).textSelection(.enabled)
            }
        } else if s.table?.status != .waiting {
            ProgressView("Odotetaan pelin tilaa…")
        }
        if let m = s.message { Text(m).foregroundStyle(.red).font(.callout) }
        ForEach(Array(s.notices.suffix(3).enumerated()), id: \.offset) { _, n in
            Label(n.message, systemImage: "bell").font(.caption)
        }
    }

    private func resultBox(_ r: GameResult) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("Peli päättyi").font(.headline)
            Text(r.summary)
        }
        .padding()
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(.yellow.opacity(0.2), in: RoundedRectangle(cornerRadius: 10))
    }
}

struct FlowButtons: View {
    let moves: [LabeledMove]
    let action: (LabeledMove) -> Void

    var body: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: 8, alignment: .leading)], alignment: .leading, spacing: 8) {
            ForEach(Array(moves.enumerated()), id: \.offset) { _, move in
                Button(move.label) { action(move) }
                    .buttonStyle(.borderedProminent)
                    .lineLimit(2)
            }
        }
    }
}
