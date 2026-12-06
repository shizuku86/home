import { expect, test } from '@playwright/test'

// Magazines have a page of their own beside the books. Registering one
// needs the encrypted library (its rules are tested in sealed-books.test);
// here, the pages and the switch between them.

test('books and magazines are two pages, switched by 種類', async ({
  page,
}) => {
  await page.route('**/api/auth/get-session*', (route) =>
    route.fulfill({
      json: {
        user: {
          id: 'library-user',
          name: 'Test',
          email: 'test@example.invalid',
        },
        session: {
          id: 'library-session',
          userId: 'library-user',
          expiresAt: '2099-01-01T00:00:00Z',
        },
      },
    }),
  )
  await page.route('**/api/v1/**', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/v1/books', (route) =>
    route.fulfill({
      json: [
        {
          id: 'book',
          title: '登録済みの本',
          language: 'ja',
          tags: [],
          authors: [],
          copies: [],
        },
      ],
    }),
  )
  await page.goto('/library')
  const kinds = page.getByRole('navigation', { name: '蔵書の種類' })
  await expect(kinds.getByRole('link', { name: '本' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(
    page.getByRole('heading', { name: '登録済みの本' }),
  ).toBeVisible()

  await kinds.getByRole('link', { name: '雑誌' }).click()
  await expect(page).toHaveURL(/\/library\/magazines$/)
  await expect(
    page.getByRole('heading', { name: '雑誌', level: 1 }),
  ).toBeVisible()
  await expect(
    page
      .getByRole('navigation', { name: '蔵書の種類' })
      .getByRole('link', { name: '雑誌' }),
  ).toHaveAttribute('aria-current', 'page')
  // Books are not magazines; before the library moves, it says how.
  await expect(page.getByText('登録済みの本')).toHaveCount(0)
  await expect(
    page.getByText('雑誌は、蔵書の移行を済ませると登録できます。', {
      exact: false,
    }),
  ).toBeVisible()

  await page
    .getByRole('navigation', { name: '蔵書の種類' })
    .getByRole('link', { name: '本' })
    .click()
  await expect(page).toHaveURL(/\/library$/)
})
