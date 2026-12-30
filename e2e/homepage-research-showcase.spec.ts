import { expect, test } from '@playwright/test';

test('the signed-out homepage opens the research showcase on a tablet', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto('/');
  await expect(page.locator('#featured-genus')).toBeAttached();
  const research = page.getByRole('link', { name: 'Explore the scientific literature project' });
  await expect(research).toBeVisible();
  await research.click();
  await expect(page).toHaveURL(/\/research\/literature-extraction$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Research & Innovation' })).toBeVisible();
  await page.getByRole('button', { name: /Verify/ }).click();
  await expect(page.getByRole('button', { name: /Verify/ })).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Research & Innovation' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(820);
});
