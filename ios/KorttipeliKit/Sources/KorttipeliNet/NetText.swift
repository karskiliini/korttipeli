import Foundation

/// Verkkokerroksen käyttäjälle näkyvät tekstit (käännökset: Resources/Localizable.xcstrings).
public enum NetText {
    public static func string(_ v: String.LocalizationValue, locale: Locale = .current) -> String {
        String(localized: v, bundle: .module, locale: locale)
    }

    /// Hakee käännöksen pakotetusti tietyllä kielellä (testit).
    static func string(_ v: String.LocalizationValue, language: String) -> String {
        let b = Bundle.module.path(forResource: language, ofType: "lproj").flatMap(Bundle.init(path:)) ?? .module
        return String(localized: v, bundle: b, locale: Locale(identifier: language))
    }
}
