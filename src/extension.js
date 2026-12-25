'use strict';

const vscode = require('vscode');
const { AgnoOrcProvider } = require('./ui/provider');
const AgentStore = require('./core/agentStore');
const exporters = require('./core/exporters');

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
