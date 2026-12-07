import { clockText } from '#/lib/sleep/nights'

const weekdays = ['日', '月', '火', '水', '木', '金', '土']

/** A sleep day as the analysis names it: `12/7（日）`. */
export function dayLabel(day: string) {
  const [y, m, d] = day.split('-').map(Number)
  return `${m}/${d}（${weekdays[new Date(y, m - 1, d).getDay()]}）`
}

/** A moment's time of day: `23:40`. */
export function clockOf(date: Date) {
  return clockText(date.getHours() * 60 + date.getMinutes())
}
