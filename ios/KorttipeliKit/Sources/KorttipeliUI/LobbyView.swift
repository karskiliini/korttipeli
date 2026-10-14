import SwiftUI
import KorttipeliCore

private let gridColumns = [GridItem(.adaptive(minimum: 260, maximum: 380), spacing: 16, alignment: .top)]

struct LobbyView: View {
    @Environment(AppModel.self) private var model
    @State private var showSettings = false

    var body: some View {
        @Bindable var model = model
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                ConnectionBanner()
                gameFilter

                LazyVGrid(columns: gridColumns, spacing: 16) {
                    CreateTableCard { model.showingCreateTable = true }
                }

                let groups = model.tableGroups
                ForEach(groups) { group in
                    VStack(alignment: .leading, spacing: 10) {
                        if model.gameFilter == nil {
                            Text(group.gameName).font(.title3.bold())
                        }
                        LazyVGrid(columns: gridColumns, spacing: 16) {
                            ForEach(group.tables) { table in
                                TableCardView(table: table)
                            }
                        }
                    }
                }
                if groups.isEmpty && model.isConnected {
                    Text("Ei avoimia pöytiä. Perusta ensimmäinen!", bundle: .module)
                        .foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity)
                        .padding(.top, 8)
                }
            }
            .padding()
        }
        .navigationTitle(String(localized: "Lobby", bundle: .module))
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Button { showSettings = true } label: {
                    if let user = model.user {
                        AvatarBadge(avatarId: user.avatarId, name: user.displayName, size: 28)
                    } else {
                        Image(systemName: "gearshape")
                    }
                }
                .accessibilityLabel(String(localized: "Asetukset", bundle: .module))
            }
        }
        .sheet(isPresented: $showSettings) { SettingsView() }
        .sheet(isPresented: $model.showingCreateTable) {
            CreateTableView(initialGame: model.gameFilter)
        }
    }

    private var gameFilter: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                chip(String(localized: "Kaikki", bundle: .module), selected: model.gameFilter == nil) { model.gameFilter = nil }
                ForEach(model.games) { game in
                    chip(game.displayName(english: EventLoc.current.isEnglish), selected: model.gameFilter == game.id) { model.gameFilter = game.id }
                }
            }
        }
    }

    private func chip(_ title: String, selected: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(.callout)
                .padding(.horizontal, 12).padding(.vertical, 6)
                .background(selected ? Color.accentColor : Color.secondary.opacity(0.15), in: Capsule())
                .foregroundStyle(selected ? Color.white : Color.primary)
        }
        .buttonStyle(.plain)
    }
}

struct CreateTableCard: View {
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            VStack(spacing: 8) {
                Image(systemName: "plus.circle.fill").font(.system(size: 34))
                Text("Perusta peli", bundle: .module).font(.headline)
                Text("Valitse peli ja säännöt", bundle: .module).font(.caption).foregroundStyle(.secondary)
            }
            .frame(maxWidth: .infinity, minHeight: 140)
            .padding()
            .background(RoundedRectangle(cornerRadius: 14).strokeBorder(style: StrokeStyle(lineWidth: 2, dash: [6])).foregroundStyle(.green))
            .contentShape(RoundedRectangle(cornerRadius: 14))
        }
        .buttonStyle(.plain)
    }
}

struct TableCardView: View {
    @Environment(AppModel.self) private var model
    let table: TableSummary
    @State private var showSummary = false
    @State private var hoverTask: Task<Void, Never>?

    private var mySeated: Bool {
        guard let id = model.user?.id else { return false }
        return table.seats.contains { $0.user?.id == id }
    }

    private var summaryLines: [String] {
        // Lasketaan asiakkaalla skeemasta valitulla kielellä; palvelimen (suomenkielinen) configSummary on varalla.
        if let game = model.game(table.gameType), !game.configSchema.properties.isEmpty {
            return game.configSchema.summarize(table.variantConfig, yes: String(localized: "kyllä", bundle: .module),
                                               no: String(localized: "ei", bundle: .module), english: EventLoc.current.isEnglish)
        }
        return table.configSummary
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(model.gameName(table.gameType, fallback: table.gameName)).font(.headline)
                    if let n = table.number { Text("Pöytä \(n)", bundle: .module).font(.caption).foregroundStyle(.secondary) }
                }
                Spacer()
                StatusPill(status: table.status)
                Button { showSummary.toggle() } label: { Image(systemName: "info.circle") }
                    .buttonStyle(.plain)
                    .foregroundStyle(.secondary)
                    .accessibilityLabel(String(localized: "Säännöt", bundle: .module))
            }

            HStack(spacing: -6) {
                ForEach(table.seats) { seat in SeatDot(seat: seat) }
            }

            HStack {
                Label { Text("\(table.filledSeats)/\(table.seats.count) paikkaa", bundle: .module) } icon: { Image(systemName: "person.2") }
                Spacer()
                Label("\(table.spectatorCount)", systemImage: "eye")
                    .accessibilityLabel(Text("\(table.spectatorCount) katsojaa", bundle: .module))
            }
            .font(.caption)
            .foregroundStyle(.secondary)

            HStack {
                if mySeated {
                    Button { model.openTable(table.id, resync: true) } label: { Text("Avaa", bundle: .module) }.buttonStyle(.borderedProminent)
                } else if table.status == .waiting && table.freeSeats > 0 {
                    Button { Task { await model.join(table.id) } } label: { Text("Liity", bundle: .module) }.buttonStyle(.borderedProminent)
                }
                Button { Task { await model.spectate(table.id) } } label: { Text("Seuraa", bundle: .module) }.buttonStyle(.bordered)
                    .disabled(mySeated)
            }
        }
        .padding(14)
        .background(.background.secondary, in: RoundedRectangle(cornerRadius: 14))
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.secondary.opacity(0.25)))
        .popover(isPresented: $showSummary, arrowEdge: .bottom) {
            ConfigSummaryView(title: model.gameName(table.gameType, fallback: table.gameName), lines: summaryLines)
                #if os(iOS)
                .presentationCompactAdaptation(.popover)
                #endif
        }
        #if os(macOS)
        .onHover { hovering in
            hoverTask?.cancel()
            if hovering {
                hoverTask = Task {
                    try? await Task.sleep(for: .milliseconds(450))
                    if !Task.isCancelled { showSummary = true }
                }
            } else {
                showSummary = false
            }
        }
        #else
        .onLongPressGesture(minimumDuration: 0.4) { showSummary = true }
        #endif
    }
}

struct StatusPill: View {
    let status: TableStatus

    var body: some View {
        Text(label)
            .font(.caption2.bold())
            .padding(.horizontal, 8).padding(.vertical, 3)
            .background(color.opacity(0.2), in: Capsule())
            .foregroundStyle(color)
    }

    private var label: String {
        switch status {
        case .waiting: return String(localized: "Odottaa", bundle: .module)
        case .playing: return String(localized: "Käynnissä", bundle: .module)
        case .finished: return String(localized: "Päättynyt", bundle: .module)
        }
    }

    private var color: Color {
        switch status {
        case .waiting: return .orange
        case .playing: return .green
        case .finished: return .gray
        }
    }
}

struct SeatDot: View {
    let seat: SeatInfo

    var body: some View {
        Group {
            if let user = seat.user {
                AvatarBadge(avatarId: user.avatarId, name: user.displayName, size: 32)
            } else if seat.isBot, let id = seat.botAvatarId {
                AvatarBadge(avatarId: id, name: String(localized: "Botti", bundle: .module), size: 32)
            } else if seat.isBot {
                Circle().fill(Color.gray.gradient).frame(width: 32, height: 32)
                    .overlay(Image(systemName: "cpu").font(.system(size: 14)).foregroundStyle(.white))
                    .accessibilityLabel(String(localized: "Botti", bundle: .module))
            } else {
                Circle().strokeBorder(style: StrokeStyle(lineWidth: 1.5, dash: [3])).foregroundStyle(.secondary)
                    .frame(width: 32, height: 32)
                    .accessibilityLabel(String(localized: "Vapaa paikka", bundle: .module))
            }
        }
        .overlay(Circle().stroke(Color(white: 0.5, opacity: 0.0)))
        .opacity(seat.user != nil && !seat.connected && !seat.isBot ? 0.5 : 1)
    }
}

struct ConfigSummaryView: View {
    let title: String
    let lines: [String]

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Säännöt: \(title)", bundle: .module).font(.headline)
            if lines.isEmpty {
                Text("Ei lisäsääntöjä.", bundle: .module).foregroundStyle(.secondary)
            } else {
                ForEach(Array(lines.enumerated()), id: \.offset) { _, line in
                    Text(line).font(.callout)
                }
            }
        }
        .padding(14)
        .frame(minWidth: 240, alignment: .leading)
    }
}
