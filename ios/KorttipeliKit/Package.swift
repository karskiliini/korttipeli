// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "KorttipeliKit",
    defaultLocalization: "fi",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [
        .library(name: "KorttipeliCore", targets: ["KorttipeliCore"]),
        .library(name: "KorttipeliNet", targets: ["KorttipeliNet"]),
        .library(name: "KorttipeliUI", targets: ["KorttipeliUI"]),
    ],
    targets: [
        .target(name: "KorttipeliCore"),
        .target(name: "KorttipeliNet", dependencies: ["KorttipeliCore"],
                resources: [.process("Resources")]),
        .target(name: "KorttipeliUI", dependencies: ["KorttipeliCore", "KorttipeliNet"],
                resources: [.process("Resources")]),
        .testTarget(
            name: "KorttipeliCoreTests",
            dependencies: ["KorttipeliCore"],
            resources: [.copy("Fixtures")]
        ),
        .testTarget(name: "KorttipeliNetTests", dependencies: ["KorttipeliNet", "KorttipeliCore"]),
        .testTarget(name: "KorttipeliUITests", dependencies: ["KorttipeliUI", "KorttipeliNet", "KorttipeliCore"]),
    ],
    swiftLanguageModes: [.v6]
)
