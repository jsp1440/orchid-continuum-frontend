import { expect, test } from '@playwright/test';

test('home names the featured genus once and the footer returns to it', async ({ page }) => {
  await page.route('**/*', route => {
    const { hostname } = new URL(route.request().url());
    return ['localhost', '127.0.0.1'].includes(hostname) ? route.continue() : route.abort();
  });
  await page.goto('/');
  const genus = page.locator('#featured-genus #featured-genus-title');
  await expect(genus).toHaveText(/^[A-Z][A-Za-z-]+$/);
  const name = await genus.innerText();
  await expect(page.getByRole('heading', { level: 2, name, exact: true })).toHaveCount(1);

  await page.goto('/homepage-recovery-preview#featured-genus');
  await expect(page.locator('#featured-heading')).toHaveText(name);

  await page.getByRole('contentinfo').getByRole('button', { name: 'Featured Genus' }).click();
  await expect(page).toHaveURL(/\/#species-in-focus$/);
  await expect(genus).toBeInViewport();
});
