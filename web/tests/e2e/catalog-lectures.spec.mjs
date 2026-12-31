import { expect, test } from '@playwright/test';

// Independent expected mapping, first set by #92 from the course index (#79).
// The course index names L11 and L12 the other way round. Since #604 the tags of the Statistics orbit follow
// the lectures of the app: L11 is estimates and confidence intervals, L12 is hypothesis testing.
const expected = {
  urn: 'L1', events: 'L1', combinatorics: 'L1', conditional: 'L2', 'bayes-tree': 'L2', frequency: 'L1', darts: 'L1 · L4', bayes: 'L1 · L2', bernoulli: 'L3 · L9',
  distribution: 'L5', cdf: 'L5', moments: 'L6', balance: 'L6', transform: 'L6', scatter: 'L6',
  convolution: 'L6', convergence: 'L7', 'convergence-lab': 'L7 · L8', lln: 'L7', clt: 'L8 · L9', charfn: 'L9',
  sample: 'L10', fit: 'L10', estimation: 'L11', confidence: 'L11',
  testing: 'L12', homogeneity: 'L11', randomness: 'extra', 'contract-fixture': 'L1',
};
const expectedOrbits = {
  probability: ['L1–L3', 'ЛЕКЦИИ 1–3'], variables: ['L4–L6', 'ЛЕКЦИИ 4–6'],
  limits: ['L6–L9', 'ЛЕКЦИИ 6–9'], statistics: ['L10–L12', 'ЛЕКЦИИ 10–12'],
};
const russian = tag => tag === 'extra' ? 'Вне лекций'
  : `${tag.includes('·') ? 'Лекции' : 'Лекция'} ${tag.replace(/L/g, '')}`;

for (const language of ['en', 'ru']) {
  test(`every catalog station renders its course-index lecture tag (${language})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/?lang=${language}#orbit/probability`);
    // Check the complete live inventory, so adding a station requires a reviewed mapping.
    const ids = await page.evaluate(async () => (await import('/src/app/stations/catalog.ts')).stations.map(s => s.id));
    expect([...ids].sort()).toEqual(Object.keys(expected).sort());
    for (const [id, tag] of Object.entries(expected)) {
      await page.goto(`/?lang=${language}#station/${id}`);
      await expect(page.getByTestId('station-dock')).toBeVisible();
      await expect.soft(page.locator('.dock-lecture'), id).toHaveText(language === 'en' ? `Lecture ${tag}` : russian(tag), { timeout: 1000 });
    }
  });

  test(`every orbit renders the course lecture range (${language})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const [id, ranges] of Object.entries(expectedOrbits)) {
      await page.goto(`/?lang=${language}#orbit/${id}`);
      await expect(page.locator('.orbit-heading .edition')).toContainText(ranges[language === 'en' ? 0 : 1]);
    }
  });
}
