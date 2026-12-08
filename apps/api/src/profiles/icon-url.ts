import type { AuthBindings } from '../auth'
import { apiOrigin } from '../api-origin'

export interface ProfileRow {
  bio: string | null
  icon_type: string | null
  icon_version: number | null
}

/** Where a person's icon is shown from; null without one. */
export function iconUrl(
  env: AuthBindings,
  userId: string,
  row: Pick<ProfileRow, 'icon_type' | 'icon_version'> | null,
) {
  return row?.icon_type
    ? `${apiOrigin(env)}/api/v1/profiles/${encodeURIComponent(userId)}/icon?v=${row.icon_version}`
    : null
}
