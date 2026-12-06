/** A valid ISBN-13 from its first 12 digits (the check digit added). */
export function isbn(first12: string) {
  const sum = [...first12].reduce(
    (total, digit, index) => total + Number(digit) * (index % 2 ? 3 : 1),
    0,
  )
  return `${first12}${(10 - (sum % 10)) % 10}`
}
