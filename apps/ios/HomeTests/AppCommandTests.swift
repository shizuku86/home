import XCTest

@testable import Home

final class AppCommandTests: XCTestCase {
    func testReadsTheHold() {
        let body: [String: Any] = [
            "command": "control_changed",
            "args": ["state": ["controlled": true, "changedAt": 42]],
        ]
        XCTAssertEqual(
            AppCommand.read(body),
            .controlChanged(ControlState(controlled: true, changedAt: 42)))
    }

    func testReadsSignedOutAsNothingHeld() {
        let body: [String: Any] = ["command": "control_changed", "args": ["state": NSNull()]]
        XCTAssertEqual(AppCommand.read(body), .controlChanged(nil))
    }

    func testRefusesAnythingElse() {
        XCTAssertNil(AppCommand.read("control_changed"))
        XCTAssertNil(AppCommand.read(["command": "sleep_changed", "args": [:]]))
        XCTAssertNil(
            AppCommand.read([
                "command": "control_changed",
                "args": ["state": ["controlled": "yes"]],
            ]))
    }

    func testTrustsOnlyTheSiteOverHttps() {
        XCTAssertTrue(AppBridge.trusts(scheme: "https", host: "home.shizuku86.com", port: 0))
        XCTAssertFalse(AppBridge.trusts(scheme: "http", host: "home.shizuku86.com", port: 0))
        XCTAssertFalse(AppBridge.trusts(scheme: "https", host: "portfolio.shizuku86.com", port: 0))
        XCTAssertFalse(AppBridge.trusts(scheme: "https", host: "home.shizuku86.com", port: 8443))
    }
}
