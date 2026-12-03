import * as Blockly from 'blockly';
import { javascriptGenerator } from 'blockly/javascript';
import { expect } from 'chai';
import 'mocha';
import { collectImports } from '../../src/codegen/imports/collect-workspace-imports';
import { createEngineState } from '../../src/engine/engine-state';

const i2cImport = 'import { I2C1, I2C2 } from "i2c";';
const robotImport = 'import { createRobutek } from "robutek";';

// Real Blockly connections distinguish enclosing blocks from preceding statements.
Blockly.defineBlocksWithJsonArray([
  {
    type: 'imports_test_i2c',
    message0: 'create I2C',
    previousStatement: null,
    nextStatement: null,
  },
  {
    type: 'imports_test_robot',
    message0: 'create robot',
    previousStatement: null,
    nextStatement: null,
  },
  {
    type: 'imports_test_parent',
    message0: 'run %1',
    args0: [{ type: 'input_statement', name: 'BODY' }],
  },
]);
javascriptGenerator.forBlock.imports_test_i2c = () => 'createI2C();\n';
javascriptGenerator.forBlock.imports_test_robot = () => 'createRobutek();\n';
javascriptGenerator.forBlock.imports_test_parent = (block, generator) =>
  generator.statementToCode(block, 'BODY');

describe('collectImports', () => {
  let workspace: Blockly.Workspace;
  let state: ReturnType<typeof createEngineState>;

  beforeEach(() => {
    workspace = new Blockly.Workspace();
    state = createEngineState();
    state.blockImports.set('imports_test_i2c', new Set([i2cImport]));
    state.blockImports.set('imports_test_robot', new Set([robotImport]));
  });

  afterEach(() => workspace.dispose());

  function imports() {
    return collectImports(state, workspace as unknown as Blockly.WorkspaceSvg);
  }

  it('removes imports when a block is disabled and restores them when re-enabled', () => {
    const block = workspace.newBlock('imports_test_i2c');
    expect(imports()).to.deep.equal([i2cImport]);

    block.setDisabledReason(true, 'MANUALLY_DISABLED');
    expect(javascriptGenerator.workspaceToCode(workspace)).to.equal('');
    expect(imports()).to.deep.equal([]);

    block.setDisabledReason(false, 'MANUALLY_DISABLED');
    expect(imports()).to.deep.equal([i2cImport]);
  });

  it('omits imports from blocks disabled by workspace rules', () => {
    const block = workspace.newBlock('imports_test_i2c');
    block.setDisabledReason(true, 'outside_entry');

    expect(imports()).to.deep.equal([]);
  });

  it('omits imports from statements enclosed by a disabled parent', () => {
    const parent = workspace.newBlock('imports_test_parent');
    const child = workspace.newBlock('imports_test_i2c');
    parent.getInput('BODY')!.connection!.connect(child.previousConnection!);
    parent.setDisabledReason(true, 'MANUALLY_DISABLED');

    expect(javascriptGenerator.workspaceToCode(workspace)).to.equal('');
    expect(imports()).to.deep.equal([]);

    parent.setDisabledReason(false, 'MANUALLY_DISABLED');
    expect(imports()).to.deep.equal([i2cImport]);
  });

  it('keeps imports for active statements following a disabled block', () => {
    const disabled = workspace.newBlock('imports_test_i2c');
    const active = workspace.newBlock('imports_test_robot');
    disabled.nextConnection!.connect(active.previousConnection!);
    disabled.setDisabledReason(true, 'MANUALLY_DISABLED');

    expect(javascriptGenerator.workspaceToCode(workspace)).to.contain('createRobutek();');
    expect(imports()).to.deep.equal([robotImport]);
  });

  it('keeps a shared import if another block using it is enabled', () => {
    const disabled = workspace.newBlock('imports_test_i2c');
    workspace.newBlock('imports_test_i2c');
    disabled.setDisabledReason(true, 'MANUALLY_DISABLED');

    expect(imports()).to.deep.equal([i2cImport]);
  });

  it('does not add conflicting I2C imports from a disabled constructor', () => {
    const disabled = workspace.newBlock('imports_test_i2c');
    workspace.newBlock('imports_test_robot');
    state.blockImports.get('imports_test_robot')!.add('import { I2C1 } from "i2c";');
    disabled.setDisabledReason(true, 'MANUALLY_DISABLED');

    expect(imports()).to.deep.equal([robotImport, 'import { I2C1 } from "i2c";']);
  });
});
