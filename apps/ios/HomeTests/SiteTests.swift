import XCTest

@testable import Home

final class SiteTests: XCTestCase {
    private func destination(_ text: String) -> Destination {
        Site.destination(of: URL(string: text)!)
    }

    func testKeepsTheSiteInTheApp() {
        XCTAssertEqual(destination("https://home.shizuku86.com/"), .inside)
        XCTAssertEqual(destination("https://home.shizuku86.com/library?x=1"), .inside)
    }

    func testSendsOtherPagesToSafari() {
        XCTAssertEqual(destination("https://portfolio.shizuku86.com/@me"), .browser)
        XCTAssertEqual(destination("https://www.amazon.co.jp/dp/4088820452"), .browser)
        // Not the site: plain http, another port, a look-alike host.
        XCTAssertEqual(destination("http://home.shizuku86.com/"), .browser)
        XCTAssertEqual(destination("https://home.shizuku86.com:8443/"), .browser)
        XCTAssertEqual(destination("https://home.shizuku86.com.evil.test/"), .browser)
    }

    func testOpensNothingElse() {
        XCTAssertEqual(destination("file:///etc/hosts"), .nowhere)
        XCTAssertEqual(destination("tel:0120000000"), .nowhere)
        XCTAssertEqual(destination("javascript:alert(1)"), .nowhere)
    }
}
