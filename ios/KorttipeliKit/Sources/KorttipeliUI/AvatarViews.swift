import SwiftUI
import KorttipeliCore

extension Color {
    init(hex: UInt32) {
        self.init(red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255)
    }
}

/// Väripallo, jossa SF Symbol (tunnettu hahmo) tai nimikirjaimet.
public struct AvatarBadge: View {
    let avatarId: String
    let name: String
    let size: CGFloat

    public init(avatarId: String, name: String = "", size: CGFloat = 40) {
        self.avatarId = avatarId; self.name = name; self.size = size
    }

    public var body: some View {
        let avatar = Avatar.find(avatarId)
        ZStack {
            Circle().fill(Color(hex: avatar?.colorHex ?? 0x6B7280).gradient)
            if let avatar {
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
        .accessibilityLabel(avatar?.name ?? name)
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
