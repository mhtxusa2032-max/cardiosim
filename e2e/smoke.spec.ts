import { expect, test } from '@playwright/test';

test('overview loads with engine values and all primary navigation links', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Overview', level: 1 })).toBeVisible();
  await expect(page.getByText('Cardiac output').first()).toBeVisible();
  await expect(page.locator('[data-metric-id="map"]')).toContainText('mmHg');
  const nav = page.getByRole('navigation', { name: 'Primary' });
  for (const label of [
    'Heart Lab',
    'Circulation',
    'Hemodynamics',
    'Electrical Activity',
    'Oxygen & Transport',
    'Autonomic Control',
    'Experiments',
    'Data Studio',
    'Research Notebook',
    'Equations & Models',
    'Settings',
  ]) {
    await expect(nav.getByRole('link', { name: label })).toBeVisible();
  }
});

test('experiment results can be saved to the notebook and restored', async ({ page }) => {
  await page.goto('/experiments');
  await expect(page.getByRole('heading', { name: 'Exercise simulation' })).toBeVisible();
  await page.getByRole('button', { name: 'Save to notebook' }).click();
  await expect(page.getByText('Experiment saved to the Research Notebook')).toBeVisible();

  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Research Notebook' }).click();
  await expect(page.getByRole('heading', { name: 'Exercise simulation' })).toBeVisible();
  await page.getByRole('tab', { name: 'Results & graphs' }).click();
  await expect(page.getByRole('heading', { name: 'Recorded result differences' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Stored pressure waveform' })).toBeVisible();

  await page.getByRole('tab', { name: 'Configuration' }).click();
  await page.getByRole('button', { name: 'Restore stored configuration' }).first().click();
  await expect(page.getByText('Restored configuration: Exercise simulation').first()).toBeVisible();
});

test('equations deep link opens the requested entry and search stays usable', async ({ page }) => {
  await page.goto('/equations?eq=cardiac-output');
  await expect(page.getByRole('heading', { name: 'Cardiac output', level: 2 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Live values from the running simulation' })).toBeVisible();
  const search = page.getByRole('textbox', { name: 'Search equations' });
  await search.fill('poiseuille');
  await expect(page.getByRole('heading', { name: 'Poiseuille resistance', level: 2 })).toBeVisible();
});

test('equation highlight marks only the matching overview metric cards', async ({ page }) => {
  await page.goto('/equations?eq=stroke-volume');
  await page.getByRole('button', { name: 'Highlight in overview' }).click();
  await expect(page).toHaveURL((url) => url.pathname === '/');
  await expect(page.locator('[data-metric-id]')).toHaveCount(6);
  await expect(page.locator('[data-metric-id="sv"]')).toHaveClass(/border-venous\/70/);
  await expect(page.locator('[data-metric-id="map"]')).toHaveClass(/opacity-65/);

  await page.goto('/equations?eq=hill-saturation');
  await expect(page.getByRole('button', { name: 'Highlight in overview' })).toBeDisabled();
});

test('reference validation demo reports zero error against its own cycle', async ({ page }) => {
  await page.goto('/data-studio');
  await page.getByRole('tab', { name: 'Reference validation' }).click();
  await page.getByRole('button', { name: 'Load simulated demo' }).click();
  await expect(page.getByText('Demo points sampled from the current simulated cycle').first()).toBeVisible();
  const maeCard = page.locator('dl > div', { hasText: /^MAE/ }).first();
  await expect(maeCard).toContainText('0.00');
});
