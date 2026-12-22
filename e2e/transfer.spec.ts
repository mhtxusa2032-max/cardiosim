import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('shared state link restores the scenario in a fresh browser context', async ({ page, browser }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Current scenario' }).click();
  await page.getByRole('option', { name: 'Dynamic exercise' }).click();
  await expect(page.getByRole('combobox', { name: 'Current scenario' })).toContainText(
    'Dynamic exercise',
  );

  await page.getByRole('button', { name: 'Share current state' }).click();
  const linkInput = page.getByRole('textbox', { name: 'Shareable state link' });
  const link = await linkInput.inputValue();
  expect(link).toContain('?state=');

  const recipientContext = await browser.newContext();
  const recipient = await recipientContext.newPage();
  await recipient.goto(link);
  await expect(recipient.getByText('Shared state loaded: Dynamic exercise.')).toBeVisible();
  await expect(recipient.getByRole('combobox', { name: 'Current scenario' })).toContainText(
    'Dynamic exercise',
  );
  expect(recipient.url()).not.toContain('state=');
  await recipientContext.close();
});

test('notebook export imports into another notebook, skips duplicates, and keeps edited copies', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Save current state' }).click();
  const saveDialog = page.getByRole('dialog');
  await saveDialog.getByLabel('Entry title').fill('Shared test state');
  await saveDialog.getByRole('button', { name: 'Save to notebook' }).click();
  await expect(page.getByText('State saved to the Research Notebook with a reproducible waveform.')).toBeVisible();

  await page.goto('/settings');
  await expect(page.getByText('1 stored record')).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export all records as JSON' }).click(),
  ]);
  const filePath = await download.path();
  expect(filePath).toBeTruthy();
  const exported = await readFile(filePath as string, 'utf8');

  await page.getByRole('button', { name: 'Clear notebook' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clear notebook' }).click();
  await expect(page.getByText('All notebook records were removed from this browser.')).toBeVisible();
  await expect(page.getByText('0 stored records')).toBeVisible();

  const fileInput = page.locator('input[type="file"]');
  await fileInput.setInputFiles({
    name: 'cardiosim-notebook.json',
    mimeType: 'application/json',
    buffer: Buffer.from(exported, 'utf8'),
  });
  await expect(page.getByText('Imported 1 record into the notebook.')).toBeVisible();

  await page.goto('/notebook');
  await expect(page.getByRole('heading', { name: 'Shared test state' })).toBeVisible();

  await page.locator('input[type="file"]').setInputFiles({
    name: 'cardiosim-notebook.json',
    mimeType: 'application/json',
    buffer: Buffer.from(exported, 'utf8'),
  });
  await expect(
    page.getByText('No new records were imported. 1 identical duplicate skipped.'),
  ).toBeVisible();

  // Edit the local record, then import the older export. Both versions must survive.
  await page.getByRole('textbox', { name: 'Notes' }).fill('Edited after import.');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Notebook record updated.')).toBeVisible();

  await page.goto('/settings');
  await expect(page.getByText('1 stored record')).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles({
    name: 'cardiosim-notebook-older.json',
    mimeType: 'application/json',
    buffer: Buffer.from(exported, 'utf8'),
  });
  await expect(
    page.getByText(
      'Imported 1 record into the notebook. 1 saved as an imported copy because the ID already exists.',
    ),
  ).toBeVisible();

  await page.goto('/notebook');
  await page.getByRole('button', { name: /Shared test state \(imported\)/ }).click();
  await expect(page.getByRole('heading', { name: 'Shared test state (imported)' })).toBeVisible();
});
