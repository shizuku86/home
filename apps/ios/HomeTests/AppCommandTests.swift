import XCTest

@testable import Home

final class AppCommandTests: XCTestCase {
    func testReadsTheHold() {
        let body: [String: Any] = [
            "command": "control_changed",
            "args": ["state": ["controlled": true, "changedAt": 42], "user": "u1"],
        ]
        XCTAssertEqual(
            AppCommand.read(body),
            .controlChanged(ControlState(controlled: true, changedAt: 42), user: "u1"))
        // A hold without whose it is is not taken.
        XCTAssertNil(
            AppCommand.read([
                "command": "control_changed",
                "args": ["state": ["controlled": true, "changedAt": 42]],
            ]))
    }

    func testReadsSignedOutAsNothingHeld() {
        let body: [String: Any] = ["command": "control_changed", "args": ["state": NSNull()]]
        XCTAssertEqual(AppCommand.read(body), .controlChanged(nil, user: nil))
    }

    func testReadsTheAskForThePushToken() {
        XCTAssertEqual(AppCommand.read(["command": "push_token", "args": [:]]), .pushToken)
    }

    func testReadsTheHoldANotificationCarries() {
        let info: [AnyHashable: Any] = [
            "aps": ["content-available": 1],
            "control": ["controlled": false, "changedAt": 7],
        ]
        XCTAssertEqual(
            ControlState.read(info["control"]), ControlState(controlled: false, changedAt: 7))
        XCTAssertNil(ControlState.read(nil))
        XCTAssertNil(ControlState.read(NSNull()))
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
