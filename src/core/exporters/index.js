'use strict';

const vscode = require('vscode');
const path = require('path');
const claude = require('./claude');
const copilot = require('./copilot');
const codex = require('./codex');

const all = { claude, copilot, codex };

/** Compute compatibility warnings for an agent on a given harness. */
function compatibility(agent, targetId) {
  const warnings = [];
  const push = (m) => warnings.push(m);
  if (targetId === 'codex') {
    codex.exportOne(agent, [agent], { push });
  } else if (targetId === 'claude') {
    // claude supports everything except mcpServers overrides are allowed, fine
  } else if (targetId === 'copilot') {
    if (agent.background) { push(`[${agent.name}] Copilot has no background sub-agents; field ignored`); }
    if (agent.maxTurns && agent.maxTurns !== 30) { push(`[${agent.name}] Copilot has no maxTurns field; ignored`); }
  }
  return warnings;
}

async function exportAll(agents, targetIds) {
  const root = vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders[0];
  if (!root) {
    vscode.window.showErrorMessage('AgnoOrc: open a folder first');
    return { files: 0, warnings: 0 };
  }
  const warnings = [];
  let files = 0;

  for (const targetId of targetIds) {
    const exporter = all[targetId];
    if (!exporter) { continue; }
    const dirUri = vscode.Uri.file(path.join(root.uri.fsPath, exporter.dir));
    await vscode.workspace.fs.createDirectory(dirUri);
    for (const agent of agents) {
      if (agent.disabled) { continue; }
      const content = exporter.exportOne(agent, agents, { push: (m) => warnings.push(m) });
      const fileUri = vscode.Uri.file(path.join(dirUri.fsPath, agent.name + exporter.extension));
      await vscode.workspace.fs.writeFile(fileUri, Buffer.from(content, 'utf8'));
      files++;
    }
  }

  for (const w of warnings) {
    vscode.window.showWarningMessage('AgnoOrc: ' + w);
  }
  return { files, warnings: warnings.length };
}

module.exports = { all, exportAll, compatibility };
