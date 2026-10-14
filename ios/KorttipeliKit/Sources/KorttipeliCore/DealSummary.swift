import Foundation

/// Kasinon/laistokasinon jaon (tai kierroksen) pisteyhteenveto. Vastaa engine/src/games/kasino.ts:n
/// DealSummary/UnitSummary/BreakdownItem/CasinoResultDetails-tyyppejä. Dekoodaus on sallivaa:
/// puuttuvat kentät saavat oletusarvon eikä tuntematon avain kaada mitään.
public struct BreakdownItem: Codable, Hashable, Sendable {
    /// cards, spades, tenOfDiamonds, twoOfSpades, aces, mokit, bonus (tuntematon sallitaan).
    public var key: String
    public var count: Int?
    public var points: Int

    public init(key: String, count: Int? = nil, points: Int) { self.key = key; self.count = count; self.points = points }

    enum CodingKeys: String, CodingKey { case key, count, points }
    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        key = (try? c.decodeIfPresent(String.self, forKey: .key)) ?? ""
        count = try? c.decodeIfPresent(Int.self, forKey: .count)
        points = (try? c.decodeIfPresent(Int.self, forKey: .points)) ?? 0
    }
}

public struct UnitSummary: Codable, Hashable, Sendable {
    public var unit: Int
    public var seats: [Int]
    /// KOKO kääntöpakka.
    public var pile: [String]
    public var pointCards: [String]
    public var breakdown: [BreakdownItem]
    public var total: Int
    public var cumulative: Int

    public init(unit: Int, seats: [Int] = [], pile: [String] = [], pointCards: [String] = [],
                breakdown: [BreakdownItem] = [], total: Int = 0, cumulative: Int = 0) {
        self.unit = unit; self.seats = seats; self.pile = pile; self.pointCards = pointCards
        self.breakdown = breakdown; self.total = total; self.cumulative = cumulative
    }

    enum CodingKeys: String, CodingKey { case unit, seats, pile, pointCards, breakdown, total, cumulative }
    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        unit = (try? c.decodeIfPresent(Int.self, forKey: .unit)) ?? 0
        seats = (try? c.decodeIfPresent([Int].self, forKey: .seats)) ?? []
        pile = (try? c.decodeIfPresent([String].self, forKey: .pile)) ?? []
        pointCards = (try? c.decodeIfPresent([String].self, forKey: .pointCards)) ?? []
        breakdown = (try? c.decodeIfPresent([BreakdownItem].self, forKey: .breakdown)) ?? []
        total = (try? c.decodeIfPresent(Int.self, forKey: .total)) ?? breakdown.reduce(0) { $0 + $1.points }
        cumulative = (try? c.decodeIfPresent(Int.self, forKey: .cumulative)) ?? total
    }
}

public struct DealSummary: Codable, Hashable, Sendable {
    public var dealNo: Int
    public var units: [UnitSummary]
    public var removed: [String]
    public var dead: [String]
    /// false = peli päättyi kesken jaon: kortti-/patapisteitä ei laskettu.
    public var complete: Bool

    public init(dealNo: Int, units: [UnitSummary] = [], removed: [String] = [], dead: [String] = [], complete: Bool = true) {
        self.dealNo = dealNo; self.units = units; self.removed = removed; self.dead = dead; self.complete = complete
    }

    enum CodingKeys: String, CodingKey { case dealNo, units, removed, dead, complete }
    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        dealNo = (try? c.decodeIfPresent(Int.self, forKey: .dealNo)) ?? 1
        units = (try? c.decodeIfPresent([UnitSummary].self, forKey: .units)) ?? []
        removed = (try? c.decodeIfPresent([String].self, forKey: .removed)) ?? []
        dead = (try? c.decodeIfPresent([String].self, forKey: .dead)) ?? []
        complete = (try? c.decodeIfPresent(Bool.self, forKey: .complete)) ?? true
    }

    /// Tapahtuman (`dealScore` / `roundScore`) `summary`-kenttä.
    public static func from(event: JSONValue) -> DealSummary? {
        guard let type = event["type"]?.stringValue, type == "dealScore" || type == "roundScore",
              let s = event["summary"] else { return nil }
        return decode(s)
    }

    static func decode(_ v: JSONValue) -> DealSummary? {
        guard let data = try? JSONEncoder().encode(v) else { return nil }
        return try? JSONDecoder().decode(DealSummary.self, from: data)
    }
}

/// `result.details` kasinossa ja laistokasinossa.
public struct CasinoResultDetails: Hashable, Sendable {
    public var lowerIsBetter: Bool
    public var deals: [DealSummary]

    public init(lowerIsBetter: Bool = false, deals: [DealSummary] = []) { self.lowerIsBetter = lowerIsBetter; self.deals = deals }

    /// nil jos details puuttuu tai siinä ei ole yhtään jakoa.
    public static func from(details: JSONValue?) -> CasinoResultDetails? {
        guard let details, case .array(let arr)? = details["deals"] else { return nil }
        let deals = arr.compactMap(DealSummary.decode)
        guard !deals.isEmpty else { return nil }
        return CasinoResultDetails(lowerIsBetter: details["lowerIsBetter"]?.boolValue ?? false, deals: deals)
    }
}
