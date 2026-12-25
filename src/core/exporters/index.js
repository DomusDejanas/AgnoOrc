'use strict';

const vscode = require('vscode');
const path = require('path');
const claude = require('./claude');
const copilot = require('./copilot');
const codex = require('./codex');
const { compatibility } = require('../compatibility');
const { validateAgent } = require('../schema');

const all = { claude, copilot, codex };

async function exportAll(agents, targetIds) {
  const root = vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders[0];
  if (!root) {
    vscode.window.showErrorMessage('AgnoOrc: open a folder first');
    return { files: 0, warnings: 0 };
  }
  const warnings = [];
  // Validate before writing anything: agent.name is used as the export file
  // name, so invalid definitions must never reach the filesystem.
  const validAgents = [];
  const skipped = [];
  for (const agent of agents) {
    const errors = validateAgent(agent, agents);
    if (errors.length > 0) {
      skipped.push({ agent, errors });
    } else {
      validAgents.push(agent);
    }
  }
  let files = 0;

  for (const targetId of targetIds) {
    const exporter = all[targetId];
    if (!exporter) { continue; }
    const dirUri = vscode.Uri.file(path.join(root.uri.fsPath, exporter.dir));
    await vscode.workspace.fs.createDirectory(dirUri);
    for (const agent of validAgents) {
      warnings.push(...compatibility(agent, targetId));
      const content = exporter.exportOne(agent, agents);
      const fileUri = vscode.Uri.file(path.join(dirUri.fsPath, agent.name + exporter.extension));
      await vscode.workspace.fs.writeFile(fileUri, Buffer.from(content, 'utf8'));
      files++;
    }
  }

  for (const { agent, errors } of skipped) {
    vscode.window.showErrorMessage(`AgnoOrc: "${agent.name || agent.id}" not exported — ${errors.join(' | ')}`);
  }
  for (const w of warnings) {
    vscode.window.showWarningMessage('AgnoOrc: ' + w);
  }
  return { files, warnings: warnings.length, skipped: skipped.length };
}

module.exports = { all, exportAll, compatibility };
