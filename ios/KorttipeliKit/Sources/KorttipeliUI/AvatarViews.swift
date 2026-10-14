import SwiftUI
#if canImport(UIKit)
import UIKit
#elseif canImport(AppKit)
import AppKit
#endif
import KorttipeliCore

extension Color {
    init(hex: UInt32) {
        self.init(red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255)
    }
}

/// Avatar-kuvitus (assets/avatars → Avatars.xcassets, kuvanimi `avatar-<id>`).
enum AvatarArtwork {
    static func name(_ id: String) -> String { "avatar-\(id)" }

    static func exists(_ id: String) -> Bool {
        #if canImport(UIKit)
        return UIImage(named: name(id), in: .module, compatibleWith: nil) != nil
        #elseif canImport(AppKit)
        return Bundle.module.image(forResource: NSImage.Name(name(id))) != nil
        #else
        return false
        #endif
    }
}

/// Avatar: kuva kun resurssi löytyy, muuten väripallo, jossa SF Symbol (tunnettu hahmo) tai nimikirjaimet.
public struct AvatarBadge: View {
    let avatarId: String
    let name: String
    let size: CGFloat
    let reaction: AvatarReaction
    let reactionToken: Int
    var propPlacement: PropPlacement = .above

    @Environment(\.kpReduceMotion) private var reduceMotion

    public init(avatarId: String, name: String = "", size: CGFloat = 40, reaction: AvatarReaction = .none) {
        self.init(avatarId: avatarId, name: name, size: size, reaction: reaction, reactionToken: 0)
    }

    init(avatarId: String, name: String = "", size: CGFloat = 40, reaction: AvatarReaction, reactionToken: Int,
         propPlacement: PropPlacement = .above) {
        self.avatarId = avatarId; self.name = name; self.size = size
        self.reaction = reaction; self.reactionToken = reactionToken; self.propPlacement = propPlacement
    }

    public var body: some View {
        content
            .overlay { reactionOverlay }
            .modifier(ReactionMotion(reaction: reaction, token: reactionToken, reduceMotion: reduceMotion,
                                     style: characterReaction.motion))
            .overlay(alignment: propPlacement.overlayAlignment) { propBubble }
    }

    private var characterReaction: CharacterReaction {
        CharacterReactions.reaction(avatarId: avatarId, kind: reaction)
    }

    /// Hahmokohtainen rekvisiitta (kupla avatarin yläpuolella); vain kertaluonteisille reaktioille.
    @ViewBuilder
    private var propBubble: some View {
        if reaction.isOneShot, let prop = characterReaction.prop {
            ReactionPropView(prop: prop, size: size, rises: characterReaction.motion == .rise,
                             reduceMotion: reduceMotion)
                .id(reactionToken)
                // Yläpuolella: kupla kokonaan avatarin yllä (ei peitä kasvoja). Yläpaikoilla (ei tilaa ylhäällä) kupla on
                // avatarin vieressä huovan keskustaa kohti: ei leikkaudu ruudun yläreunaan eikä peitä nimeä.
                .frame(width: propPlacement == .above ? nil : 0, height: 0, alignment: propPlacement.frameAlignment)
                .offset(x: propPlacement == .right ? 4 : (propPlacement == .left ? -4 : 0), y: propPlacement == .above ? -2 : 0)
                .allowsHitTesting(false)
                .accessibilityHidden(true)
        }
    }

    @ViewBuilder
    private var reactionOverlay: some View {
        switch reaction {
        case .win:
            Circle().strokeBorder(Color(hex: 0xFFD54F), lineWidth: max(2, size * 0.07))
                .shadow(color: Color(hex: 0xFFD54F), radius: size * 0.15)
                .allowsHitTesting(false)
        case .lose:
            Circle().fill(Color.red.opacity(0.35)).allowsHitTesting(false)
        default:
            EmptyView()
        }
    }

    private var content: some View {
        let avatar = Avatar.find(avatarId)
        return ZStack {
            if let avatar, AvatarArtwork.exists(avatar.id) {
                Image(AvatarArtwork.name(avatar.id), bundle: .module)
                    .resizable().scaledToFit()
            } else {
                Circle().fill(Color(hex: avatar?.colorHex ?? 0x6B7280).gradient)
            }
            if let avatar, AvatarArtwork.exists(avatar.id) {
                // kuvituksen päälle ei piirretä symbolia eikä nimikirjaimia
            } else if let avatar {
                Image(systemName: avatar.symbol)
                    .font(.system(size: size * 0.45, weight: .semibold))
                    .foregroundStyle(.white)
            } else {
                Text(Avatar.initials(of: name))
                    .font(.system(size: size * 0.4, weight: .bold, design: .rounded))
                    .foregroundStyle(.white)
            }
        }
        .frame(width: size, height: size)
        .saturation(reaction == .lose ? 0.35 : 1)
        .accessibilityLabel(avatar?.name ?? name)
    }
}

extension PropPlacement {
    var overlayAlignment: Alignment { switch self { case .above: .top; case .left: .leading; case .right: .trailing } }
    var frameAlignment: Alignment { switch self { case .above: .bottom; case .left: .trailing; case .right: .leading } }
}

/// Liike-animaatiot SwiftUI-transformeina. Reduce Motion: ei liikettä (vain väri/kehä).
private struct ReactionMotion: ViewModifier {
    let reaction: AvatarReaction
    let token: Int
    let reduceMotion: Bool
    var style: ReactionMotionStyle = .spin

    /// Liiketyypin parametrit: pompun korkeudet, kulma puolivälissä/lopussa, suurennus, tärinän amplitudi.
    private struct Params {
        var h1 = 0.0, h2 = 0.0, aMid = 0.0, aEnd = 0.0, scale = 1.0, shake = 0.0
    }

    private static func params(_ s: ReactionMotionStyle) -> Params {
        switch s {
        case .spin: Params(h1: -10, h2: -6, aMid: 180, aEnd: 360, scale: 1.2)
        case .hop: Params(h1: -14, h2: -8, scale: 1.15)
        case .shake: Params(shake: 5)
        case .bow: Params(aMid: 14)
        case .rise: Params(h1: -4, h2: -2, scale: 1.05)
        }
    }

    private struct Frame {
        var scale = 1.0, dx = 0.0, dy = 0.0, angle = 0.0, sparkle = 0.0
    }

    func body(content: Content) -> some View {
        if reduceMotion {
            content
        } else if reaction == .idle {
            TimelineView(.animation(minimumInterval: 1.0 / 30)) { ctx in
                let t = ctx.date.timeIntervalSinceReferenceDate
                content
                    .scaleEffect(1 + 0.03 * sin(t * 2.2))
                    .rotationEffect(.degrees(2 * sin(t * 1.1)))
            }
        } else {
            content
                .overlay { if reaction == .win { Sparkles(trigger: reaction).id(token) } }
                .keyframeAnimator(initialValue: Frame(), trigger: ReactionTrigger(reaction: reaction, token: token)) { view, f in
                    view.scaleEffect(f.scale).offset(x: f.dx, y: f.dy).rotationEffect(.degrees(f.angle))
                } keyframes: { _ in
                    // Samat raidat kaikille liiketyypeille; arvot tulevat tyypin parametreista.
                    let p = Self.params(style)
                    KeyframeTrack(\.dy) {
                        CubicKeyframe(p.h1, duration: 0.25)
                        CubicKeyframe(0, duration: 0.25)
                        CubicKeyframe(p.h2, duration: 0.2)
                        CubicKeyframe(0, duration: 0.2)
                    }
                    KeyframeTrack(\.angle) {
                        CubicKeyframe(p.aMid, duration: 0.35)
                        CubicKeyframe(p.aEnd, duration: 0.35)
                    }
                    KeyframeTrack(\.scale) {
                        CubicKeyframe(p.scale, duration: 0.3)
                        CubicKeyframe(1, duration: 0.4)
                    }
                    KeyframeTrack(\.dx) {
                        LinearKeyframe(-p.shake, duration: 0.07)
                        LinearKeyframe(p.shake, duration: 0.07)
                        LinearKeyframe(-p.shake * 0.8, duration: 0.07)
                        LinearKeyframe(p.shake * 0.8, duration: 0.07)
                        LinearKeyframe(-p.shake * 0.4, duration: 0.07)
                        LinearKeyframe(p.shake * 0.4, duration: 0.07)
                        LinearKeyframe(0, duration: 0.07)
                    }
                }
        }
    }
}

/// Hahmokohtainen rekvisiitta: kupla (emoji tai lyhyt teksti), joka ponnahtaa esiin ja häipyy (~1,8 s).
/// Reduce Motion: ei liikettä (ei skaalausta eikä siirtymää), vain staattinen kupla joka häivyy.
private struct ReactionPropView: View {
    let prop: ReactionProp
    let size: CGFloat
    let rises: Bool
    let reduceMotion: Bool
    @State private var phase = 0   // 0 = alku, 1 = näkyvissä, 2 = häipyy

    var body: some View {
        bubble
            .opacity(phase == 1 ? 1 : 0)
            .scaleEffect(reduceMotion || phase != 0 ? 1 : 0.4)
            .offset(y: reduceMotion ? 0 : (phase == 0 ? 4 : (phase == 2 ? (rises ? -18 : -6) : 0)))
            .task {
                withAnimation(.spring(duration: 0.3)) { phase = 1 }
                try? await Task.sleep(for: .seconds(1.1))
                withAnimation(.easeIn(duration: 0.4)) { phase = 2 }
            }
    }

    private var bubble: some View {
        Group {
            switch prop {
            case .emoji(let e):
                Text(e).font(.system(size: max(12, size * 0.42)))
            case .text(let key):
                Text(LocalizedStringKey(key), bundle: .module)
                    .font(.system(size: 10, weight: .bold, design: .rounded))
                    .foregroundStyle(.black)
            }
        }
        .lineLimit(1)
        .fixedSize()
        .padding(.horizontal, 6).padding(.vertical, 2)
        .background(Capsule().fill(Color.white.opacity(0.95)))
        .overlay(Capsule().strokeBorder(Color.black.opacity(0.25), lineWidth: 0.5))
        .shadow(color: .black.opacity(0.3), radius: 2, y: 1)
    }
}

/// Kultainen säihke: neljä tähteä, jotka laajenevat ja häviävät.
private struct Sparkles: View {
    let trigger: AvatarReaction
    @State private var go = false

    var body: some View {
        GeometryReader { geo in
            let r = geo.size.width / 2
            ZStack {
                ForEach(0..<4, id: \.self) { i in
                    let a = Double(i) * .pi / 2 + .pi / 4
                    Image(systemName: "sparkle")
                        .font(.system(size: geo.size.width * 0.3))
                        .foregroundStyle(Color(hex: 0xFFD54F))
                        .offset(x: cos(a) * r * (go ? 1.15 : 0.4), y: sin(a) * r * (go ? 1.15 : 0.4))
                        .scaleEffect(go ? 1 : 0.3)
                        .opacity(go ? 0 : 1)
                }
            }
            .frame(width: geo.size.width, height: geo.size.height)
        }
        .allowsHitTesting(false)
        .onAppear { withAnimation(.easeOut(duration: 1.0)) { go = true } }
    }
}

struct AvatarPicker: View {
    @Binding var selection: String
    private let columns = [GridItem(.adaptive(minimum: 84), spacing: 12)]

    var body: some View {
        LazyVGrid(columns: columns, spacing: 12) {
            ForEach(Avatar.all) { avatar in
                Button {
                    selection = avatar.id
                } label: {
                    VStack(spacing: 6) {
                        AvatarBadge(avatarId: avatar.id, name: avatar.name, size: 52)
                            .overlay(Circle().stroke(Color.accentColor, lineWidth: selection == avatar.id ? 3 : 0).padding(-4))
                        Text(avatar.name).font(.caption).lineLimit(1)
                    }
                    .frame(maxWidth: .infinity)
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(selection == avatar.id ? .isSelected : [])
            }
        }
    }
}
