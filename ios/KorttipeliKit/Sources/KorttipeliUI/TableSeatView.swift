import SwiftUI
import KorttipeliCore

/// Vuoroajan rengas avatarin ympärillä.
struct TurnRing: View {
    let deadline: String?
    let total: TimeInterval
    var size: CGFloat = 48

    var body: some View {
        TimelineView(.periodic(from: .now, by: 0.5)) { ctx in
            let rem = TurnTimer.remaining(deadline: deadline, now: ctx.date)
            ZStack {
                Circle().stroke(Color.white.opacity(0.2), lineWidth: 3)
                if let rem {
                    let p = TurnTimer.progress(remaining: rem, total: max(total, rem))
                    Circle().trim(from: 0, to: p)
                        .stroke(p < 0.25 ? Color.red : Color.yellow, style: StrokeStyle(lineWidth: 3, lineCap: .round))
                        .rotationEffect(.degrees(-90))
                } else {
                    Circle().stroke(Color.yellow, lineWidth: 3)
                }
            }
            .frame(width: size, height: size)
            .accessibilityHidden(true)
        }
    }
}

/// Yksi pelaajapaikka pöydän kehällä.
struct TableSeatView: View {
    @Environment(\.kpReduceMotion) private var reduceMotion
    let seat: SeatDisplay
    let deadline: String?
    let turnTotal: TimeInterval
    /// Oma paikka: kädessä olevia kortteja ei piirretä viuhkana (käsi on alhaalla).
    let showFan: Bool
    /// Kertaluonteinen reaktio (voitto/häviö); nil = ei mitään. Idle johdetaan vuorosta.
    var reaction: AvatarReaction?
    /// Reaktiotapahtuman uniikki liipaisin (uusi arvo käynnistää animaation uudelleen).
    var reactionToken: Int = 0
    /// Kuplan sijainti: yläpaikoilla avatarin alla (ei leikkaudu ruudun yläreunaan).
    var propPlacement: PropPlacement = .above

    static let size = CGSize(width: 92, height: 114)

    var body: some View {
        VStack(spacing: 2) {
            ZStack {
                if seat.isActive { TurnRing(deadline: deadline, total: turnTotal, size: 46) }
                avatar.frame(width: 38, height: 38)
            }
            .frame(width: 46, height: 46)
            Text(seat.name)
                .font(.caption.weight(.semibold))
                .lineLimit(1).minimumScaleFactor(0.7)
                .foregroundStyle(.white)
            HStack(spacing: 4) {
                if showFan && seat.handCount > 0 {
                    OpponentHandView(count: seat.handCount, cardWidth: 11)
                    Text("\(seat.handCount)").font(.caption2.weight(.bold)).foregroundStyle(.white)
                }
                badges
                if let s = seat.scoreText {
                    Text("\(s) p", bundle: .module).font(.caption2.weight(.bold)).foregroundStyle(Color(hex: 0xFFD54F))
                        .lineLimit(1).minimumScaleFactor(0.7).layoutPriority(1)
                }
            }
            .frame(minHeight: 16)
            ForEach(Array(seat.infoLines.prefix(2).enumerated()), id: \.offset) { _, line in
                Text(line).font(.system(size: 9)).foregroundStyle(.white.opacity(0.8)).lineLimit(1).minimumScaleFactor(0.7)
            }
            if seat.isActive, let deadline {
                TimelineView(.periodic(from: .now, by: 1)) { ctx in
                    if let rem = TurnTimer.remaining(deadline: deadline, now: ctx.date) {
                        Text(TurnTimer.text(rem)).font(.system(size: 10, weight: .bold, design: .monospaced))
                            .foregroundStyle(rem < 10 ? Color.red : Color.yellow)
                    }
                }
            }
        }
        .padding(.horizontal, 6).padding(.vertical, 5)
        .frame(width: Self.size.width, height: Self.size.height, alignment: .top)
        .background(
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                .fill(Color.black.opacity(seat.isActive ? 0.5 : 0.32))
        )
        .overlay(
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                .strokeBorder(seat.isActive ? Color.yellow : (seat.isMe ? Color.white.opacity(0.6) : .clear), lineWidth: seat.isActive ? 2 : 1)
        )
        .shadow(color: seat.isActive ? Color.yellow.opacity(0.7) : .clear, radius: 8)
        .opacity(seat.isFree ? 0.55 : (seat.connected ? 1 : 0.7))
        .animation(.easeInOut(duration: 0.35).unless(reduceMotion), value: seat.isActive)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(accessibilityText)
    }

    @ViewBuilder
    private var avatar: some View {
        if seat.isFree {
            Circle().strokeBorder(Color.white.opacity(0.6), style: StrokeStyle(lineWidth: 1.5, dash: [3]))
        } else if let id = seat.avatarId {
            AvatarBadge(avatarId: id, name: seat.name, size: 38,
                        reaction: ReactionMapper.displayed(transient: reaction, isActive: seat.isActive),
                        reactionToken: reactionToken, propPlacement: propPlacement)
        } else {
            Circle().fill(Color.gray.gradient)
                .overlay(Image(systemName: "cpu").font(.system(size: 17)).foregroundStyle(.white))
        }
    }

    @ViewBuilder
    private var badges: some View {
        if seat.isBot {
            Image(systemName: "cpu").font(.system(size: 10)).foregroundStyle(.white.opacity(0.85))
        }
        if seat.autopilot {
            Text("AP", bundle: .module).font(.system(size: 9, weight: .heavy)).padding(.horizontal, 3)
                .background(Color.orange, in: Capsule()).foregroundStyle(.black)
        }
        if !seat.connected {
            Image(systemName: "wifi.slash").font(.system(size: 10)).foregroundStyle(.red)
        }
    }

    private var accessibilityText: String {
        var parts = [seat.name]
        if seat.isMe { parts.append(String(localized: "sinä", bundle: .module)) }
        if seat.isBot { parts.append(String(localized: "botti", bundle: .module)) }
        if seat.autopilot { parts.append(String(localized: "autopilotilla", bundle: .module)) }
        if !seat.connected { parts.append(String(localized: "ei yhteyttä", bundle: .module)) }
        if seat.handCount > 0 { parts.append(String(localized: "\(seat.handCount) korttia", bundle: .module)) }
        if let s = seat.scoreText { parts.append(String(localized: "\(s) pistettä", bundle: .module)) }
        parts.append(contentsOf: seat.infoLines)
        if seat.isActive { parts.append(String(localized: "vuorossa", bundle: .module)) }
        return parts.joined(separator: ", ")
    }
}
