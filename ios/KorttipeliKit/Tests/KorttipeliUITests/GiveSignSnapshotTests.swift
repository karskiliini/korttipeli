import Testing
import SwiftUI
import Foundation
@testable import KorttipeliUI

#if canImport(AppKit)
import AppKit

/// Piirtää antamisen merkin PNG-kuviksi, kun `KP_GIVE_SHOTS=<hakemisto>` on asetettu (silmämääräinen tarkistus; muuten ohitetaan).
@Suite("Risti-seiska: antamisen merkki, kuvat")
@MainActor
struct GiveSignSnapshotTests {
    private func mock(size: CGSize, compact: Bool, reduce: Bool, count: Int) -> some View {
        let seatSize = CGSize(width: 90, height: 80)
        let order = Array(0..<count)
        let pos = order.map { TableLayout.position(slot: $0, count: count, in: size, seatSize: seatSize) }
        return ZStack {
            Ellipse().fill(Color(hex: 0x14602F))
            ForEach(order, id: \.self) { i in
                VStack { Circle().fill(.white.opacity(0.8)).frame(width: 40, height: 40); Text(verbatim: i == 0 ? "Sinä" : "Botti \(i)").font(.caption).foregroundStyle(.white) }
                    .frame(width: seatSize.width, height: seatSize.height).position(pos[i])
            }
            GiveOverlayView(sign: GiveSign(giver: 0, receiver: 1, role: .other), giverPos: pos[0], receiverPos: pos[1], table: size, compact: compact, reduceMotion: reduce)
        }
        .frame(width: size.width, height: size.height)
        .background(Color(hex: 0x0E2A1A))
    }

    @Test func renders() throws {
        guard let dir = ProcessInfo.processInfo.environment["KP_GIVE_SHOTS"] else { return }
        try FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)
        let cases: [(String, CGSize, Bool, Bool, Int)] = [
            ("wide-3", CGSize(width: 700, height: 380), false, false, 3),
            ("wide-4-reduced", CGSize(width: 700, height: 380), false, true, 4),
            ("se-compact-3", CGSize(width: 359, height: 300), true, false, 3),
        ]
        for (name, size, compact, reduce, n) in cases {
            let r = ImageRenderer(content: mock(size: size, compact: compact, reduce: reduce, count: n))
            r.scale = 2
            guard let img = r.nsImage, let tiff = img.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff),
                  let png = rep.representation(using: .png, properties: [:]) else { Issue.record("render failed \(name)"); continue }
            try png.write(to: URL(fileURLWithPath: "\(dir)/\(name).png"))
        }
    }
}
#endif
