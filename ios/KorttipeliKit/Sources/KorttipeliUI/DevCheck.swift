#if DEBUG
import Foundation
import os

/// DEBUG-tarkistusten kirjaus (docs/animaatiojono.md 3.11): poikkeamat kirjataan `Logger`illa; testit voivat kerätä ne `strict`-tilassa.
enum DevCheck {
    static let log = Logger(subsystem: "fi.korttipeli", category: "devcheck")
}
#endif
