import { createSealedSleep } from '../../apps/web/src/lib/sealed-sleep'
import { createSealedSleepSettings } from '../../apps/web/src/lib/sealed-sleep-settings'
import type { SleepSettingsValue } from '../../apps/web/src/lib/sealed-sleep-settings'
import { createSealedCleaning } from '../../apps/web/src/lib/cleaning/sealed-cleaning'
import { createSealedRoutine } from '../../apps/web/src/lib/routine/sealed-routine'
import { createSealedWeights } from '../../apps/web/src/lib/weight/sealed-weights'
import type { Owner } from './owner'

/**
 * The owner's encrypted sleep records and settings, opened in the test with
 * their keys: to set them before the page opens, and to read what it saved.
 */
export class Sleep {
  private constructor(
    private readonly records: ReturnType<typeof createSealedSleep>,
    private readonly settings: ReturnType<typeof createSealedSleepSettings>,
    /** The weights, kept in the same space. */
    readonly weights: ReturnType<typeof createSealedWeights>,
    /** The morning routine, kept in the same space. */
    readonly routine: ReturnType<typeof createSealedRoutine>,
    /** The cleaning, kept in the same space. */
    readonly cleaning: ReturnType<typeof createSealedCleaning>,
  ) {}

  static async of(owner: Owner) {
    const audienceId = await owner.space('sleep')
    return new Sleep(
      createSealedSleep({ store: owner.store, audienceId }),
      createSealedSleepSettings({ store: owner.store, audienceId }),
      createSealedWeights({ store: owner.store, audienceId }),
      createSealedRoutine({ store: owner.store, audienceId }),
      createSealedCleaning({ store: owner.store, audienceId }),
    )
  }

  /** Saves the settings, as the settings page does. */
  async set(settings: Partial<SleepSettingsValue>) {
    const current = (await this.settings.request('GET'))
      .json as SleepSettingsValue
    const saved = await this.settings.request('PUT', {
      ...current,
      ...settings,
    })
    if (saved.status !== 200) throw new Error(`settings: ${saved.status}`)
  }

  /** Records a night, as the sleep page does. */
  async add(record: {
    sleptAt?: string | null
    wokeAt?: string | null
    nap?: boolean
  }) {
    const added = await this.records.request('POST', '', record)
    if (added.status !== 201) throw new Error(`sleep: ${added.status}`)
    return added.json as { id: string }
  }

  /** Changes a record, as another tab would. */
  async edit(id: string, changes: Record<string, unknown>) {
    const edited = await this.records.request('PATCH', `/${id}`, changes)
    if (edited.status !== 200) throw new Error(`sleep: ${edited.status}`)
  }

  /** The records, newest first. */
  async list() {
    return (await this.records.request('GET', '')).json as {
      id: string
      sleptAt: string | null
      wokeAt: string | null
    }[]
  }
}
