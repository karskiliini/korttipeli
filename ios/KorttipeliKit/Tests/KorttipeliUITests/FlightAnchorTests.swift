import Testing
import SwiftUI
@testable import KorttipeliUI

#if canImport(AppKit)
import AppKit

/// Lentoankkurit: sisäkkäinen ankkuri ei saa korvata lapsinäkymien ankkureita (pino "center"-alueen sisällä).
@MainActor
struct FlightAnchorTests {
    private final class Box { var keys: Set<String> = [] }

    @Test func nestedAnchorsAreMerged() {
        let box = Box()
        let view = VStack {
            Color.red.frame(width: 20, height: 20).flightAnchor("pile:deck")
            Color.blue.frame(width: 20, height: 20).flightAnchor("pile:pile")
        }
        .flightAnchor("center")
        .overlayPreferenceValue(FlightAnchorKey.self) { anchors in
            let _ = { box.keys = Set(anchors.keys) }()
            Color.clear
        }
        .frame(width: 200, height: 200)
        let host = NSHostingView(rootView: view)
        host.frame = NSRect(x: 0, y: 0, width: 200, height: 200)
        let window = NSWindow(contentRect: host.frame, styleMask: [.borderless], backing: .buffered, defer: false)
        window.contentView = host
        host.layoutSubtreeIfNeeded()
        host.displayIfNeeded()
        #expect(box.keys == ["center", "pile:deck", "pile:pile"])
    }
}
#endif
