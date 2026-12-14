import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

// Every public page and the widget, in each phase the mock can serve, at
// phone size: no WCAG 2.2 A/AA or best-practice problems axe can find (target
// sizes, landmarks and heading order included), and no sideways scrolling
// (the WordPress iframe clips anything wider than the phone).
const MOCK = 'http://127.0.0.1:18791'
const PHASES = ['coming', 'submissions', 'open', 'lastchance', 'bracket', 'complete']
const ROUTES = ['', 'gallery', 'pet', 'bracket', 'enter', 'rules', 'shelters', 'results', 'sponsors']
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']

let petId = null

async function settle(page) {
  await page.waitForLoadState('networkidle')
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
}

// Entrances and colour transitions run to their end first: axe reads a
// half-faded label as low contrast, and one still at opacity 0 not at all.
async function still(page) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
        .map((a) => a.finished.catch(() => {})),
    ),
  )
}

async function audit(page) {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze()
  const report = violations.map((v) => `${v.id} (${v.impact}): ${v.help}\n    ${v.nodes.map((n) => n.target.join(' ')).slice(0, 5).join('\n    ')}`)
  expect(report, report.join('\n')).toEqual([])
  const width = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }))
  expect(width.scroll, 'page scrolls sideways at phone width').toBeLessThanOrEqual(width.client)
}

for (const phase of PHASES) {
  test.describe(phase, () => {
    test.beforeAll(async ({ request }) => {
      await request.get(`${MOCK}/__phase?set=${phase}`)
      const rows = await (await request.get(`${MOCK}/rest/v1/entries?select=id&status=eq.approved&order=created_at&limit=1`)).json()
      petId = rows[0]?.id
    })

    for (const route of ROUTES) {
      test(`#/${route}`, async ({ page }) => {
        await page.goto(`/#/${route === 'pet' ? `pet/${petId}` : route}`)
        await settle(page)
        await audit(page)
      })
    }

    test('article widget', async ({ page }) => {
      await page.goto('/widget.html')
      await settle(page)
      await audit(page)
    })

    if (phase === 'open') {
      test('checkout dialog', async ({ page }) => {
        await page.goto(`/#/pet/${petId}`)
        await settle(page)
        await page.getByRole('button', { name: /^Vote for/ }).first().click()
        await expect(page.getByRole('dialog')).toBeVisible()
        await audit(page)
      })

      // The owner's panel: goal, ready-made posts, the owner-link count.
      for (const scheme of ['light', 'dark']) {
        test(`owner panel (${scheme})`, async ({ page }) => {
          await page.emulateMedia({ colorScheme: scheme })
          await page.goto(`/#/pet/${petId}?owner=11111111-2222-3333-4444-555555555555`)
          await settle(page)
          await expect(page.getByRole('heading', { name: 'Ready-made posts' })).toBeVisible()
          await page.getByRole('button', { name: 'Instagram' }).click()
          await expect(page.getByRole('textbox', { name: /Post for Instagram/ })).toHaveValue(/Link in bio/)
          await audit(page)
        })
      }
    }
  })
}

test('staff sign-in', async ({ page }) => {
  await page.goto('/#/admin')
  await expect(page.getByLabel(/email/i)).toBeVisible()
  await audit(page)
})

// The staff desk, signed in to the mock's pretend staff side
// (scripts/mock-staff.mjs): every tab on a phone, where editors moderate.
test.describe('staff desk', () => {
  test.beforeAll(async ({ request }) => {
    await request.get(`${MOCK}/__phase?set=submissions`)
  })
  const TABS = ['Moderation', 'Rounds', 'Health', 'Free votes', 'Money', 'Packs & bonuses', 'Email', 'Newsletter', 'Social', 'Setup', 'Wrap-up']
  for (const tab of TABS) {
    test(tab, async ({ page }) => {
      await page.goto('/#/admin')
      await page.getByLabel(/email/i).fill('editor@example.com')
      await page.getByLabel(/password/i).fill('mock')
      await page.getByRole('button', { name: /sign in/i }).click()
      await page.getByRole('link', { name: tab, exact: true }).click()
      await settle(page)
      await audit(page)
    })
  }
})

// Dark mode: the same bar, on the dark paper. The five routes here carry
// every surface (the arena, a pet page, the bracket, a form, long text).
test.describe('dark mode', () => {
  test.beforeAll(async ({ request }) => {
    await request.get(`${MOCK}/__phase?set=bracket`)
    const rows = await (await request.get(`${MOCK}/rest/v1/entries?select=id&status=eq.approved&order=created_at&limit=1`)).json()
    petId = rows[0]?.id
  })
  for (const route of ['', 'pet', 'bracket', 'enter', 'rules']) {
    test(`#/${route} in the dark`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: 'dark' })
      await page.goto(`/#/${route === 'pet' ? `pet/${petId}` : route}`)
      await settle(page)
      await audit(page)
    })
  }
})

// What opens from the bracket: the tale of the tape from a matchup card, the
// round's adoptable pet under the board, and the crowning at the end of the
// Championship's results. Each in both themes: a dialog opened from a dark
// card once inherited that card's white text.
const ADOPTABLES = {
  updated: '2026-12-01T12:00:00Z',
  total: 313,
  pets: [
    { name: 'Nyla', species: 'cat', breed: 'Domestic Shorthair', age: 'Adult', photo: '/sample-pets/1.jpg', id: 'aap-1001', url: 'https://www.adoptapet.com/pet/1001-wausau-wisconsin-cat' },
    { name: 'Bartholomew Fitzgerald III', species: 'dog', breed: 'Treeing Walker Coonhound/Labrador Retriever Mix', age: 'Senior', photo: '/sample-pets/1.jpg', id: 'aap-1002', url: 'https://www.adoptapet.com/pet/1002-wausau-wisconsin-dog' },
  ],
}

for (const scheme of ['light', 'dark']) {
  test.describe(`bracket extras (${scheme})`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await page.route('**/adoptables.json', (route) => route.fulfill({ json: ADOPTABLES }))
    })

    test('tale of the tape', async ({ page, request }) => {
      await request.get(`${MOCK}/__phase?set=bracket`)
      await page.goto('/#/bracket')
      await settle(page)
      await page.getByRole('button', { name: /^Tale of the tape/ }).first().click()
      await expect(page.getByRole('dialog', { name: /tale of the tape/ })).toBeVisible()
      await expect(page.getByText('Open Round', { exact: true })).toBeVisible()
      await still(page)
      await audit(page)
    })

    // The last rounds draw their live matchups large above the board
    // (components/LiveStage.jsx). The mock goes back to its first bracket
    // round whatever happens, for the tests after this one.
    test('the Final Four on the stage', async ({ page, request }) => {
      await request.get(`${MOCK}/__phase?set=bracket&stage=4`)
      try {
        await page.goto('/#/bracket')
        await settle(page)
        await expect(page.getByRole('region', { name: /Final Four: voting now/ })).toBeVisible()
        await expect(page.getByRole('heading', { name: 'How they got here' })).toBeVisible()
        await still(page)
        await audit(page)
      } finally {
        await request.get(`${MOCK}/__phase?set=bracket&stage=2`)
      }
    })

    // The Championship takes Home's first screen (components/TitleBout.jsx).
    test('the Championship poster on Home', async ({ page, request }) => {
      await request.get(`${MOCK}/__phase?set=bracket&stage=5`)
      try {
        await page.goto('/#/')
        await settle(page)
        await expect(page.getByRole('heading', { level: 1, name: 'One crown. Two pets.' })).toBeVisible()
        await expect(page.getByRole('button', { name: /^Vote for / })).toHaveCount(2)
        await still(page)
        await audit(page)
      } finally {
        await request.get(`${MOCK}/__phase?set=bracket&stage=2`)
      }
    })

    test('the round’s adoptable pet', async ({ page, request }) => {
      await request.get(`${MOCK}/__phase?set=bracket`)
      await page.goto('/#/bracket')
      await settle(page)
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
      await expect(page.getByRole('heading', { name: /^Meet / })).toBeVisible()
      await settle(page)
      await audit(page)
    })

    test('the crowning', async ({ page, request }) => {
      await request.get(`${MOCK}/__phase?set=complete`)
      await page.goto('/#/bracket')
      await settle(page)
      await page.getByRole('button', { name: 'Watch the results' }).click()
      await page.getByRole('button', { name: 'Skip to the end' }).click()
      await expect(page.getByText(/^\d{4} champion$/)).toBeVisible()
      await still(page)
      await audit(page)
    })
  })
}
