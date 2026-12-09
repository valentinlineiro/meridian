import { test, expect } from '@playwright/test';

const localDateOffset = (days: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toLocaleDateString('sv-SE');
};

test.describe('Games past day registration', () => {
  test('shouldRecordPastDayResultAndReflectInHistoryAndStats', async ({ page }) => {
    const today = localDateOffset(0);
    const past = localDateOffset(-3);
    const pastExisting = localDateOffset(-5);
    const future = localDateOffset(1);

    await page.goto('/login?next=%2Fgames');
    await page.fill('input[name="email"]', 'owner@localhost');
    await page.fill('input[name="password"]', 'local-dev-password-123');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/games/);

    // Seed a past day with Zip 0:48 / 0:53 so we verify choosing a past day loads stored times,
    // and ensure `past` starts empty so the test is idempotent across runs.
    const seedRes = await page.request.put('/api/me/linkedin-games/day', {
      headers: { 'sec-fetch-site': 'same-origin' },
      data: { date: pastExisting, set: [{ game: 'zip', score: '0:48', avg: '0:53' }], remove: [] },
    });
    expect(seedRes.ok()).toBe(true);
    const clearRes = await page.request.put('/api/me/linkedin-games/day', {
      headers: { 'sec-fetch-site': 'same-origin' },
      data: { date: past, set: [], remove: ['zip', 'tango', 'queens', 'mini_sudoku', 'patches', 'wend'] },
    });
    expect(clearRes.ok()).toBe(true);
    await page.reload();

    const openBtn = page.locator('#gamesRegisterOpen');
    await expect(openBtn).toBeVisible();
    await expect(openBtn).toHaveText(/^(Registrar resultados|Editar resultados)$/);
    await expect(openBtn).not.toContainText(/hoy/i);
    const todayBtnBefore = await openBtn.textContent();
    const todayTitleBefore = await page.locator('#gamesHeroToday').textContent();
    const heroDaysBefore = await page.locator('#gamesHeroDays').textContent();

    await openBtn.click();
    const sheet = page.locator('#gamesRegister');
    await expect(sheet).toBeVisible();
    await expect(page.locator('#lgRegEmptyDay')).toBeHidden();

    const dateInput = sheet.getByLabel('Día');
    await expect(dateInput).toHaveAttribute('id', 'lgRegDate');
    await expect(dateInput).toHaveValue(today);
    await expect(dateInput).toHaveAttribute('max', today);
    await expect(sheet).toContainText('Elige otro día para registrar o corregir uno anterior');

    // Choosing a past day with stored results loads them into the rows
    await dateInput.fill(pastExisting);
    await expect(sheet).toHaveClass(/lgreg-past/);
    await expect(page.locator('#lgRegTitle')).not.toContainText(/hoy/i);
    await expect(page.locator('#lgReg-zip-score')).toHaveValue('0:48');
    await expect(page.locator('#lgReg-zip-avg')).toHaveValue('0:53');
    await expect(page.locator('#lgRegEmptyDay')).toBeHidden();

    // Going back to today shows today's record (empty here)
    await dateInput.fill(today);
    await expect(sheet).not.toHaveClass(/lgreg-past/);
    await expect(page.locator('#lgReg-zip-score')).toHaveValue('');
    await expect(page.locator('#lgRegEmptyDay')).toBeHidden();

    // Force a future date and try to save
    await dateInput.fill(future);
    await page.locator('#lgReg-zip-score').fill('106');
    await page.locator('#lgRegSave').click();
    await expect(sheet).toBeVisible();
    await expect(page.locator('#lgRegMsg')).toContainText(/fecha|día|futur/i);

    // Pick a past date without prior results
    await dateInput.fill(past);
    await expect(sheet).toHaveClass(/lgreg-past/);
    await expect(page.locator('#lgRegTitle')).not.toContainText(/hoy/i);
    await expect(page.locator('#lgReg-zip-score')).toHaveValue('');
    await expect(page.locator('#lgRegEmptyDay')).toBeVisible();
    await expect(page.locator('#lgRegEmptyDay')).toContainText(/vací[oa]/i);
    await expect(page.locator('#lgRegEmptyDay')).toContainText('se añade');

    const ss = String(Math.floor(Date.now() / 1000) % 50 + 10);
    const seconds = 60 + Number(ss);
    const score = `1:${ss}`;
    await page.locator('#lgReg-zip-score').fill(`1${ss}`);
    await page.locator('#lgRegSave').click();

    await expect(sheet).toBeHidden();
    await expect(page.locator('#gamesNote')).toContainText(`Guardado: Zip ${score}.`);
    await expect(openBtn).toHaveText(todayBtnBefore!);
    await expect(page.locator('#gamesHeroToday')).toHaveText(todayTitleBefore!);
    await expect(page.locator('#gamesHeroDays')).not.toHaveText(heroDaysBefore!);
    await expect(page.locator('#gamesNow')).toContainText('Zip');

    // Verify CSV export contains past date and not today
    const csvRes = await page.request.get('/api/me/linkedin-games/export.csv');
    expect(csvRes.ok()).toBe(true);
    const csv = await csvRes.text();
    expect(csv).toContain(`${past},zip,${seconds},`);
    expect(csv).not.toContain(`${today},zip,${seconds},`);

    // Reopen sheet on that past date and verify it loads the saved score
    await openBtn.click();
    await expect(sheet).toBeVisible();
    await dateInput.fill(past);
    await expect(page.locator('#lgReg-zip-score')).toHaveValue(score);
  });

  for (const vp of [
    { name: 'phone', width: 390, height: 844 },
    { name: 'phoneLandscape', width: 844, height: 390 },
    { name: 'ipad', width: 1024, height: 768 },
  ]) {
    test(`shouldFitWithoutHorizontalScrollOn${vp.name}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/login?next=%2Fgames');
      await page.fill('input[name="email"]', 'owner@localhost');
      await page.fill('input[name="password"]', 'local-dev-password-123');
      await page.click('button[type="submit"]');
      await expect(page).toHaveURL(/\/games/);

      await page.locator('#gamesRegisterOpen').click();
      const sheet = page.locator('#gamesRegister');
      await expect(sheet).toBeVisible();

      const dateBox = await page.locator('#lgRegDate').boundingBox();
      const hintBox = await page.locator('#lgRegDateHint').boundingBox();
      expect(dateBox).not.toBeNull();
      expect(hintBox).not.toBeNull();
      expect(dateBox!.y).toBeGreaterThanOrEqual(0);
      expect(dateBox!.y + dateBox!.height).toBeLessThanOrEqual(vp.height);
      expect(hintBox!.y + hintBox!.height).toBeLessThanOrEqual(vp.height);
      expect(Math.abs(hintBox!.y - dateBox!.y)).toBeLessThanOrEqual(110);

      await sheet.getByLabel('Día').fill(localDateOffset(-2));
      await expect(sheet).toHaveClass(/lgreg-past/);

      const overflow = await sheet.evaluate((el) => el.scrollWidth > el.clientWidth);
      expect(overflow).toBe(false);
    });
  }
});
