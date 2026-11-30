import { gzipSync } from 'node:zlib';
import { Archive } from '@obsidize/tar-browserify';
import { expect, type Locator, type Page, test } from '@playwright/test';

const templateId = 'template-blockly-smoke';
const registry = /^(https:\/\/registry\.jaculus\.org|http:\/\/127\.0\.0\.1:3737)\//;

const libraryId = 'smoke-blocks';
const sensorLibraryId = 'smoke-sensors';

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
      dependencies: { [libraryId]: '1.0.0', [sensorLibraryId]: '1.0.0' },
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

  const sensorManifest = { ...libraryManifest, name: sensorLibraryId };
  const sensorLibrary = packageBundle(sensorManifest, {
    'blocks/sensors.jacly.json': {
      category: 'sensors',
      name: 'Smoke sensors',
      colour: '#13875f',
      contents: [
        {
          kind: 'block',
          type: 'smoke_record',
          message0: 'record value $[VALUE]',
          args0: [{ type: 'input_value', name: 'VALUE', check: 'Number' }],
          previousStatement: null,
          nextStatement: null,
          code: 'record($[VALUE]);',
        },
        {
          kind: 'block',
          type: 'smoke_read',
          message0: 'read sensor',
          output: 'Number',
          code: 'readSensor()',
        },
      ],
    },
  });

  await page.route(registry, async (route) => {
    const { pathname } = new URL(route.request().url());
    switch (pathname) {
      case '/list.json':
        await route.fulfill({
          json: [
            { id: templateId, projectType: 'jacly', isTemplate: true },
            { id: libraryId },
            { id: sensorLibraryId },
          ],
        });
        break;
      case `/${templateId}/versions.json`:
      case `/${libraryId}/versions.json`:
      case `/${sensorLibraryId}/versions.json`:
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
      case `/${sensorLibraryId}/1.0.0/package.json`:
        await route.fulfill({ json: sensorManifest });
        break;
      case `/${sensorLibraryId}/1.0.0/package.tar.gz`:
        await route.fulfill({ body: sensorLibrary, contentType: 'application/gzip' });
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

async function connectionPoint(block: Locator, inputName?: string) {
  return block.evaluate((element, input) => {
    type Connection = { x: number; y: number };
    const path = element.querySelector(':scope > .blocklyPath') as SVGPathElement & {
      tooltip: {
        outputConnection: Connection;
        getInput: (name: string) => { connection: Connection };
      };
    };
    const connection = input
      ? path.tooltip.getInput(input).connection
      : path.tooltip.outputConnection;
    const canvas = element.closest<SVGGraphicsElement>('.blocklyBlockCanvas')!;
    const point = new DOMPoint(connection.x, connection.y).matrixTransform(canvas.getScreenCTM()!);
    return { x: point.x, y: point.y };
  }, inputName);
}

test.use({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });

test('creates a project, connects blocks, zooms and restores blocks and code', async ({ page }) => {
  test.setTimeout(120_000);
  await serveTemplate(page);
  await page.goto('/project/new?type=jacly', { waitUntil: 'domcontentloaded' });
  await page.getByPlaceholder(/my awesome project/i).fill('Blockly smoke');
  await page.getByRole('button', { name: new RegExp(templateId) }).click();

  const [spriteResponse] = await Promise.all([
    page.waitForResponse(
      /^https:\/\/cdn\.jsdelivr\.net\/npm\/blockly@13[^/]*\/media\/sprites\.svg$/,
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
    expect(await control.evaluate((image: SVGImageElement) => image.href.baseVal)).toBe(
      spriteResponse.url(),
    );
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

  const sensors = page.getByRole('treeitem', { name: 'Smoke sensors', exact: true });
  await sensors.click();
  const logBounds = (await entry.locator('.smoke_log').boundingBox())!;
  await dragBlock(
    page,
    flyout.locator('.smoke_record'),
    logBounds.x + 12,
    logBounds.y + logBounds.height + 10,
  );
  const record = entry.locator('.smoke_log .smoke_record');
  await expect(record).toBeVisible();

  await sensors.click();
  const read = flyout.locator('.smoke_read');
  await expect(read).toBeVisible();
  const readBounds = (await read.boundingBox())!;
  const output = await connectionPoint(read);
  const input = await connectionPoint(record, 'VALUE');
  await dragBlock(
    page,
    read,
    input.x + readBounds.x + 12 - output.x,
    input.y + readBounds.y + 12 - output.y,
  );
  await expect(record.locator('.smoke_read')).toBeVisible();

  const panel = page.locator('.flexlayout__border_button').filter({ hasText: /^Generated Code$/ });
  const code = page.locator('.monaco-editor .view-lines');
  const scale = () => canvas.evaluate((element: SVGGraphicsElement) => element.getCTM()?.a ?? 0);
  const clickZoom = async (selector: string) => {
    const control = page.locator(selector);
    await expect(control).toBeVisible();
    // Blockly clips a larger sprite. Its SVG bounding box includes hidden pixels.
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
      .toMatch(
        /onStart\(\(\) => \{\s*console\.log\('smoke message'\);\s*record\(readSensor\(\)\);\s*\}\);/,
      );
  await expectGeneratedCode();
  const updateGeneratedFile = (appendMarker: boolean) =>
    page.evaluate(async (append) => {
      const root = location.pathname.split('/').at(-1);
      const file = `/${root}/build/index.js`;
      const temporary = `${file}.test-tmp`;
      const marker = '// Atomic replacement observed';
      const fs = window.fsp!;
      const previous = await fs.readFile(file, 'utf8');
      const content = append ? `${previous}\n${marker}\n` : previous.replace(`\n${marker}\n`, '');
      await fs.writeFile(temporary, content, 'utf8');
      await fs.rename(temporary, file);
    }, appendMarker);
  await updateGeneratedFile(true);
  await expect(code).toContainText('Atomic replacement observed');
  await updateGeneratedFile(false);
  await expect(code).not.toContainText('Atomic replacement observed');
  await zoom();

  await page.reload();
  await expect(record.locator('.smoke_read')).toBeVisible();
  await expectGeneratedCode();
});

test('keeps panel sizing and imported files after reopening a project', async ({ page }) => {
  test.setTimeout(120_000);
  await serveTemplate(page);
  await page.goto('/project/new?type=jacly', { waitUntil: 'domcontentloaded' });
  await page.getByPlaceholder(/my awesome project/i).fill('Panel and import review');
  await page.getByRole('button', { name: new RegExp(templateId) }).click();
  await page.getByRole('button', { name: /create project/i }).click();
  await expect(page).toHaveURL(/\/project\/(?!new)[^/?]+/);
  const workspace = page.locator('.blocklyMainBackground');
  await expect(workspace).toBeVisible();

  const explorer = page
    .locator('.flexlayout__border_button')
    .filter({ hasText: /^File Explorer$/ });
  const generated = page
    .locator('.flexlayout__border_button')
    .filter({ hasText: /^Generated Code$/ });
  const themeToggle = page.getByRole('button', { name: 'Toggle Theme' });
  for (const theme of ['Dark', 'Light']) {
    await themeToggle.click();
    await page.getByRole('menuitem', { name: theme, exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme.toLowerCase());
    await expect(generated).toHaveCSS('border-top-style', 'solid');
    await expect(generated).toHaveCSS('border-top-width', '1px');
  }
  await explorer.click();
  await page.getByText('src', { exact: true }).click({ button: 'right' });
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('menuitem', { name: 'Upload files' }).click();
  const bytes = Buffer.from([0, 0xff, 0x80, 0x0a]);
  await (await chooser).setFiles([
    { name: 'sample.bin', mimeType: 'application/octet-stream', buffer: bytes },
    {
      name: 'preview.ts',
      mimeType: 'text/plain',
      buffer: Buffer.from('export const preview = 42;'),
    },
  ]);
  await expect(page.getByText('sample.bin', { exact: true })).toBeVisible();
  await expect(page.getByText('preview.ts', { exact: true })).toBeVisible();

  await generated.click();
  await expect(generated).toHaveClass(/border_button--selected/);
  const width = async () => (await workspace.boundingBox())?.width ?? 0;
  const initial = await width();
  const splitters = await page.locator('.flexlayout__splitter').all();
  const bounds = await Promise.all(splitters.map((splitter) => splitter.boundingBox()));
  const right = bounds.filter((box) => box && box.width < box.height).at(-1);
  expect(right).toBeTruthy();
  const x = right!.x + right!.width / 2;
  const y = right!.y + right!.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 90, y, { steps: 12 });
  await page.mouse.up();
  await expect.poll(width).toBeLessThan(initial - 40);
  const resized = await width();

  await page.reload();
  await expect(workspace).toBeVisible();
  await expect(generated).toHaveClass(/border_button--selected/);
  await expect.poll(width).toBeCloseTo(resized, 0);
  await page.getByText('src', { exact: true }).dblclick();
  await page.getByText('preview.ts', { exact: true }).click();
  await expect(
    page.locator('.monaco-editor .view-lines').filter({ hasText: /preview.*42/ }),
  ).toBeVisible();
  const restored = await page.evaluate(async () => {
    const root = location.pathname.split('/').at(-1);
    return Array.from(await window.fsp!.readFile(`/${root}/src/sample.bin`));
  });
  expect(restored).toEqual(Array.from(bytes));

  await page.getByRole('button', { name: 'Pop out panel' }).click();
  // In React Strict Mode the first popout may close during the extra effect cleanup.
  let popup: Page | undefined;
  await expect
    .poll(async () => {
      for (const candidate of page.context().pages()) {
        if (
          candidate !== page &&
          (await candidate
            .locator('.monaco-editor')
            .isVisible()
            .catch(() => false))
        ) {
          popup = candidate;
          return true;
        }
      }
      return false;
    })
    .toBe(true);
  await popup!.close();
  await expect(page.locator('.monaco-editor').filter({ hasText: /preview.*42/ })).toBeVisible();
});

test('boots a project and its modules on a Wokwi ESP32-S3 with a wired LED', async ({
  page,
}, testInfo) => {
  test.skip(!process.env.JACLY_WOKWI_LIVE, 'Requires the live Wokwi embed');
  test.setTimeout(120_000);
  const wokwiBuildRequests: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.origin === 'https://wokwi.com' && url.pathname === '/build') {
      wokwiBuildRequests.push(request.method());
    }
  });
  const protocolResponses: string[] = [];
  await page.exposeFunction('recordWokwiResponse', (command: string) => {
    protocolResponses.push(command);
  });
  await page.addInitScript(() => {
    if (window !== window.top) return;
    window.addEventListener('message', (event) => {
      if (event.origin !== 'https://wokwi.com' || !(event.data?.port instanceof MessagePort))
        return;
      event.data.port.addEventListener('message', (response: MessageEvent) => {
        if (response.data?.type === 'response') {
          const record = Reflect.get(window, 'recordWokwiResponse');
          void record(response.data.command);
        }
      });
    });
  });
  await serveTemplate(page);
  await page.goto('/project/new?type=jacly', { waitUntil: 'domcontentloaded' });
  await page.getByPlaceholder(/my awesome project/i).fill('Simulator flash smoke');
  await page.getByRole('button', { name: new RegExp(templateId) }).click();
  await page.getByRole('button', { name: /create project/i }).click();
  await expect(page.locator('.blocklyMainBackground')).toBeVisible();

  await page.evaluate(async () => {
    const fs = window.fsp!;
    const root = `/${location.pathname.split('/').at(-1)}`;
    await fs.mkdir(`${root}/build`, { recursive: true });
    const pkg = JSON.parse(await fs.readFile(`${root}/package.json`, 'utf8'));
    // Blockly can regenerate build/index.js while the editor opens.
    pkg.main = './build/boot.js';
    pkg.files = ['build'];
    await fs.writeFile(`${root}/package.json`, JSON.stringify(pkg));
    await fs.writeFile(
      `${root}/build/boot.js`,
      `import * as gpio from "gpio";
import { marker } from "./helper.js";
gpio.pinMode(4, gpio.PinMode.OUTPUT);
let level = 0;
setInterval(() => {
  level = 1 - level;
  gpio.write(4, level);
  console.log(marker + level);
}, 250);`,
    );
    await fs.writeFile(`${root}/build/helper.js`, 'export const marker = "preloaded-gpio:";');
    await fs.writeFile(
      `${root}/diagram.json`,
      JSON.stringify({
        version: 1,
        editor: 'wokwi',
        parts: [
          { type: 'board-esp32-s3-devkitc-1', id: 'esp', top: 0, left: 0 },
          { type: 'wokwi-led', id: 'led', top: -20, left: 180, attrs: { color: 'red' } },
        ],
        connections: [
          ['esp:TX', '$serialMonitor:RX', '', []],
          ['esp:RX', '$serialMonitor:TX', '', []],
          ['esp:4', 'led:A', 'green', []],
          ['esp:GND.1', 'led:C', 'black', []],
        ],
        dependencies: {},
        serialMonitor: { collapse: true },
      }),
    );
  });

  await page.locator('header').getByRole('combobox').click();
  await page.getByRole('option', { name: 'Wokwi Simulator' }).press('Enter');
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  const embed = page.locator('#wokwi-embed');
  const booting = page.getByRole('status').filter({ hasText: 'Booting Jaculus' });
  await expect(embed).toBeVisible();
  await expect(booting).toBeVisible({ timeout: 30_000 });
  await expect(embed).toHaveAttribute('aria-busy', 'true');
  const bootScreenshot = testInfo.outputPath('simulator-booting.png');
  await page.screenshot({ path: bootScreenshot });
  await testInfo.attach('simulator-booting', {
    path: bootScreenshot,
    contentType: 'image/png',
  });
  await expect(page.getByText('preloaded-gpio:1', { exact: true }).first()).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByText('preloaded-gpio:0', { exact: true }).first()).toBeVisible();
  await expect(booting).toBeHidden();
  await expect(embed).toHaveAttribute('aria-busy', 'false');

  const simulator = page.frameLocator('#wokwi-embed');

  await page.evaluate(async () => {
    const root = `/${location.pathname.split('/').at(-1)}`;
    await window.fsp!.writeFile(
      `${root}/build/helper.js`,
      'export const marker = "preloaded-toolbar:";',
    );
  });
  await page.getByRole('button', { name: 'Run simulator' }).click();
  await expect(booting).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('preloaded-toolbar:1', { exact: true }).first()).toBeVisible({
    timeout: 60_000,
  });
  await expect(booting).toBeHidden();

  const responsesFor = (command: string) =>
    protocolResponses.filter((response) => response === command).length;
  await expect.poll(() => responsesFor('sim:start')).toBe(2);
  const uploads = responsesFor('file:upload');
  await page.getByRole('button', { name: 'Run simulator' }).click();
  await expect.poll(() => responsesFor('sim:start'), { timeout: 30_000 }).toBe(3);
  expect(responsesFor('file:upload')).toBe(uploads);
  await expect(simulator.getByRole('dialog', { name: 'Build failed!' })).toBeHidden();
  expect(wokwiBuildRequests).toEqual([]);
});
