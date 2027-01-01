import XCTest

@testable import Home

final class MorningFollowerTests: XCTestCase {
    private let hour: Int64 = 60 * 60_000
    private let now: Int64 = 1_800_000_000_000

    private func woke(at: Int64) -> SleepPress {
        SleepPress(asleep: false, at: at, changedAt: 1)
    }

    func testTakesWhatThePageWorkedOut() {
        var follower = MorningFollower()
        XCTAssertTrue(
            follower.read(MorningState(user: "u1", until: now + hour, from: nil), now: now))
        // Finished: free, and the next one is tomorrow.
        XCTAssertFalse(
            follower.read(MorningState(user: "u1", until: nil, from: now + 20 * hour), now: now))
        // One already over shields nothing.
        XCTAssertFalse(follower.read(MorningState(user: "u1", until: now, from: nil), now: now))
    }

    func testAnOhayoOnAnotherDeviceStartsTheMorningOnce() {
        var follower = MorningFollower()
        _ = follower.read(MorningState(user: "u1", until: nil, from: now), now: now - 8 * hour)
        // Before the morning, おやすみ, and another user's: nothing.
        XCTAssertNil(follower.told(woke(at: now - 1), user: "u1", now: now))
        XCTAssertNil(
            follower.told(SleepPress(asleep: true, at: now, changedAt: 1), user: "u1", now: now))
        XCTAssertNil(follower.told(woke(at: now), user: "u2", now: now))
        XCTAssertEqual(follower.told(woke(at: now), user: "u1", now: now), true)
        XCTAssertEqual(follower.until, now + 3 * hour)
        // Run out, a nap's おはよう later in the day does not start another.
        XCTAssertEqual(follower.check(now: now + 3 * hour), false)
        XCTAssertNil(follower.told(woke(at: now + 8 * hour), user: "u1", now: now + 8 * hour))
        XCTAssertFalse(follower.held)
    }

    func testIsNotStartedWhileTheMorningsAreNotUsed() {
        var follower = MorningFollower()
        _ = follower.read(MorningState(user: "u1", until: nil, from: nil), now: now)
        XCTAssertNil(follower.told(woke(at: now), user: "u1", now: now))
    }

    func testEndsByItselfAndOnSigningOut() {
        var follower = MorningFollower()
        _ = follower.read(MorningState(user: "u1", until: now + hour, from: nil), now: now)
        XCTAssertNil(follower.check(now: now + hour - 1))
        XCTAssertEqual(follower.check(now: now + hour), false)
        _ = follower.read(MorningState(user: "u1", until: now + hour, from: nil), now: now)
        follower.signOut()
        XCTAssertEqual(follower, MorningFollower())
    }

    func testTheEveningHoldsUntilOyasumi() {
        var follower = MorningFollower()
        let sleep = SleepPress(asleep: true, at: now, changedAt: 1)
        // Signed out, another user's, or over: nothing.
        XCTAssertNil(follower.toldEvening(until: now + hour, user: "u1", now: now))
        _ = follower.read(MorningState(user: "u1", until: nil, from: now + 9 * hour), now: now)
        XCTAssertNil(follower.toldEvening(until: now + hour, user: "u2", now: now))
        XCTAssertNil(follower.toldEvening(until: now, user: "u1", now: now))
        XCTAssertEqual(follower.toldEvening(until: now + 7 * hour, user: "u1", now: now), true)
        // Done in the page: free until the next hour.
        XCTAssertFalse(
            follower.read(
                MorningState(user: "u1", until: nil, evening: false, from: now + 9 * hour), now: now))
        XCTAssertEqual(follower.toldEvening(until: now + 7 * hour, user: "u1", now: now), true)
        XCTAssertEqual(follower.told(sleep, user: "u1", now: now), false)
        // おはよう starts the morning as ever, which an おやすみ does not end.
        let morning = now + 9 * hour
        XCTAssertEqual(follower.told(woke(at: morning), user: "u1", now: morning), true)
        XCTAssertNil(follower.told(sleep, user: "u1", now: morning))
        XCTAssertTrue(follower.held)
    }

    func testAnEveningDoneEarlyIsNotHeldUntilTheNextHour() {
        var follower = MorningFollower()
        _ = follower.read(
            MorningState(user: "u1", until: nil, evening: false, free: now + hour, from: nil),
            now: now)
        XCTAssertNil(follower.toldEvening(until: now + 7 * hour, user: "u1", now: now + hour - 1))
        XCTAssertFalse(follower.held)
        XCTAssertEqual(
            follower.toldEvening(until: now + 7 * hour, user: "u1", now: now + hour), true)
    }

    func testReadsWhatWasKeptBeforeTheEvening() throws {
        let kept = Data(#"{"user":"u1","from":5}"#.utf8)
        let follower = try JSONDecoder().decode(MorningFollower.self, from: kept)
        XCTAssertEqual(follower.from, 5)
        XCTAssertFalse(follower.held)
    }

    func testIsKeptAcrossLaunches() throws {
        var follower = MorningFollower()
        _ = follower.read(MorningState(user: "u1", until: now + hour, from: now), now: now)
        let data = try JSONEncoder().encode(follower)
        XCTAssertEqual(try JSONDecoder().decode(MorningFollower.self, from: data), follower)
    }
}
