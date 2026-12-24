import { expect, test } from './support/fixtures'
import { Owner } from './support/owner'

// The vault's changes in a tab wait for one another. A change asked for
// while one user was signed in is never applied to the next user's vault,
// even when its turn comes after the switch.

test("changes queued for one user never reach the next user's vault", async ({
  page,
  owner,
}) => {
  // Hold the first vault write; the others queue behind it.
  let release!: () => void
  const released = new Promise<void>((resolve) => (release = resolve))
  let held = 0
  await page.route('**/api/v1/keys/me/vault', async (route) => {
    held++
    await released
    await route.fallback()
  })
  await owner.enter(page, '/old/library')
  await expect.poll(() => held).toBe(1)

  // Another user signs in on this browser meanwhile.
  const other = await Owner.invited(owner.backend, owner, {
    email: 'other@example.invalid',
    name: 'Other',
  })
  const before = JSON.stringify(await other.readVaultNow())
  other.signInBrowser()
  // The sign-in is checked again on refocus, at most every few seconds.
  await page.waitForTimeout(6_000)
  await page.evaluate(() =>
    document.dispatchEvent(new Event('visibilitychange')),
  )
  await expect(page.getByLabel('パスワード', { exact: true })).toBeVisible()
  release()
  await page.waitForTimeout(1_000)

  // Nothing of the first user's changes went into the other's vault.
  expect(JSON.stringify(await other.readVaultNow())).toBe(before)
})
