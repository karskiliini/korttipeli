import SwiftUI
import KorttipeliCore

/// Sääntö-popupit: pelaajakohtainen kytkin (UserDefaults/@AppStorage) ja laittoman yrityksen siirron muodostus
/// (peilaa webin game/ruleHints.ts).
enum RuleHints {
    /// Kytkin "sääntö-popupit päällä"; oletus päällä.
    static let storageKey = "korttipeli.rulePopups"
    /// Popupin automaattinen sulkeutumisaika (s).
    static let popupSeconds: Double = 5.0

    private static let preferredTypes = ["play", "trail", "card"]

    /// Pelin korttisiirron tyyppi, kun laillisissa siirroissa ei ole korttisiirtoa (esim. paskahousussa vain pinon nosto).
    private static let fallbackCardType: [String: String] = [
        "paskahousu": "play", "ristiseiska": "play", "seiskanvaihto": "play", "ristikontra": "play",
        "marjapussi": "play", "ramina": "card", "kasino": "trail", "laistokasino": "trail",
        "tractor": "play",
    ]

    /// Siirto, jolla valitut kortit yritetään pelata: pelin korttisiirron tyyppi (play > trail > card > ensimmäinen kortillinen).
    /// nil jos kortteja ei ole, kortillisia siirtoja ei ole tai siirto on jo laillinen.
    static func attemptMove(_ moves: [LabeledMove], cards: [Card], gameId: String? = nil) -> JSONValue? {
        guard !cards.isEmpty else { return nil }
        let withCards = moves.filter { $0.move["cards"]?.arrayValue != nil }
        if withCards.isEmpty {
            guard let gameId, let type = fallbackCardType[gameId] else { return nil }
            return .object(["type": .string(type), "cards": .array(cards.map { .string($0.code) })])
        }
        let types = withCards.compactMap { $0.move["type"]?.stringValue }
        guard let type = preferredTypes.first(where: types.contains) ?? types.first else { return nil }
        if withCards.contains(where: { $0.move["type"]?.stringValue == type && MoveSelection.sameCards(MoveSelection.cards(of: $0), cards) }) { return nil }
        return .object(["type": .string(type), "cards": .array(cards.map { .string($0.code) })])
    }
}

/// Laittoman siirron sääntö-popup toastina: näytetään pöydän ulkopuolella (pöytäruudun yläreunassa omalla rivillään),
/// ei peitä pöytää eikä kättä. Sulkeutuu napauttamalla; ajastus (5 s) TableScreenissä.
struct RulePopupView: View {
    let text: String
    let onClose: () -> Void

    var body: some View {
        Button(action: onClose) {
            HStack(alignment: .top, spacing: 8) {
                Image(systemName: "xmark.octagon.fill").foregroundStyle(.red)
                Text(text).font(.callout).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
                Image(systemName: "xmark").font(.caption.weight(.bold)).foregroundStyle(.secondary)
            }
            .padding(.horizontal, 12).padding(.vertical, 8)
            .frame(maxWidth: 520)
            .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 12))
            .overlay(RoundedRectangle(cornerRadius: 12).stroke(.red.opacity(0.8), lineWidth: 1.5))
            .shadow(radius: 4, y: 2)
        }
        .buttonStyle(.plain)
        .padding(.horizontal, 10).padding(.vertical, 4)
        .accessibilityElement(children: .combine)
        .accessibilityLabel(Text(text))
        .accessibilityHint(Text("Napauta sulkeaksesi", bundle: .module))
        .accessibilityIdentifier("rule-toast")
    }
}

/// Sääntöopas: pelin säännöt (`eng.guide.<peli>`) ja tämän pöydän asetukset nykyisellä kielellä.
struct RulesGuideView: View {
    let gameId: String
    let gameName: String
    let settings: [String]
    @Environment(\.dismiss) private var dismiss

    private var lines: [String] {
        let text = EngineText.text(Msg(key: "eng.guide.\(gameId)"), fallback: "")
        return text.split(separator: "\n").map(String.init)
    }

    var body: some View {
        NavigationStack {
            List {
                // Tämän pöydän asetukset ensin ja korostettuina: kesken pelin näkee heti, mitkä säännöt ovat voimassa.
                Section(String(localized: "Tämän pöydän asetukset", bundle: .module)) {
                    if settings.isEmpty {
                        Text("Tässä pelissä ei ole säädettäviä asetuksia.", bundle: .module).foregroundStyle(.secondary)
                    } else {
                        ForEach(Array(settings.enumerated()), id: \.offset) { _, l in
                            Label { Text(l).fontWeight(.semibold) } icon: { Image(systemName: "checkmark.circle.fill").foregroundStyle(Color.accentColor) }
                                .listRowBackground(Color.accentColor.opacity(0.14))
                        }
                    }
                }
                .accessibilityIdentifier("rulesSettings")
                Section {
                    if lines.isEmpty {
                        Text("Tälle pelille ei ole sääntöopasta.", bundle: .module).foregroundStyle(.secondary)
                    } else {
                        ForEach(Array(lines.enumerated()), id: \.offset) { _, l in Text(l) }
                    }
                }
            }
            .navigationTitle(String(localized: "Sääntöopas", bundle: .module) + ": " + gameName)
            #if os(iOS)
            .navigationBarTitleDisplayMode(.inline)
            #endif
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button { dismiss() } label: { Text("Sulje", bundle: .module) } }
            }
        }
    }
}

/// Pöydän asetukset sääntöoppaaseen: pelin sääntöasetukset + lyöntipakan viuhka päällä/pois (pöytäasetus).
enum TableSettingsSummary {
    static func lines(game: GameInfo?, table: TableSummary, loc: EventLoc = .current) -> [String] {
        var out: [String] = game.map { g in
            g.configSchema.properties.isEmpty ? table.configSummary
                : g.configSchema.summarize(table.variantConfig, yes: loc.string("kyllä"), no: loc.string("ei"), english: loc.isEnglish)
        } ?? table.configSummary
        let inspect = PileInspect.enabled(table: table, game: game)
        out.append(loc.string("Lyöntipakan tutkiminen viuhkana") + ": " + (inspect ? loc.string("kyllä") : loc.string("ei")))
        return out
    }
}

/// Options-sivulaatikko: liukuu oikeasta reunasta; pelaajan asetukset ja sääntöoppaan avaus.
struct OptionsDrawer: View {
    @Binding var isOpen: Bool
    let onOpenRules: () -> Void
    var onLeave: (() -> Void)?
    @AppStorage(CardIndex.storageKey) private var finnishIndex = false
    @AppStorage(CardIndex.fourColorKey) private var fourColor = false
    @AppStorage(RuleHints.storageKey) private var rulePopups = true
    @AppStorage(DimPreference.storageKey) private var dimUnplayable = true
    @AppStorage(BurnSound.storageKey) private var sounds = true
    @Environment(\.kpReduceMotion) private var reduceMotion

    var body: some View {
        ZStack(alignment: .trailing) {
            if isOpen {
                Color.black.opacity(0.35).ignoresSafeArea()
                    .onTapGesture { isOpen = false }
                    .accessibilityHidden(true)
                    .transition(.opacity)
                VStack(alignment: .leading, spacing: 14) {
                    HStack {
                        Text("Valinnat", bundle: .module).font(.title3.bold())
                        Spacer()
                        Button { isOpen = false } label: { Image(systemName: "xmark.circle.fill") }
                            .buttonStyle(.plain).accessibilityLabel(Text("Sulje", bundle: .module))
                    }
                    Button(action: onOpenRules) { Label { Text("Sääntöopas", bundle: .module) } icon: { Image(systemName: "book") } }
                        .buttonStyle(.borderedProminent)
                    Toggle(isOn: $rulePopups) { Text("Näytä sääntöviestit laittomista siirroista", bundle: .module) }
                    Text("Kun kortti ei käy, ruudulle nousee viesti säännöstä, joka estää siirron.", bundle: .module)
                        .font(.caption).foregroundStyle(.secondary)
                    Toggle(isOn: $dimUnplayable) { Text("Tummenna pelaamattomat kortit", bundle: .module) }
                    Text("Omalla vuorollasi kortit, joita ei voi lyödä, näytetään tummennettuina.", bundle: .module)
                        .font(.caption).foregroundStyle(.secondary)
                    Toggle(isOn: $finnishIndex) { Text("Suomalaiset indeksit (1, 11–13)", bundle: .module) }
                    Toggle(isOn: $fourColor) { Text("Nelivärinen pakka", bundle: .module) }
                    Toggle(isOn: $sounds) { Text("Äänet", bundle: .module) }
                    if let onLeave {
                        Button(role: .destructive, action: onLeave) { Text("Poistu pöydästä", bundle: .module) }
                    }
                    Spacer()
                }
                .padding(18)
                .frame(width: 320)
                .frame(maxHeight: .infinity)
                .background(.regularMaterial)
                .transition(.move(edge: .trailing))
                .accessibilityAddTraits(.isModal)
            }
        }
        .animation(reduceMotion ? nil : .snappy(duration: 0.28), value: isOpen)
    }
}
