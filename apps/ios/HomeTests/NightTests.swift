import XCTest

@testable import Home

/// The Rust rules (crates/restriction-ffi) work from Swift. The rules
/// themselves are tested in Rust.
final class NightTests: XCTestCase {
    /// With the suggested settings: 23:00 to 07:00, grace 15.
    private func night() throws -> Night {
        let night = try Night(saved: nil)
        _ = try night.proposeSettings(settings: defaultSettings(), now: "2026-12-10T12:00:00")
        return night
    }

    func testRestrictsNothingUntilSettingsAreProposed() throws {
        let night = try Night(saved: nil)
        XCTAssertEqual(try night.advance(now: "2026-12-11T02:00:00"), [])
        XCTAssertEqual(try night.phase(now: "2026-12-11T02:00:00"), .free)
    }

    func testRestrictsOnSchedule() throws {
        let night = try night()
        XCTAssertEqual(try night.phase(now: "2026-12-10T22:00:00"), .free)
        XCTAssertEqual(try night.advance(now: "2026-12-10T23:15:00").count, 1)
        XCTAssertEqual(
            try night.phase(now: "2026-12-10T23:30:00"),
            .restricted(wakeAt: "2026-12-11T07:00:00", unlockAt: nil)
        )
    }

    func testRefusesAnEarlyWake() throws {
        let night = try night()
        _ = try night.sleep(now: "2026-12-10T22:00:00")
        XCTAssertThrowsError(try night.wake(now: "2026-12-11T06:00:00")) { error in
            XCTAssertEqual(error as? NightError, .TooEarly(from: "2026-12-11T07:00:00"))
        }
    }

    func testKeepsItsStateAcrossLaunches() throws {
        let night = try night()
        _ = try night.sleep(now: "2026-12-10T22:00:00")
        let restored = try Night(saved: night.save())
        XCTAssertEqual(restored.save(), night.save())
    }
}
