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

    func testReadsTheNewestSleepRecord() {
        let body: [String: Any] = [
            "command": "sleep_changed",
            "args": [
                "state": [
                    "user": "u1",
                    "record": ["id": "r1", "sleptAt": 1_800_000_000_000, "wokeAt": NSNull()],
                ]
            ],
        ]
        XCTAssertEqual(
            AppCommand.read(body),
            .sleepChanged(SleepMark(sleptAt: 1_800_000_000_000, wokeAt: nil), user: "u1"))
        // No record yet, and signed out.
        XCTAssertEqual(
            AppCommand.read([
                "command": "sleep_changed", "args": ["state": ["user": "u1", "record": NSNull()]],
            ]),
            .sleepChanged(nil, user: "u1"))
        XCTAssertEqual(
            AppCommand.read(["command": "sleep_changed", "args": ["state": NSNull()]]),
            .sleepChanged(nil, user: nil))
        // A record without whose it is is not taken.
        XCTAssertNil(
            AppCommand.read([
                "command": "sleep_changed",
                "args": ["state": ["record": ["sleptAt": 1, "wokeAt": NSNull()]]],
            ]))
    }

    func testReadsThePressANotificationPassesOn() {
        let info: [AnyHashable: Any] = [
            "sleep": ["asleep": true, "at": 41, "changedAt": 42], "user": "u1",
        ]
        XCTAssertEqual(
            SleepPress.read(info["sleep"]), SleepPress(asleep: true, at: 41, changedAt: 42))
        XCTAssertNil(SleepPress.read(["asleep": true]))
    }

    func testReadsTheMorning() {
        XCTAssertEqual(
            AppCommand.read([
                "command": "morning_changed",
                "args": ["state": ["user": "u1", "until": 1_800_000_000_000, "from": NSNull()]],
            ]),
            .morningChanged(MorningState(user: "u1", until: 1_800_000_000_000, from: nil)))
        XCTAssertEqual(
            AppCommand.read(["command": "morning_changed", "args": ["state": NSNull()]]),
            .morningChanged(nil))
        // A morning without whose it is is not taken.
        XCTAssertNil(
            AppCommand.read([
                "command": "morning_changed", "args": ["state": ["until": 1, "from": 2]],
            ]))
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
