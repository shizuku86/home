import Foundation

/// Reads a `Decodable` from JSON-like values (the page's message, a
/// notification); nil for null, a missing value or another shape.
func decodeJSONValue<T: Decodable>(_ value: Any?, as type: T.Type = T.self) -> T? {
    guard
        let value, !(value is NSNull),
        JSONSerialization.isValidJSONObject(value),
        let data = try? JSONSerialization.data(withJSONObject: value)
    else { return nil }
    return try? JSONDecoder().decode(type, from: data)
}
