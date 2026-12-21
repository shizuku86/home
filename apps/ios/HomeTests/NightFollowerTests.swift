import XCTest

@testable import Home

final class NightFollowerTests: XCTestCase {
    private let hour: Int64 = 60 * 60_000
    private let now: Int64 = 1_800_000_000_000

    private func press(_ asleep: Bool, at: Int64, changedAt: Int64) -> SleepPress {
        SleepPress(asleep: asleep, at: at, changedAt: changedAt)
    }

    func testTakesTheRecordsAsTheyAre() {
        var follower = NightFollower()
        XCTAssertTrue(follower.read(SleepMark(sleptAt: now - hour, wokeAt: nil), user: "u1", now: now))
        XCTAssertEqual(follower.until, now - hour + 12 * hour)
        XCTAssertFalse(follower.read(SleepMark(sleptAt: now - hour, wokeAt: now), user: "u1", now: now))
        XCTAssertFalse(follower.read(nil, user: "u1", now: now))
    }

    func testOrdersNotificationsByTheServersTimeOnly() {
        var follower = NightFollower()
        _ = follower.read(nil, user: "u1", now: now)
        // This device's clock is far ahead of the server's: still taken.
        XCTAssertEqual(follower.told(press(true, at: now, changedAt: 5), user: "u1", now: now), true)
        // An older notification arriving late does not undo a newer one.
        XCTAssertEqual(follower.told(press(false, at: now, changedAt: 9), user: "u1", now: now), false)
        XCTAssertNil(follower.told(press(true, at: now, changedAt: 7), user: "u1", now: now))
        XCTAssertFalse(follower.held)
        // The page's read wins over what was told, and keeps the order of
        // the notifications.
        XCTAssertTrue(follower.read(SleepMark(sleptAt: now, wokeAt: nil), user: "u1", now: now))
        XCTAssertNil(follower.told(press(false, at: now, changedAt: 8), user: "u1", now: now))
        // The same notification delivered twice is taken once.
        XCTAssertNil(follower.told(press(false, at: now, changedAt: 9), user: "u1", now: now))
        XCTAssertTrue(follower.held)
    }

    func testFollowsOnlyTheSignedInUser() {
        var follower = NightFollower()
        XCTAssertNil(follower.told(press(true, at: now, changedAt: 1), user: "u1", now: now))
        _ = follower.read(nil, user: "u1", now: now)
        XCTAssertNil(follower.told(press(true, at: now, changedAt: 1), user: "u2", now: now))
        _ = follower.read(SleepMark(sleptAt: now, wokeAt: nil), user: "u1", now: now)
        follower.signOut()
        XCTAssertFalse(follower.held)
        XCTAssertNil(follower.user)
    }

    func testEndsByItselfTwelveHoursAfterOyasumi() {
        var follower = NightFollower()
        _ = follower.read(nil, user: "u1", now: now)
        XCTAssertEqual(follower.told(press(true, at: now, changedAt: 1), user: "u1", now: now), true)
        XCTAssertNil(follower.check(now: now + 12 * hour - 1))
        XCTAssertEqual(follower.check(now: now + 12 * hour), false)
        XCTAssertFalse(follower.held)
        XCTAssertNil(follower.check(now: now + 13 * hour))
        // A press already too old is not followed.
        XCTAssertEqual(
            follower.told(press(true, at: now - 13 * hour, changedAt: 2), user: "u1", now: now), false)
    }

    func testIsKeptAcrossLaunches() throws {
        var follower = NightFollower()
        _ = follower.read(SleepMark(sleptAt: now, wokeAt: nil), user: "u1", now: now)
        let data = try JSONEncoder().encode(follower)
        XCTAssertEqual(try JSONDecoder().decode(NightFollower.self, from: data), follower)
    }
}
