'use strict';

const vscode = require('vscode');
const { AgnoOrcProvider } = require('./ui/provider');
const AgentStore = require('./core/agentStore');
const exporters = require('./core/exporters');
const { listPresets } = require('./core/presets');

function activate(context) {
  const store = new AgentStore();
  const provider = new AgnoOrcProvider(store, exporters);

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('agnoorc.main', provider, {
      webviewOptions: { retainContextWhenHidden: true },
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('agnoorc.newAgent', () => {
      provider.focus();
      provider.postMessage({ type: 'newAgent' });
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('agnoorc.addPreset', async () => {
      const pick = await vscode.window.showQuickPick(
        listPresets().map(p => ({
          label: p.name,
          description: `${p.agentCount} agents`,
          detail: p.description,
          presetId: p.id,
        })),
        { placeHolder: 'Select an orchestration preset to add to this workspace' }
      );
      if (!pick) { return; }
      provider.focus();
      provider.requestAddPreset(pick.presetId);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('agnoorc.export', async () => {
      const targets = await vscode.window.showQuickPick(
        [
          { label: 'Copilot (.github/agents)', target: 'copilot', picked: true },
          { label: 'Claude Code (.claude/agents)', target: 'claude', picked: true },
          { label: 'Codex (.codex/agents)', target: 'codex', picked: true },
        ],
        { canPickMany: true, placeHolder: 'Select export targets' }
      );
      if (!targets || targets.length === 0) { return; }
      const result = await exporters.exportAll(store.load(), targets.map(t => t.target));
      vscode.window.showInformationMessage(
        `AgnoOrc: exported ${result.files} file(s). Warnings: ${result.warnings || 0}`
      );
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('agnoorc.openDefinitions', async () => {
      const doc = await vscode.workspace.openTextDocument(store.fileUri());
      await vscode.window.showTextDocument(doc);
    })
  );
}

function deactivate() {}

module.exports = { activate, deactivate };
