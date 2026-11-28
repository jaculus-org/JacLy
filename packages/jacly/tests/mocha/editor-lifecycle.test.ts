import { execFileSync } from 'node:child_process';
import * as chai from 'chai';
import 'mocha';
import { loadBlocklyMessages } from '../../src/editor/hooks/use-blockly-messages';
import { JaclyEngine } from '../../src/engine/engine';

const expect = chai.expect;

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

class FakeWorkspace {
  listeners: Array<(event: unknown) => void> = [];
  removedListeners: Array<(event: unknown) => void> = [];
  updateToolboxCalls = 0;

  addChangeListener(listener: (event: unknown) => void) {
    this.listeners.push(listener);
  }

  removeChangeListener(listener: (event: unknown) => void) {
    this.removedListeners.push(listener);
    this.listeners = this.listeners.filter((item) => item !== listener);
  }

  registerButtonCallback() {}

  getBlocksByType() {
    return [];
  }

  getBlockById() {
    return null;
  }

  getAllBlocks() {
    return [];
  }

  getToolbox() {
    return null;
  }

  updateToolbox() {
    this.updateToolboxCalls += 1;
  }
}

describe('loadBlocklyMessages', () => {
  it('loads both locales after Monaco installs its AMD loader', function () {
    this.timeout(15_000);
    execFileSync(
      process.execPath,
      [
        '--import',
        'tsx',
        '--input-type=module',
        '-e',
        `
          import { strict as assert } from 'node:assert';
          import { loadBlocklyMessages } from './src/editor/hooks/use-blockly-messages.ts';
          globalThis.define = Object.assign(() => {}, { amd: {} });
          for (const [locale, label] of [['cs', 'Smazat %1 bloků'], ['en', 'Delete %1 Blocks']]) {
            let applied = false;
            await loadBlocklyMessages(locale, (messages) => {
              assert.equal(messages.DELETE_X_BLOCKS, label);
              applied = true;
            }, { onError: (error) => { throw error; } });
            assert.equal(applied, true);
          }
        `,
      ],
      { cwd: new URL('../../', import.meta.url), timeout: 10_000, stdio: 'pipe' },
    );
  });

  it('falls back to English when the requested locale has missing menu labels', async () => {
    const applied: Array<Record<string, string>> = [];
    const english = { DELETE_BLOCK: 'Delete Block', DELETE_X_BLOCKS: 'Delete %1 Blocks' };

    await loadBlocklyMessages('cs', (messages) => applied.push(messages), {
      getLoader: (locale) => async () => ({ default: locale === 'cs' ? {} : english }),
      onWarn: () => {},
    });

    expect(applied).to.deep.equal([english]);
  });

  it('reports invalid fallback messages without marking them loaded', async () => {
    const applied: Array<Record<string, string>> = [];
    const errors: unknown[] = [];

    await loadBlocklyMessages('cs', (messages) => applied.push(messages), {
      getLoader: () => async () => ({ default: {} }),
      onWarn: () => {},
      onError: (error) => errors.push(error),
    });

    expect(applied).to.deep.equal([]);
    expect(errors).to.have.length(1);
    expect(errors[0]).to.be.instanceOf(Error);
  });

  it('ignores stale in-flight locale loads', async () => {
    const first = createDeferred<{ default: Record<string, string> }>();
    const second = createDeferred<{ default: Record<string, string> }>();
    const applied: Array<{ locale: string; messages: Record<string, string> }> = [];

    let firstActive = true;

    const firstLoad = loadBlocklyMessages(
      'cs',
      (messages, loadedLocale) => {
        applied.push({ locale: loadedLocale, messages });
      },
      {
        getLoader: () => () => first.promise,
        isCurrent: () => firstActive,
      },
    );

    const secondLoad = loadBlocklyMessages(
      'en',
      (messages, loadedLocale) => {
        applied.push({ locale: loadedLocale, messages });
      },
      {
        getLoader: () => () => second.promise,
      },
    );

    firstActive = false;
    const messages = {
      BLOCK: 'new',
      DELETE_BLOCK: 'Delete Block',
      DELETE_X_BLOCKS: 'Delete %1 Blocks',
    };
    second.resolve({ default: messages });
    await secondLoad;

    first.resolve({ default: { BLOCK: 'old' } });
    await firstLoad;

    expect(applied).to.deep.equal([{ locale: 'en', messages }]);
  });
});

describe('JaclyEngine workspace lifecycle', () => {
  it('removes engine listeners when detaching a workspace', () => {
    const engine = new JaclyEngine();
    const workspace = new FakeWorkspace();

    engine.attachToWorkspace(workspace as any);
    expect(workspace.listeners).to.have.length(3);

    engine.detachFromWorkspace(workspace as any);

    expect(workspace.listeners).to.have.length(0);
    expect(workspace.removedListeners).to.have.length(3);
  });

  it('reattaches engine listeners on reload without accumulating them', () => {
    const engine = new JaclyEngine();
    const workspace = new FakeWorkspace();

    engine.attachToWorkspace(workspace as any);
    expect(workspace.listeners).to.have.length(3);

    engine.reloadBlockData({ blockFiles: {} } as any);

    expect(workspace.listeners).to.have.length(3);
    expect(workspace.removedListeners).to.have.length(3);
    expect(workspace.updateToolboxCalls).to.equal(1);
  });
});
