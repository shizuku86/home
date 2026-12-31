import XCTest

@testable import Home

final class EveningHourTests: XCTestCase {
    private func at(_ clock: String) -> Date {
        ISO8601DateFormatter().date(from: "\(clock):00+09:00")!
    }

    func testIsFrom22To5InJapan() {
        let end = Int64(at("2026-12-31T05:00").timeIntervalSince1970 * 1000)
        XCTAssertNil(EveningHour.current(at("2026-12-30T21:59")))
        for clock in ["2026-12-30T22:00", "2026-12-30T23:00", "2026-12-31T04:59"] {
            XCTAssertEqual(EveningHour.current(at(clock))?.until, end, clock)
        }
        XCTAssertNil(EveningHour.current(at("2026-12-31T05:00")))
    }
}
