import { test, expect } from '@playwright/test';

// #265: the Distribution Explorer offers preset scenarios. Picking one sets the model, parameters, n, R and seed and shows
// its question; the run waits for a prediction, which is stored with the run and compared with what happened, or skipped.
const dockOf = (page) => page.getByTestId('station-dock');

async function pickScenario(dock, title) {
  await dock.getByText('Preset scenarios', { exact: true }).click();
  await dock.getByRole('button', { name: title, exact: true }).click();
}

test('picking a scenario sets the law, parameters, n and seed, and shows its question at the top', async ({ page }) => {
  await page.goto('/#station/distribution?seed=99&law=0&n=500');
  const dock = dockOf(page);
  await expect(dock.getByRole('heading', { name: 'Distribution Explorer', exact: true })).toBeVisible();
  await pickScenario(dock, 'A small sample lies');
  await expect(dock.getByRole('radio', { name: 'exponential' })).toHaveAttribute('aria-checked', 'true');
  await expect(dock.locator('#p-lambda')).toHaveValue('1');
  await expect(dock.locator('#p-n')).toHaveValue('20');
  await expect(dock.locator('#station-seed')).toHaveValue('4');
  await expect(dock.getByText('Draw 20 values from the exponential law with lambda 1', { exact: false })).toBeVisible();
  await expect(page).toHaveURL(/seed=4/);
});

test('answering the prediction and running stores the answer and shows it next to the result', async ({ page }) => {
  await page.goto('/#station/distribution');
  const dock = dockOf(page);
  await pickScenario(dock, 'A small sample lies');
  const question = dock.getByRole('group', { name: 'How close will the sample mean and variance be to 1?' });
  await expect(question).toBeVisible();
  // The run waits: no readouts before the prediction is answered or skipped.
  await expect(dock.getByRole('table', { name: 'Readouts' })).toHaveCount(0);
  const run = dock.getByRole('button', { name: 'Run', exact: true });
  await expect(run).toBeDisabled();
  await question.getByRole('radio', { name: 'Both within about 0.2 of 1' }).check();
  await run.click();
  await expect(dock.getByRole('table', { name: 'Readouts' })).toBeVisible();
  const review = dock.getByRole('region', { name: 'Prediction and result' });
  await expect(review).toContainText('Your prediction: Both within about 0.2 of 1');
  await expect(review).toContainText('What happened: With seed 4 the sample mean is 1.46');
});

test('skipping the prediction starts the run and the result says no prediction was made', async ({ page }) => {
  await page.goto('/#station/distribution');
  const dock = dockOf(page);
  await pickScenario(dock, 'A large sample settles');
  await dock.getByRole('button', { name: 'Skip the prediction', exact: true }).click();
  await expect(dock.getByRole('table', { name: 'Readouts' })).toBeVisible();
  const review = dock.getByRole('region', { name: 'Prediction and result' });
  await expect(review).toContainText('No prediction was made.');
  await expect(review).toContainText('What happened: With seed 4 the mean is 1.004');
});
