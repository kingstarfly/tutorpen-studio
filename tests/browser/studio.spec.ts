import { expect, test, type Page } from '@playwright/test';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 821;

async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

async function touchTargets(page: Page) {
  const small = await page.evaluate(() =>
    [
      ...document.querySelectorAll<HTMLElement>(
        'button, a[href], input:not([hidden])',
      ),
    ]
      .filter((el) => el.offsetParent !== null)
      .map((el) => ({ el, box: el.getBoundingClientRect() }))
      .filter(({ box }) => box.width > 0 && (box.width < 44 || box.height < 44))
      .map(
        ({ el, box }) =>
          `${el.outerHTML.slice(0, 80)} ${box.width}x${box.height}`,
      ),
  );
  expect(small).toEqual([]);
}

test('Judge Demo opens straight into a live notebook with no sign-in wall', async ({
  page,
}) => {
  await page.goto('/');
  await expect(
    page.getByRole('article', { name: /Worked page: Mei’s stickers/ }),
  ).toBeVisible();
  await expect(page.getByText('2/5 × 240 = 96')).toBeVisible();
  await expect(page.locator('input[type=password]')).toHaveCount(0);
  await noSidewaysScroll(page);
});

test.describe('desktop open-book studio', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 821, 'desktop layout');

  test('two-page spread, collapsible rail and tutor timeline', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(
      page.getByRole('article', { name: 'Thinking sheet' }),
    ).toBeVisible();
    await expect(
      page.getByRole('navigation', { name: 'Notebook' }),
    ).toBeVisible();
    await expect(page.getByLabel('Tutor and concept timeline')).toBeVisible();
    await expect(page.getByText('Judge Demo')).toBeVisible();
    await page.getByRole('button', { name: 'Collapse notebook rail' }).click();
    await expect(
      page.getByRole('navigation', { name: 'Notebook' }),
    ).toHaveCount(0);
    await page.getByRole('button', { name: 'Open notebook rail' }).click();
    await noSidewaysScroll(page);
  });

  test('bar model subdivides only the remaining units and syncs live to the Parent View', async ({
    page,
    browser,
  }) => {
    await page.goto('/');
    const bar = page.locator('[data-bar]').first();
    await expect(bar).toHaveAttribute('data-units', '4');

    const link = await page
      .getByRole('link', { name: 'Open Parent View' })
      .getAttribute('href');
    const parentContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const parent = await parentContext.newPage();
    await parent.goto(link!);
    const parentBar = parent.locator('[data-bar]').first();
    await expect(parentBar).toHaveAttribute('data-units', '4');
    await expect(parent.getByRole('button', { name: /Cut into/ })).toHaveCount(
      0,
    );

    // 3 open quarters cut into 5 equal parts: each open quarter becomes 5, the
    // shaded quarter stays whole.
    await page.getByRole('button', { name: 'Cut into 5' }).click();
    await expect(bar).toHaveAttribute('data-units', '16');
    await expect(bar).toHaveAttribute('data-open', '15');
    await expect(parentBar).toHaveAttribute('data-units', '16');

    for (let i = 0; i < 6; i += 1) {
      await page.getByRole('button', { name: 'Shade a unit' }).click();
    }
    await page.getByLabel('Name the shaded part').fill('friend');
    await expect(parentBar).toHaveAttribute('data-open', '9');
    await expect(
      parent.getByLabel('Branching model').getByText('2/5 of the branch above'),
    ).toBeVisible();
    await expect(parent.getByText(/Shaded 6 of 15 open units/)).toBeVisible();

    // Ink drawn by the pupil appears on the parent's copy of the page.
    await page.getByRole('button', { name: 'Pen', exact: true }).click();
    const sheet = page.getByRole('article', { name: 'Thinking sheet' });
    const box = (await sheet.boundingBox())!;
    await page.mouse.move(box.x + 60, box.y + box.height - 80);
    await page.mouse.down();
    await page.mouse.move(box.x + 160, box.y + box.height - 60, { steps: 6 });
    await page.mouse.up();
    await expect(
      parent.getByLabel('Ink on the thinking sheet'),
    ).toHaveAttribute('data-strokes', '1');

    // A tutor nudge is recorded as help, and the answer after it says so.
    await page.getByRole('button', { name: 'Nudge me' }).click();
    await expect(parent.locator('.trail-item.kind-hint')).toBeVisible();
    await page.getByLabel('My answer').fill('108');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(parent.getByText(/Wrote 108 after help/)).toBeVisible();
    await parentContext.close();
  });

  test('independent retry starts clean and counts as unaided', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /The bakery tray/ }).click();
    await expect(
      page.getByRole('heading', { name: 'A new page. Your turn.' }),
    ).toBeVisible();
    await expect(
      page.getByRole('article', { name: 'Thinking sheet' }),
    ).toHaveAttribute('aria-busy', 'false');
    await page.getByRole('button', { name: 'Draw bar' }).click();
    const canvas = page.getByRole('group', { name: 'Bar model' });
    const box = (await canvas.boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.12, box.y + box.height * 0.3);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.85, box.y + box.height * 0.32, {
      steps: 5,
    });
    await page.mouse.up();
    await expect(page.locator('[data-bar]')).toHaveCount(1);
    await page.getByRole('button', { name: 'Move' }).click();
    await page.getByRole('button', { name: 'Cut into 3' }).click();
    await expect(page.locator('[data-bar]')).toHaveAttribute('data-units', '3');
    await page.getByLabel('My answer').fill('60');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.getByText(/Wrote 60 with no help/)).toBeVisible();
    await page.getByRole('button', { name: /Fresh attempt/ }).click();
    await expect(page.locator('[data-bar]')).toHaveCount(0);
    await expect(page.getByText(/Started attempt 2/)).toBeVisible();
  });

  test('worksheet photo uploads to Convex File Storage and joins the queue', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByTestId('photo-input').setInputFiles({
      name: 'homework-7.png',
      mimeType: 'image/png',
      buffer: PNG,
    });
    const photo = page.getByRole('img', {
      name: 'Worksheet photo: homework-7',
    });
    await expect(photo).toBeVisible();
    await expect(photo).toHaveJSProperty('complete', true);
    await page.getByRole('button', { name: 'Remove photo homework-7' }).click();
    await expect(photo).toHaveCount(0);
  });
});

test.describe('phone', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) > 820, 'phone layout');

  test('tapping the marked line unfolds the vellum flap with a compact bar model', async ({
    page,
  }) => {
    await page.goto('/');
    expect(isPhone(page)).toBe(true);
    await touchTargets(page);
    const mark = page.getByRole('button', { name: /Tutor mark on line 3/ });
    await mark.tap();
    const flap = page.getByRole('region', { name: 'Tracing flap' });
    await expect(flap).toBeVisible();
    const line = (await page.locator('li.is-marked .line-text').boundingBox())!;
    const flapBox = (await flap.boundingBox())!;
    expect(flapBox.y).toBeGreaterThanOrEqual(line.y + line.height - 2);
    expect(flapBox.y).toBeLessThan(line.y + line.height + 40);
    expect(flapBox.width).toBe(320);

    const bar = flap.locator('[data-bar]');
    await expect(bar).toHaveAttribute('data-units', '4');
    await flap.getByRole('button', { name: 'Cut into 5' }).tap();
    await expect(bar).toHaveAttribute('data-units', '16');
    await flap.getByRole('button', { name: 'Shade a unit' }).tap();
    await expect(bar).toHaveAttribute('data-open', '14');
    await touchTargets(page);
    await noSidewaysScroll(page);
    await flap.getByRole('button', { name: 'Fold away' }).tap();
    await expect(flap).toHaveCount(0);
  });

  test('pages, trail and Parent View fit the phone', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Trail' }).tap();
    await expect(page.getByLabel('Evidence trail')).toBeVisible();
    await touchTargets(page);
    await noSidewaysScroll(page);
    await page.getByRole('button', { name: 'Close' }).tap();
    await page.getByRole('button', { name: 'Open notebook pages' }).tap();
    await touchTargets(page);
    const link = await page
      .getByRole('navigation', { name: 'Notebook' })
      .getByRole('link', { name: 'Open Parent View' })
      .getAttribute('href');
    await page.goto(link!);
    await expect(page.getByText('Parent View')).toBeVisible();
    await expect(page.locator('[data-bar]').first()).toBeVisible();
    await noSidewaysScroll(page);
    await touchTargets(page);
  });
});
