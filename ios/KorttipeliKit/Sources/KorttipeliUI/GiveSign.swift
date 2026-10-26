import SwiftUI
import KorttipeliCore

/// Risti-seiska, antopeli: antamisen merkki (SPEC §10, rules/risti-seiska.md "Antamisen merkki").
/// Vastaa web-toteutusta (web/src/game/giveSign.ts): pendingFor = kortin pyytäjä (vastaanottaja), antaja on edellinen paikka.
enum GiveRole: Equatable { case giver, receiver, other }

struct GiveSign: Equatable {
    var giver: Int
    var receiver: Int
    /// Katsojan rooli: antaja (valitsee kortin), vastaanottaja (odottaa) tai muu (sivusta seuraaja / katsoja).
    var role: GiveRole
}

enum GiveSignLogic {
    /// Näkymän leveys (pt), jonka alla käsi jätetään pois ja jäljelle jää vain nuoli ja korostus (iPhone SE: 375).
    static let compactMaxWidth: CGFloat = 400

    /// Merkki näytettävästä näkymästä: nil, kun kenenkään ei tarvitse antaa korttia.
    static func sign(base: BaseView?, mySeat: Int?) -> GiveSign? {
        guard let v = base, v.game == "ristiseiska", v.phase != "finished", let receiver = v.pendingFor, v.numPlayers >= 2,
              receiver >= 0, receiver < v.numPlayers else { return nil }
        let n = v.numPlayers
        let giver = (receiver + n - 1) % n
        let role: GiveRole = mySeat == giver ? .giver : (mySeat == receiver ? .receiver : .other)
        return GiveSign(giver: giver, receiver: receiver, role: role)
    }

    /// Kapea näkymä: vain nuoli ja korostus (ei kättä).
    static func isCompact(width: CGFloat) -> Bool { width > 0 && width <= compactMaxWidth }

    struct Geometry {
        var start: CGPoint
        var ctrl: CGPoint
        var end: CGPoint
        /// Nuolenkärki: kärki ja kaksi siipeä.
        var head: [CGPoint]
        /// Käden keskipiste (vastaanottajan puolella) ja kulma asteina (0 = sormet ylös) kohti antajaa.
        var hand: CGPoint
        var handAngle: Double
    }

    private static func lerp(_ a: CGPoint, _ b: CGPoint, _ t: CGFloat) -> CGPoint {
        CGPoint(x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t)
    }

    /// Geometria pisteinä: `giver` ja `receiver` ovat paikkojen keskipisteet pöydän koordinaateissa, `table` pöydän koko.
    /// Nuoli lähtee antajan paikalta pöydän keskustaa kohti ja kaartuu vastaanottajan suuntaan.
    static func geometry(giver g: CGPoint, receiver r: CGPoint, table: CGSize) -> Geometry {
        let c = CGPoint(x: table.width / 2, y: table.height / 2)
        let start = lerp(g, c, 0.3)
        let end = lerp(r, c, 0.32)
        let dx = end.x - start.x, dy = end.y - start.y
        let len = max(hypot(dx, dy), 1)
        let sign: CGFloat = dx > 1 ? 1 : (dx < -1 ? -1 : (dy >= 0 ? -1 : 1))
        let nx = -dy / len * sign, ny = dx / len * sign
        let mid = lerp(start, end, 0.5)
        let ctrl = CGPoint(x: mid.x + nx * 0.34 * len, y: mid.y + ny * 0.34 * len)
        let ex = end.x - ctrl.x, ey = end.y - ctrl.y
        let el = max(hypot(ex, ey), 1)
        let ux = ex / el, uy = ey / el
        let s = min(18, max(10, len * 0.07))
        let head = [
            end,
            CGPoint(x: end.x - ux * s - uy * s * 0.6, y: end.y - uy * s + ux * s * 0.6),
            CGPoint(x: end.x - ux * s + uy * s * 0.6, y: end.y - uy * s - ux * s * 0.6),
        ]
        let angle = atan2(g.x - r.x, -(g.y - r.y)) * 180 / .pi
        return Geometry(start: start, ctrl: ctrl, end: end, head: head, hand: lerp(r, g, 0.2), handAngle: Double(angle))
    }

    /// Ohjeteksti: antajalle ohje, muille selite.
    static func hint(_ sign: GiveSign, name: (Int) -> String) -> String {
        switch sign.role {
        case .giver: return String(localized: "Anna kortti – valitse käsistäsi kortti, jonka annat \(name(sign.receiver))", bundle: .module)
        case .receiver: return String(localized: "\(name(sign.giver)) miettii, minkä kortin antaa sinulle", bundle: .module)
        case .other: return String(localized: "\(name(sign.giver)) miettii, minkä kortin antaa pelaajalle \(name(sign.receiver))", bundle: .module)
        }
    }
}

private let giveGold = Color(hex: 0xFFD54F)

private struct GiveQuad: Shape {
    var start: CGPoint, ctrl: CGPoint, end: CGPoint
    func path(in rect: CGRect) -> Path {
        var p = Path()
        p.move(to: start)
        p.addQuadCurve(to: end, control: ctrl)
        return p
    }
}

/// Yksinkertainen vektorikäsi (avoin kämmen, sormet ylös) hihalla, 60 x 96.
struct GiveHandFigure: View {
    var body: some View {
        let skin = Color(hex: 0xF1C9A5), edge = Color(hex: 0xB98A63)
        ZStack(alignment: .topLeading) {
            Path { p in
                p.move(to: CGPoint(x: 14, y: 96)); p.addLine(to: CGPoint(x: 18, y: 66)); p.addLine(to: CGPoint(x: 44, y: 66))
                p.addLine(to: CGPoint(x: 48, y: 96)); p.closeSubpath()
            }
            .fill(Color(hex: 0x2F5F8F))
            RoundedRectangle(cornerRadius: 12).fill(skin).overlay(RoundedRectangle(cornerRadius: 12).stroke(edge, lineWidth: 1.5))
                .frame(width: 30, height: 40).offset(x: 15, y: 30)
            ForEach(Array([(15.0, 8.0, 34.0), (23, 2, 40), (31, 4, 38), (39, 12, 30)].enumerated()), id: \.offset) { _, f in
                RoundedRectangle(cornerRadius: 3.5).fill(skin).overlay(RoundedRectangle(cornerRadius: 3.5).stroke(edge, lineWidth: 1.5))
                    .frame(width: 7, height: f.2).offset(x: f.0, y: f.1)
            }
            RoundedRectangle(cornerRadius: 4.5).fill(skin).overlay(RoundedRectangle(cornerRadius: 4.5).stroke(edge, lineWidth: 1.5))
                .frame(width: 9, height: 26).rotationEffect(.degrees(-28)).offset(x: 4, y: 38)
        }
        .frame(width: 60, height: 96, alignment: .topLeading)
        .shadow(color: .black.opacity(0.5), radius: 2, y: 2)
        .accessibilityHidden(true)
    }
}

/// Pöydän päällä: kaareva piirtyvä nuoli antajan alueelta vastaanottajan suuntaan ja (leveällä näytöllä) heiluva käsi.
/// Reduce Motion: nuoli ja käsi paikallaan, ei piirtoa eikä heilumista. Kapealla näytöllä vain nuoli.
struct GiveOverlayView: View {
    let sign: GiveSign
    let giverPos: CGPoint
    let receiverPos: CGPoint
    let table: CGSize
    let compact: Bool
    let reduceMotion: Bool
    @State private var progress: CGFloat = 0
    @State private var wave = false

    var body: some View {
        let g = GiveSignLogic.geometry(giver: giverPos, receiver: receiverPos, table: table)
        let shown = reduceMotion ? 1 : progress
        ZStack {
            GiveQuad(start: g.start, ctrl: g.ctrl, end: g.end)
                .trim(from: 0, to: shown)
                .stroke(giveGold.opacity(0.92), style: StrokeStyle(lineWidth: compact ? 4 : 5, lineCap: .round))
                .shadow(color: .black.opacity(0.6), radius: 3)
            Path { p in
                p.move(to: g.head[0]); p.addLine(to: g.head[1]); p.addLine(to: g.head[2]); p.closeSubpath()
            }
            .fill(giveGold)
            .opacity(reduceMotion || progress >= 0.99 ? 1 : 0)
            .shadow(color: .black.opacity(0.6), radius: 3)
            if !compact {
                GiveHandFigure()
                    .rotationEffect(.degrees(reduceMotion ? 0 : (wave ? 7 : -7)), anchor: UnitPoint(x: 0.5, y: 0.9))
                    .offset(y: reduceMotion ? 0 : (wave ? -6 : 0))
                    .rotationEffect(.degrees(g.handAngle))
                    .position(g.hand)
            }
        }
        .frame(width: table.width, height: table.height)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
        .onAppear {
            guard !reduceMotion else { return }
            withAnimation(.easeOut(duration: 1.1)) { progress = 1 }
            withAnimation(.easeInOut(duration: 1.3).repeatForever(autoreverses: true)) { wave = true }
        }
    }
}

/// Antajan korttien korostus: kultainen kehys ja hehku (Reduce Motion: staattinen, ei sykettä).
struct GiveCardGlow: ViewModifier {
    let active: Bool
    let cornerRadius: CGFloat
    let reduceMotion: Bool
    @State private var pulse = false
    func body(content: Content) -> some View {
        content
            .overlay {
                if active {
                    RoundedRectangle(cornerRadius: cornerRadius, style: .continuous).strokeBorder(giveGold, lineWidth: 2.5)
                        .shadow(color: giveGold.opacity(reduceMotion ? 0.8 : (pulse ? 0.95 : 0.55)), radius: reduceMotion ? 8 : (pulse ? 10 : 5))
                }
            }
            .onAppear {
                guard active, !reduceMotion else { return }
                withAnimation(.easeInOut(duration: 1.4).repeatForever(autoreverses: true)) { pulse = true }
            }
    }
}

/// Ohjeteksti käden yläpuolella.
struct GiveHintView: View {
    let text: String
    let role: GiveRole
    var body: some View {
        Text(text)
            .font(.callout.weight(.bold)).multilineTextAlignment(.center)
            .foregroundStyle(role == .giver ? Color(hex: 0xFFF8DC) : .white)
            .padding(.horizontal, 12).padding(.vertical, 4)
            .background(role == .giver ? Color(hex: 0x7A5A00) : Color(hex: 0x1E3F8A), in: Capsule())
            .overlay(Capsule().strokeBorder(giveGold, lineWidth: 2))
            .frame(maxWidth: .infinity)
            .accessibilityAddTraits(.updatesFrequently)
    }
}
