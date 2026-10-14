import Foundation

// Sama logiikka kuin engine/src/core/config.ts (defaultConfig, summarizeConfig).

extension ConfigSchema {
    /// Skeeman oletusarvot.
    public func defaultConfig() -> VariantConfig {
        var out: VariantConfig = [:]
        for (key, prop) in properties { out[key] = prop.default }
        return out
    }

    /// Täydentää osittaisen configin oletuksilla. Skeemaan kuulumattomat avaimet pudotetaan.
    public func resolved(_ partial: VariantConfig) -> VariantConfig {
        var out = defaultConfig()
        for (key, value) in partial where properties[key] != nil { out[key] = value }
        return out
    }

    /// Rivit muotoa "Kova kakkonen: kyllä" (skeeman järjestyksessä).
    /// `english`: käytä englanninkielisiä kenttiä (titleEn, enumTitlesEn), puuttuessa suomea.
    public func summarize(_ config: VariantConfig, yes: String = "kyllä", no: String = "ei", english: Bool = false) -> [String] {
        orderedProperties.map { field in
            "\(field.property.displayTitle(english: english)): \(field.property.formatValue(config[field.key] ?? field.property.default, yes: yes, no: no, english: english))"
        }
    }
}

extension ConfigProperty {
    /// Arvon näyttömuoto: kyllä/ei, enumTitle tai arvo sellaisenaan.
    public func formatValue(_ value: JSONValue, yes: String = "kyllä", no: String = "ei", english: Bool = false) -> String {
        if type == .boolean {
            if case .bool(let b) = value { return b ? yes : no }
            return value == .null ? no : yes
        }
        if let e = `enum`, let i = e.firstIndex(of: value), let t = enumTitle(at: i, english: english) { return t }
        return value.compactDescription
    }

    /// Kentän nimi kielellä (en: titleEn, puuttuessa title).
    public func displayTitle(english: Bool) -> String { english ? (titleEn ?? title) : title }

    public func displayDescription(english: Bool) -> String? { english ? (descriptionEn ?? description) : description }

    /// enum-arvon näyttönimi kielellä (en: enumTitlesEn, puuttuessa enumTitles); nil jos nimeä ei ole.
    public func enumTitle(at i: Int, english: Bool) -> String? {
        let titles = english ? (enumTitlesEn ?? enumTitles) : enumTitles
        guard let titles, i < titles.count else { return nil }
        return titles[i]
    }
}

extension ConfigPreset {
    /// Esiasetuksen näyttönimi kielellä (en: nameEn, puuttuessa name).
    public func displayName(english: Bool) -> String { english ? (nameEn ?? name) : name }
}

extension GameInfo {
    /// Pelin näyttönimi kielellä (en: nameEn, puuttuessa name).
    public func displayName(english: Bool) -> String { english ? (nameEn ?? name) : name }

    /// Esiasetuksen mukainen täysi config (oletukset + esiasetus).
    public func config(applying preset: ConfigPreset?) -> VariantConfig {
        configSchema.resolved(preset?.config ?? [:])
    }

    /// Uuden pöydän oletuspaikkamäärä: esiasetuksen players, pelin defaultPlayers tai min(4, max); rajattuna.
    public func defaultSeats(applying preset: ConfigPreset? = nil) -> Int {
        let n = preset?.players ?? defaultPlayers ?? min(4, maxPlayers)
        return min(max(n, minPlayers), maxPlayers)
    }

    /// Paikkamäärä, johon asetukset lukitsevat pöydän (kasinon 8 syrjään pantua korttia: vain kaksinpeli), tai nil.
    public func lockedSeats(for values: VariantConfig) -> Int? {
        id == "kasino" && values["removeEightCards"]?.boolValue == true && seatRange.contains(2) ? 2 : nil
    }

    /// Sallittu paikkamäärä.
    public var seatRange: ClosedRange<Int> { minPlayers...max(minPlayers, maxPlayers) }
}
