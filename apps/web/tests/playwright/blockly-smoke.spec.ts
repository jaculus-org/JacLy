import { gzipSync } from 'node:zlib';
import { Archive } from '@obsidize/tar-browserify';
import { expect, type Locator, type Page, test } from '@playwright/test';

const templateId = 'template-blockly-smoke';
const registry = /^(https:\/\/registry\.jaculus\.org|http:\/\/127\.0\.0\.1:3737)\//;

const libraryId = 'smoke-blocks';

function packageBundle(manifest: object, files: Record<string, object>) {
  const archive = new Archive();
  archive.addTextFile('package/package.json', JSON.stringify(manifest));
  for (const [name, contents] of Object.entries(files)) {
    archive.addTextFile(`package/${name}`, JSON.stringify(contents));
  }
  return gzipSync(archive.toUint8Array());
}

async function serveTemplate(page: Page) {
  const template = packageBundle(
    {
      name: templateId,
      version: '1.0.0',
      dependencies: { [libraryId]: '1.0.0' },
      jaculus: { packageFormat: 1 },
    },
    { 'src/index.jacly': {} },
  );
  const libraryManifest = {
    name: libraryId,
    version: '1.0.0',
    jaculus: { packageFormat: 1, blocks: 'blocks' },
  };
  const library = packageBundle(libraryManifest, {
    'blocks/smoke.jacly.json': {
      category: 'smoke',
      name: 'Smoke blocks',
      colour: '#4c97ff',
      contents: [
        {
          kind: 'block',
          type: 'smoke_start',
          message0: 'on start',
          args0: [{ type: 'input_statement', name: 'BODY' }],
          isProgramStart: true,
          code: 'onStart(() => {\n$[BODY]\n});',
        },
        {
          kind: 'block',
          type: 'smoke_log',
          message0: 'log smoke message',
          previousStatement: null,
          nextStatement: null,
          code: "console.log('smoke message');",
        },
      ],
    },
  });

  await page.route(registry, async (route) => {
    const { pathname } = new URL(route.request().url());
    switch (pathname) {
      case '/list.json':
        await route.fulfill({
          json: [{ id: templateId, projectType: 'jacly', isTemplate: true }, { id: libraryId }],
        });
        break;
      case `/${templateId}/versions.json`:
      case `/${libraryId}/versions.json`:
        await route.fulfill({ json: [{ version: '1.0.0' }] });
        break;
      case `/${templateId}/1.0.0/package.tar.gz`:
        await route.fulfill({ body: template, contentType: 'application/gzip' });
        break;
      case `/${libraryId}/1.0.0/package.json`:
        await route.fulfill({ json: libraryManifest });
        break;
      case `/${libraryId}/1.0.0/package.tar.gz`:
        await route.fulfill({ body: library, contentType: 'application/gzip' });
        break;
      default:
        await route.fulfill({ status: 404 });
    }
  });
}

async function dragBlock(page: Page, block: Locator, x: number, y: number) {
  await expect(block).toBeVisible();
  const bounds = (await block.boundingBox())!;
  await page.mouse.move(bounds.x + 12, bounds.y + 12);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 32, bounds.y + 12, { steps: 4 });
  await page.mouse.move(x, y, { steps: 16 });
  await page.mouse.up();
}

test.use({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });

test('creates a project, connects blocks, zooms and restores blocks and code', async ({ page }) => {
  test.setTimeout(60_000);
  await serveTemplate(page);
  await page.goto('/project/new?type=jacly');
  await page.getByPlaceholder(/my awesome project/i).fill('Blockly smoke');
  await page.getByRole('button', { name: new RegExp(templateId) }).click();

  const [spriteResponse] = await Promise.all([
    page.waitForResponse(
      /^https:\/\/cdn\.jsdelivr\.net\/npm\/blockly@12[^/]*\/media\/sprites\.png$/,
      { timeout: 15_000 },
    ),
    page.getByRole('button', { name: /create project/i }).click(),
  ]);
  expect(spriteResponse.ok()).toBe(true);
  await expect(page).toHaveURL(/\/project\/(?!new)[^/?]+/);

  const canvas = page.locator('svg.blocklySvg .blocklyWorkspace > .blocklyBlockCanvas');
  await expect(canvas).toBeAttached();
  const controls = page.locator('.blocklyZoom image, .blocklyTrash image');
  await expect(controls).toHaveCount(5);
  for (const control of await controls.all()) {
    await expect(control).toHaveAttribute('xlink:href', spriteResponse.url());
  }

  const leftPanel = page.locator('.flexlayout__border_left .flexlayout__border_button--selected');
  if (await leftPanel.isVisible()) await leftPanel.click();

  const workspace = page.locator('.blocklyMainBackground');
  const bounds = (await workspace.boundingBox())!;
  const flyout = page.locator('.blocklyFlyout .blocklyBlockCanvas');
  const category = page.getByRole('treeitem', { name: 'Smoke blocks', exact: true });
  await expect(category).toBeVisible();
  await category.click();
  await dragBlock(page, flyout.locator('.smoke_start'), bounds.x + 620, 260);
  const entry = canvas.locator(':scope > .smoke_start');
  await expect(entry).toBeVisible();

  await category.click();
  const entryBounds = (await entry.boundingBox())!;
  // Zelos indents the statement input by 75 workspace units at the default 0.9 scale.
  await dragBlock(page, flyout.locator('.smoke_log'), entryBounds.x + 80, entryBounds.y + 34);
  await expect(entry.locator('.smoke_log')).toBeVisible();

  const panel = page.locator('.flexlayout__border_button').filter({ hasText: /^Generated Code$/ });
  const code = page.locator('.monaco-editor .view-lines');
  const scale = () => canvas.evaluate((element: SVGGraphicsElement) => element.getCTM()?.a ?? 0);
  const clickZoom = async (selector: string) => {
    const control = page.locator(selector);
    await expect(control).toBeVisible();
    // Blockly 12 clips a larger sprite. Its SVG bounding box includes hidden pixels.
    const { x, y } = await control.evaluate((element: SVGGraphicsElement) => {
      const point = new DOMPoint(16, 16).matrixTransform(element.getScreenCTM()!);
      return { x: point.x, y: point.y };
    });
    await page.mouse.click(x, y);
  };
  const zoom = async () => {
    const initial = await scale();
    await clickZoom('.blocklyZoomIn');
    await expect.poll(scale).toBeGreaterThan(initial);
    await clickZoom('.blocklyZoomOut');
    await expect.poll(scale).toBeCloseTo(initial);
  };
  await zoom();
  await panel.click();
  const expectGeneratedCode = () =>
    expect
      .poll(async () => (await code.innerText({ timeout: 1000 })).replaceAll('\u00a0', ' '), {
        timeout: 20_000,
      })
      .toMatch(/onStart\(\(\) => \{\s*console\.log\('smoke message'\);\s*\}\);/);
  await expectGeneratedCode();
  await zoom();

  await page.reload();
  await expect(entry.locator('.smoke_log')).toBeVisible();
  await expectGeneratedCode();
});
