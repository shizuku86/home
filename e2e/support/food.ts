import { loadSodium } from '../../packages/e2ee/src/index'
import type { FoodKind } from '../../apps/web/src/lib/food/food-kinds'
import { photoCipher } from '../../apps/web/src/lib/photos/photo-cipher'
import { createSealedFood } from '../../apps/web/src/lib/sealed-food'
import type { Owner } from './owner'

/**
 * The owner's encrypted meal and cooking records, opened in the test with
 * their keys: to put records in before the page opens, and to read what it
 * saved. Photos are left to the page.
 */
export class Food {
  private constructor(
    private readonly records: ReturnType<typeof createSealedFood>,
  ) {}

  static async of(owner: Owner) {
    const audienceId = await owner.space('food')
    const unused = () => {
      throw new Error('photos are added on the page')
    }
    return new Food(
      createSealedFood({
        store: owner.store,
        audienceId,
        cipher: photoCipher(await loadSodium()),
        blobs: { put: unused, get: unused, remove: unused },
      }),
    )
  }

  /** Records a meal or a cooking, as the page does; its id. */
  async add(kind: FoodKind, record: Record<string, unknown>) {
    const added = await this.records.request(kind, 'POST', '', record)
    if (added.status !== 201) throw new Error(`food: ${added.status}`)
    return (added.json as { id: string }).id
  }

  /** The records of a kind, as the page lists them. */
  async list(kind: FoodKind) {
    const listed = await this.records.request(kind, 'GET', '')
    return listed.json as ({ id: string; photos: unknown[] } & Record<
      string,
      unknown
    >)[]
  }
}
