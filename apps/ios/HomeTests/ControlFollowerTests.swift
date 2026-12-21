import XCTest

@testable import Home

final class ControlFollowerTests: XCTestCase {
    private func state(_ controlled: Bool, _ at: Int64) -> ControlState {
        ControlState(controlled: controlled, changedAt: at)
    }

    func testFollowsTheSignedInUsersHold() {
        var follower = ControlFollower()
        XCTAssertEqual(follower.read(state(true, 10), user: "a"), .set(held: true))
        XCTAssertEqual(follower.told(state(false, 11), user: "a"), .set(held: false))
    }

    func testIgnoresNotificationsSignedOut() {
        var follower = ControlFollower()
        XCTAssertEqual(follower.told(state(true, 10), user: "a"), .ignore)
        _ = follower.read(state(false, 5), user: "a")
        follower.signOut()
        XCTAssertEqual(follower.told(state(true, 20), user: "a"), .ignore)
    }

    func testAnotherUsersLateNotificationHoldsNothing() {
        var follower = ControlFollower()
        _ = follower.read(state(false, 50), user: "a")
        // B signs in on this device; A's notification arrives late.
        XCTAssertEqual(follower.read(state(false, 5), user: "b"), .set(held: false))
        XCTAssertEqual(follower.told(state(true, 60), user: "a"), .ignore)
        // A's newer change did not hide B's own.
        XCTAssertEqual(follower.told(state(true, 6), user: "b"), .set(held: true))
    }

    func testDropsAnOlderChange() {
        var follower = ControlFollower()
        _ = follower.read(state(true, 10), user: "a")
        XCTAssertEqual(follower.told(state(false, 9), user: "a"), .ignore)
        XCTAssertEqual(follower.read(state(true, 10), user: "a"), .set(held: true))
    }
}
