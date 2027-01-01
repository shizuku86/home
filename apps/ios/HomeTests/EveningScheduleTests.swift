import XCTest

@testable import Home

final class EveningScheduleTests: XCTestCase {
    private func at(_ clock: String) -> Date {
        ISO8601DateFormatter().date(from: "\(clock):00+09:00")!
    }
    private func ms(_ clock: String) -> Int64 { Int64(at(clock).timeIntervalSince1970 * 1000) }

    private func step(
        _ activity: EveningActivity, _ clock: String, free: String? = nil,
        registered: EveningSchedule.Registered = .no
    ) -> EveningSchedule.Step {
        EveningSchedule.step(
            activity, free: free.map(ms), registered: registered, now: at(clock))
    }

    func testTheHoursAreJapans() {
        let lights = EveningActivity.lights.next(after: at("2027-01-01T21:59"))
        XCTAssertEqual(lights.start, at("2027-01-01T22:00"))
        XCTAssertFalse(lights.inside)
        XCTAssertTrue(EveningActivity.lights.next(after: at("2027-01-01T22:00")).inside)
        XCTAssertFalse(EveningActivity.lights.next(after: at("2027-01-01T23:00")).inside)
        let bed = EveningActivity.bed.next(after: at("2027-01-02T04:59"))
        XCTAssertTrue(bed.inside)
        XCTAssertEqual(bed.start, at("2027-01-02T23:00"))
        XCTAssertEqual(bed.end, at("2027-01-03T05:00"))
        XCTAssertFalse(EveningActivity.bed.next(after: at("2027-01-02T05:00")).inside)
    }

    func testAreRegisteredOnTheDevicesClock() {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "UTC")!
        let hours = EveningSchedule.components(
            .bed, now: at("2027-01-01T12:00"), calendar: calendar)
        XCTAssertEqual(hours.start.hour, 14)
        XCTAssertEqual(hours.end.hour, 20)
    }

    func testAreRegisteredOnceAndNotWithinOne() {
        XCTAssertEqual(step(.lights, "2027-01-01T12:00"), .start)
        XCTAssertEqual(step(.lights, "2027-01-01T12:00", registered: .asNow), .leave)
        XCTAssertEqual(step(.lights, "2027-01-01T12:00", registered: .otherwise), .start)
        // Registered now, it would begin at once.
        XCTAssertEqual(step(.lights, "2027-01-01T22:30"), .leave)
        XCTAssertEqual(step(.bed, "2027-01-02T01:00"), .leave)
        // One for another clock would begin at the wrong time.
        XCTAssertEqual(step(.lights, "2027-01-01T22:30", registered: .otherwise), .stop)
    }

    func testAnEveningDoneEarlyTakesTheHourBack() {
        let free = "2027-01-01T22:59"
        XCTAssertEqual(step(.lights, "2027-01-01T20:00", free: free, registered: .asNow), .stop)
        XCTAssertEqual(step(.bed, "2027-01-01T20:00", free: free, registered: .asNow), .leave)
        // Done within the hour: tomorrow's stays.
        XCTAssertEqual(step(.lights, "2027-01-01T22:20", free: free, registered: .asNow), .leave)
        // Abroad since: taken back all the same.
        XCTAssertEqual(step(.lights, "2027-01-01T20:00", free: free, registered: .otherwise), .stop)
        // Registered again the next day.
        XCTAssertEqual(step(.lights, "2027-01-02T06:30"), .start)
    }

    func testTheShieldSaysWhy() {
        func title(_ clock: String, control: Bool = false, night: Bool = false) -> String {
            ShieldText.of(control: control, night: night, routine: true, now: at(clock)).title
        }
        XCTAssertEqual(title("2027-01-01T22:10"), "夜のルーティンの時間です")
        XCTAssertEqual(title("2027-01-01T23:10"), "寝る時間です")
        XCTAssertEqual(title("2027-01-02T07:00"), "朝のルーティンの時間です")
        XCTAssertEqual(title("2027-01-01T23:10", night: true), "おやすみなさい")
        XCTAssertEqual(title("2027-01-01T23:10", control: true, night: true), "制御しています")
    }
}
