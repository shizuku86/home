/**
 * When a post was written, as the page shows it: `12月21日（日）18:40`,
 * with the year when it is not this year's.
 */
export function postTimeText(iso: string, now = new Date()) {
  const at = new Date(iso)
  const year =
    at.getFullYear() === now.getFullYear() ? '' : `${at.getFullYear()}年`
  const weekday = '日月火水木金土'[at.getDay()]
  const time = `${at.getHours()}:${String(at.getMinutes()).padStart(2, '0')}`
  return `${year}${at.getMonth() + 1}月${at.getDate()}日（${weekday}）${time}`
}
