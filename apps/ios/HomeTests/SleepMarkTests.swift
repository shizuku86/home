import XCTest

@testable import Home

final class SleepMarkTests: XCTestCase {
    private let hour: Int64 = 60 * 60_000
    private let now: Int64 = 1_800_000_000_000

    func testIsAsleepFromOyasumiUntilOhayo() {
        XCTAssertTrue(SleepMark(sleptAt: now - hour, wokeAt: nil).asleep(now: now))
        XCTAssertFalse(SleepMark(sleptAt: now - hour, wokeAt: now).asleep(now: now))
        XCTAssertFalse(SleepMark(sleptAt: nil, wokeAt: now).asleep(now: now))
    }

    func testDoesNotFollowANightLeftOpenOrAhead() {
        XCTAssertTrue(SleepMark(sleptAt: now - 12 * hour + 1, wokeAt: nil).asleep(now: now))
        XCTAssertFalse(SleepMark(sleptAt: now - 12 * hour, wokeAt: nil).asleep(now: now))
        // Clocks drift: a few minutes ahead is still taken.
        XCTAssertTrue(SleepMark(sleptAt: now + 5 * 60_000, wokeAt: nil).asleep(now: now))
        XCTAssertFalse(SleepMark(sleptAt: now + hour, wokeAt: nil).asleep(now: now))
    }
}
