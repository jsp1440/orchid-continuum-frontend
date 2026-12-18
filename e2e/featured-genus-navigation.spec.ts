import { expect, test } from '@playwright/test';

test('visitors can open the gallery in place and follow the existing footer deep link', async ({ page }) => {
  await page.route('**/*', route => {
    const { hostname } = new URL(route.request().url());
    return ['localhost', '127.0.0.1'].includes(hostname) ? route.continue() : route.abort();
  });
  await page.goto('/');
  const genus = page.locator('#featured-heading');
  const name = (await genus.innerText()).trim();
  await page.getByRole('link', { name: /Begin with a living genus/ }).click();
  await expect(page).toHaveURL(/\/#featured-genus$/);
  await expect(page.locator('#featured-heading')).toHaveText(name);
  await expect(page.locator('#featured-heading')).toBeInViewport();

  await page.goto('/homepage-recovery-preview');
  await page.getByRole('contentinfo').getByRole('button', { name: 'Featured Genus' }).click();
  await expect(page).toHaveURL(/\/#species-in-focus$/);
  await expect(genus).toBeInViewport();
});
