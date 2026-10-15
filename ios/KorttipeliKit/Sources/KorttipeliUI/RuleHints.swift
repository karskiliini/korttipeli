import SwiftUI
import KorttipeliCore

/// Sääntö-popupit: pelaajakohtainen kytkin (UserDefaults/@AppStorage) ja laittoman yrityksen siirron muodostus
/// (peilaa webin game/ruleHints.ts).
enum RuleHints {
    /// Kytkin "sääntö-popupit päällä"; oletus päällä.
    static let storageKey = "korttipeli.rulePopups"
    /// Popupin automaattinen sulkeutumisaika (s).
    static let popupSeconds: Double = 5.2

    private static let preferredTypes = ["play", "trail", "card"]

    /// Pelin korttisiirron tyyppi, kun laillisissa siirroissa ei ole korttisiirtoa (esim. paskahousussa vain pinon nosto).
    private static let fallbackCardType: [String: String] = [
        "paskahousu": "play", "ristiseiska": "play", "seiskanvaihto": "play", "ristikontra": "play",
        "marjapussi": "play", "ramina": "card", "kasino": "trail", "laistokasino": "trail",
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

/// Laittoman siirron sääntö-popup: pomppaa pöydän ylälaitaan, sulkeutuu itsestään.
struct RulePopupView: View {
    let text: String
    let onClose: () -> Void
    let onDisable: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Label { Text("Siirto ei ole sallittu", bundle: .module).font(.headline) } icon: { Image(systemName: "xmark.octagon.fill") }
                .foregroundStyle(.red)
            Text(text).font(.callout).fixedSize(horizontal: false, vertical: true)
            HStack {
                Button(role: .none, action: onDisable) { Text("Älä näytä näitä", bundle: .module).font(.caption).underline() }
                    .buttonStyle(.plain).foregroundStyle(.secondary)
                Spacer()
                Button(action: onClose) { Text("Sulje", bundle: .module) }.buttonStyle(.bordered).controlSize(.small)
            }
        }
        .padding(14)
        .frame(maxWidth: 420)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 14))
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(.red, lineWidth: 2))
        .shadow(radius: 12)
        .padding(.horizontal, 16)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isStaticText)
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
                Section {
                    if lines.isEmpty {
                        Text("Tälle pelille ei ole sääntöopasta.", bundle: .module).foregroundStyle(.secondary)
                    } else {
                        ForEach(Array(lines.enumerated()), id: \.offset) { _, l in Text(l) }
                    }
                }
                Section(String(localized: "Tämän pöydän asetukset", bundle: .module)) {
                    if settings.isEmpty {
                        Text("Tässä pelissä ei ole säädettäviä asetuksia.", bundle: .module).foregroundStyle(.secondary)
                    } else {
                        ForEach(Array(settings.enumerated()), id: \.offset) { _, l in Text(l) }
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

/// Options-sivulaatikko: liukuu oikeasta reunasta; pelaajan asetukset ja sääntöoppaan avaus.
struct OptionsDrawer: View {
    @Binding var isOpen: Bool
    let onOpenRules: () -> Void
    var onLeave: (() -> Void)?
    @AppStorage(CardIndex.storageKey) private var finnishIndex = false
    @AppStorage(CardIndex.fourColorKey) private var fourColor = false
    @AppStorage(RuleHints.storageKey) private var rulePopups = true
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
