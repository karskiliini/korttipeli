import SwiftUI
import KorttipeliCore

struct CreateTableView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    private let loc = EventLoc.current

    let initialGame: String?
    @State private var gameId = ""
    @State private var values: VariantConfig = [:]
    @State private var seats = 4
    @State private var visibility: TableVisibility = .public
    @State private var turnTimeout = 0
    @State private var fillWithBots = true
    @State private var pileInspect = false
    @State private var busy = false

    private static var timeouts: [(Int, String)] {
        [
            (0, String(localized: "Ei rajaa", bundle: .module)), (30, String(localized: "30 sekuntia", bundle: .module)),
            (60, String(localized: "1 minuutti", bundle: .module)), (120, String(localized: "2 minuuttia", bundle: .module)),
            (300, String(localized: "5 minuuttia", bundle: .module)), (900, String(localized: "15 minuuttia", bundle: .module)),
            (3600, String(localized: "1 tunti", bundle: .module)), (86400, String(localized: "24 tuntia", bundle: .module)),
        ]
    }

    private var game: GameInfo? { model.game(gameId) }

    var body: some View {
        NavigationStack {
            Form {
                if model.games.isEmpty {
                    Section { HStack { ProgressView(); Text("Ladataan pelejä…", bundle: .module) } }
                } else {
                    Section(String(localized: "Peli", bundle: .module)) {
                        Picker(String(localized: "Peli", bundle: .module), selection: $gameId) {
                            ForEach(model.games) { Text($0.displayName(english: loc.isEnglish)).tag($0.id) }
                        }
                        if let game, !game.presets.isEmpty {
                            Picker(String(localized: "Esiasetus", bundle: .module), selection: presetBinding(game)) {
                                if currentPreset(game) == Self.customTag { Text("Mukautettu", bundle: .module).tag(Self.customTag) }
                                Text("Oletukset", bundle: .module).tag(Self.defaultTag)
                                ForEach(game.presets) { Text($0.displayName(english: loc.isEnglish)).tag($0.id) }
                            }
                        }
                    }
                    if let game {
                        if !game.configSchema.properties.isEmpty {
                            Section(String(localized: "Säännöt", bundle: .module)) {
                                ConfigEditorView(schema: game.configSchema, values: $values)
                            }
                        }
                        Section(String(localized: "Pöytä", bundle: .module)) {
                            if game.seatRange.lowerBound < game.seatRange.upperBound {
                                let locked = game.lockedSeats(for: values)
                                Stepper(value: Binding(get: { locked ?? seats }, set: { seats = $0 }), in: game.seatRange) {
                                    Text("Paikkoja: \(locked ?? seats)", bundle: .module)
                                }
                                .disabled(locked != nil)
                            } else {
                                LabeledContent(String(localized: "Paikkoja", bundle: .module), value: "\(game.minPlayers)")
                            }
                            Picker(String(localized: "Näkyvyys", bundle: .module), selection: $visibility) {
                                Text("Julkinen", bundle: .module).tag(TableVisibility.public)
                                Text("Yksityinen", bundle: .module).tag(TableVisibility.private)
                            }
                            Picker(String(localized: "Vuoroaikaraja", bundle: .module), selection: $turnTimeout) {
                                ForEach(Self.timeouts, id: \.0) { Text($0.1).tag($0.0) }
                            }
                            Toggle(String(localized: "Täytä boteilla", bundle: .module), isOn: $fillWithBots)
                            Toggle(String(localized: "Lyöntipakan tutkiminen viuhkana", bundle: .module), isOn: $pileInspect)
                        }
                        Section(String(localized: "Yhteenveto", bundle: .module)) {
                            ForEach(Array(summary(game).enumerated()), id: \.offset) { _, line in
                                Text(line).font(.callout)
                            }
                        }
                    }
                }
            }
            .formStyle(.grouped)
            .navigationTitle(String(localized: "Perusta peli", bundle: .module))
            #if os(iOS)
            .navigationBarTitleDisplayMode(.inline)
            #endif
            .toolbar {
                // Kapealla näytöllä (iPhone SE) pieneneminen estää otsikon katkeamisen ("Perust…") napin ja Peruuta-napin välissä.
                ToolbarItem(placement: .principal) {
                    Text("Perusta peli", bundle: .module).font(.headline).lineLimit(1).minimumScaleFactor(0.7)
                }
                ToolbarItem(placement: .cancellationAction) { Button(String(localized: "Peruuta", bundle: .module)) { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(String(localized: "Perusta pöytä", bundle: .module), action: create)
                        .disabled(game == nil || busy || !model.isConnected)
                }
            }
            .onAppear(perform: setup)
            .onChange(of: gameId) { _, _ in resetForGame() }
            .onChange(of: values["partnership"]?.boolValue) { _, on in
                // Pareittain-asetus vaatii 4 paikkaa.
                if on == true, let game, game.seatRange.contains(4) { seats = 4 }
            }
            .onChange(of: values["removeEightCards"]?.boolValue) { _, on in
                // Kasinon 8 syrjään pantua korttia vain kaksinpelissä.
                if on == true, game?.id == "kasino" { seats = 2 }
            }
            .onChange(of: model.games) { _, _ in setup() }
        }
        #if os(macOS)
        .frame(minWidth: 480, minHeight: 600)
        #endif
    }

    // MARK: Esiasetukset

    private static let defaultTag = "__default"
    private static let customTag = "__custom"

    private func currentPreset(_ game: GameInfo) -> String {
        if values == game.config(applying: nil) { return Self.defaultTag }
        if let p = game.presets.first(where: { game.config(applying: $0) == values }) { return p.id }
        return Self.customTag
    }

    private func presetBinding(_ game: GameInfo) -> Binding<String> {
        Binding(
            get: { currentPreset(game) },
            set: { id in
                if id == Self.customTag { return }
                let preset = game.presets.first { $0.id == id }
                values = game.config(applying: preset)
                seats = game.defaultSeats(applying: preset)
            }
        )
    }

    // MARK: Alustus

    private func setup() {
        guard !model.games.isEmpty else { return }
        if game == nil {
            gameId = model.games.first { $0.id == initialGame }?.id ?? model.games[0].id
            resetForGame()
        }
    }

    private func resetForGame() {
        guard let game else { return }
        values = game.config(applying: nil)
        seats = game.defaultSeats()
        pileInspect = game.pileInspectDefault ?? false
    }

    private func summary(_ game: GameInfo) -> [String] {
        var lines = game.configSchema.summarize(values, yes: String(localized: "kyllä", bundle: .module), no: String(localized: "ei", bundle: .module), english: loc.isEnglish)
        lines.append(String(localized: "Paikkoja: \(game.lockedSeats(for: values) ?? seats)", bundle: .module))
        lines.append(visibility == .public ? String(localized: "Julkinen pöytä", bundle: .module)
                                           : String(localized: "Yksityinen pöytä", bundle: .module))
        let limit = Self.timeouts.first { $0.0 == turnTimeout }?.1.lowercased() ?? "\(turnTimeout) s"
        lines.append(String(localized: "Vuoroaikaraja: \(limit)", bundle: .module))
        return lines
    }

    private func create() {
        guard let game else { return }
        busy = true
        let request = CreateTableRequest(gameType: game.id, variantConfig: values, seats: game.lockedSeats(for: values) ?? seats,
                                         visibility: visibility, turnTimeoutSec: turnTimeout,
                                         fillWithBots: fillWithBots, pileInspect: pileInspect)
        Task {
            let id = await model.createTable(request)
            busy = false
            if id != nil { dismiss() }
        }
    }
}

/// Sääntökentät generoituna ConfigSchemasta.
struct ConfigEditorView: View {
    let schema: ConfigSchema
    @Binding var values: VariantConfig
    private let loc = EventLoc.current

    var body: some View {
        ForEach(schema.orderedProperties) { field in
            VStack(alignment: .leading, spacing: 2) {
                control(field)
                if let d = field.property.displayDescription(english: loc.isEnglish), !d.isEmpty {
                    Text(d).font(.caption).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
                }
            }
            .disabled(field.property.readOnly)
        }
    }

    private func value(_ field: ConfigField) -> JSONValue { values[field.key] ?? field.property.default }

    @ViewBuilder
    private func control(_ field: ConfigField) -> some View {
        let prop = field.property
        if let options = prop.enum, !options.isEmpty {
            Picker(prop.displayTitle(english: loc.isEnglish), selection: Binding(get: { value(field) }, set: { values[field.key] = $0 })) {
                ForEach(Array(options.enumerated()), id: \.offset) { i, option in
                    Text(title(prop, i, option)).tag(option)
                }
            }
        } else {
            switch prop.type {
            case .boolean:
                Toggle(prop.displayTitle(english: loc.isEnglish), isOn: Binding(get: { value(field).boolValue ?? false }, set: { values[field.key] = .bool($0) }))
            case .integer:
                let binding = Binding(get: { value(field).intValue ?? 0 }, set: { values[field.key] = .int($0) })
                if prop.minimum != nil || prop.maximum != nil {
                    Stepper(value: binding, in: (prop.minimum ?? Int.min / 2)...(prop.maximum ?? Int.max / 2)) {
                        Text("\(prop.displayTitle(english: loc.isEnglish)): \(binding.wrappedValue)")
                    }
                } else {
                    Stepper(value: binding) { Text("\(prop.displayTitle(english: loc.isEnglish)): \(binding.wrappedValue)") }
                }
            case .string:
                TextField(prop.displayTitle(english: loc.isEnglish), text: Binding(get: { value(field).stringValue ?? "" }, set: { values[field.key] = .string($0) }))
            }
        }
    }

    private func title(_ prop: ConfigProperty, _ i: Int, _ option: JSONValue) -> String {
        if let t = prop.enumTitle(at: i, english: loc.isEnglish) { return t }
        return option.compactDescription
    }
}
