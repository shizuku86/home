/// What to do with a page the web app goes to.
enum Destination: Equatable {
    /// The site itself: shown in the app.
    case inside
    /// Another web page: opened in Safari.
    case browser
    /// Anything else (a file, an app's own scheme): not opened at all.
    case nowhere
}
