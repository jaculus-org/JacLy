import 'blockly/blocks';
import * as Blockly from 'blockly/core';
import { javascriptGenerator } from 'blockly/javascript';
import * as en from 'blockly/msg/en';
import { expect } from 'chai';
import '../../src/blocks/built-ins/blockly-overrides/procedures';

describe('async procedure generation', () => {
  it('preserves parameters and arguments with Blockly variable models', () => {
    Blockly.setLocale(en);
    const workspace = new Blockly.Workspace();
    try {
      const xml = Blockly.utils.xml.textToDom(`
        <xml xmlns="https://developers.google.com/blockly/xml">
          <block type="procedures_defnoreturn">
            <mutation><arg name="value" varid="value-id"></arg></mutation>
            <field name="NAME">recordValue</field>
          </block>
          <block type="procedures_callnoreturn">
            <mutation name="recordValue"><arg name="value"></arg></mutation>
            <value name="ARG0">
              <block type="math_number"><field name="NUM">42</field></block>
            </value>
          </block>
        </xml>
      `);
      Blockly.Xml.domToWorkspace(xml, workspace);

      const code = javascriptGenerator.workspaceToCode(workspace);
      expect(code).to.include('async function recordValue(value)');
      expect(code).to.include('await recordValue(42);');
    } finally {
      workspace.dispose();
    }
  });
});
