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
    public func summarize(_ config: VariantConfig) -> [String] {
        orderedProperties.map { field in
            "\(field.property.title): \(field.property.formatValue(config[field.key] ?? field.property.default))"
        }
    }
}

extension ConfigProperty {
    /// Arvon näyttömuoto: kyllä/ei, enumTitle tai arvo sellaisenaan.
    public func formatValue(_ value: JSONValue) -> String {
        if type == .boolean {
            if case .bool(let b) = value { return b ? "kyllä" : "ei" }
            return value == .null ? "ei" : "kyllä"
        }
        if let e = `enum`, let titles = enumTitles, let i = e.firstIndex(of: value), i < titles.count {
            return titles[i]
        }
        return value.compactDescription
    }
}

extension GameInfo {
    /// Esiasetuksen mukainen täysi config (oletukset + esiasetus).
    public func config(applying preset: ConfigPreset?) -> VariantConfig {
        configSchema.resolved(preset?.config ?? [:])
    }

    /// Sallittu paikkamäärä.
    public var seatRange: ClosedRange<Int> { minPlayers...max(minPlayers, maxPlayers) }
}
