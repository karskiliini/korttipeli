import Foundation

/// JSON-dekoodaus, joka säilyttää skeemakenttien järjestyksen (Swiftin Codable-sanakirja ei säilytä).
public enum ProtocolCoding {
    public static func encodeClient(_ message: ClientMessage) throws -> Data {
        try JSONEncoder().encode(message)
    }

    public static func decodeServer(_ data: Data) throws -> ServerMessage {
        let message = try JSONDecoder().decode(ServerMessage.self, from: data)
        if case .welcome(var w) = message {
            applyOrder(to: &w.games, from: data, path: ["games"])
            return .welcome(w)
        }
        return message
    }

    public static func decodeGames(_ data: Data) throws -> [GameInfo] {
        var games = try JSONDecoder().decode([GameInfo].self, from: data)
        applyOrder(to: &games, from: data, path: [])
        return games
    }

    static func applyOrder(to games: inout [GameInfo], from data: Data, path: [String]) {
        guard let root = OrderedJSON.parse(data) else { return }
        var node: OrderedJSON? = root
        for p in path { node = node?.member(p) }
        guard case .array(let items)? = node else { return }
        for (i, item) in items.enumerated() where i < games.count {
            if case .object(let members)? = item.member("configSchema")?.member("properties") {
                games[i].configSchema.order = members.map(\.0)
            }
        }
    }
}

/// Minimaalinen JSON-jäsentäjä, joka säilyttää objektien avainten järjestyksen.
indirect enum OrderedJSON {
    case object([(String, OrderedJSON)])
    case array([OrderedJSON])
    case scalar

    func member(_ key: String) -> OrderedJSON? {
        if case .object(let m) = self { return m.first { $0.0 == key }?.1 }
        return nil
    }

    static func parse(_ data: Data) -> OrderedJSON? {
        var p = Parser(bytes: Array(data))
        return p.value()
    }

    private struct Parser {
        let bytes: [UInt8]
        var i = 0
        init(bytes: [UInt8]) { self.bytes = bytes }

        mutating func ws() { while i < bytes.count, [0x20, 0x09, 0x0A, 0x0D].contains(bytes[i]) { i += 1 } }

        mutating func value() -> OrderedJSON? {
            ws()
            guard i < bytes.count else { return nil }
            switch bytes[i] {
            case UInt8(ascii: "{"):
                i += 1
                var members: [(String, OrderedJSON)] = []
                ws()
                if i < bytes.count, bytes[i] == UInt8(ascii: "}") { i += 1; return .object(members) }
                while true {
                    ws()
                    guard let k = string() else { return nil }
                    ws()
                    guard i < bytes.count, bytes[i] == UInt8(ascii: ":") else { return nil }
                    i += 1
                    guard let v = value() else { return nil }
                    members.append((k, v))
                    ws()
                    guard i < bytes.count else { return nil }
                    if bytes[i] == UInt8(ascii: ",") { i += 1; continue }
                    if bytes[i] == UInt8(ascii: "}") { i += 1; return .object(members) }
                    return nil
                }
            case UInt8(ascii: "["):
                i += 1
                var items: [OrderedJSON] = []
                ws()
                if i < bytes.count, bytes[i] == UInt8(ascii: "]") { i += 1; return .array(items) }
                while true {
                    guard let v = value() else { return nil }
                    items.append(v)
                    ws()
                    guard i < bytes.count else { return nil }
                    if bytes[i] == UInt8(ascii: ",") { i += 1; continue }
                    if bytes[i] == UInt8(ascii: "]") { i += 1; return .array(items) }
                    return nil
                }
            case UInt8(ascii: "\""):
                return string() == nil ? nil : .scalar
            default:
                // luku, true/false/null
                while i < bytes.count, ![0x2C, 0x7D, 0x5D, 0x20, 0x0A, 0x0D, 0x09].contains(bytes[i]) { i += 1 }
                return .scalar
            }
        }

        mutating func string() -> String? {
            guard i < bytes.count, bytes[i] == UInt8(ascii: "\"") else { return nil }
            i += 1
            var out: [UInt8] = []
            while i < bytes.count {
                let b = bytes[i]
                if b == UInt8(ascii: "\"") {
                    i += 1
                    return String(decoding: out, as: UTF8.self)
                }
                if b == UInt8(ascii: "\\") {
                    i += 1
                    guard i < bytes.count else { return nil }
                    switch bytes[i] {
                    case UInt8(ascii: "n"): out.append(0x0A)
                    case UInt8(ascii: "t"): out.append(0x09)
                    case UInt8(ascii: "u"):
                        // \uXXXX: avaimissa harvinainen; säilytetään korvausmerkkinä
                        i += 4
                        out.append(contentsOf: Array("?".utf8))
                    default: out.append(bytes[i])
                    }
                    i += 1
                    continue
                }
                out.append(b)
                i += 1
            }
            return nil
        }
    }
}
