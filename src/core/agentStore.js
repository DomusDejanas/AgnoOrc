'use strict';

const vscode = require('vscode');
const path = require('path');

/**
 * Persists agent definitions in `.agnoorc/agents.json` inside the workspace,
 * so they are versionable in Git and shareable with the team.
 */
class AgentStore {
  constructor() {
    this._uri = null;
  }

  fileUri() {
    if (this._uri) { return this._uri; }
    const root = vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders[0];
    this._uri = vscode.Uri.file(path.join(root ? root.uri.fsPath : '', '.agnoorc', 'agents.json'));
    return this._uri;
  }

  async load() {
    try {
      const doc = await vscode.workspace.openTextDocument(this.fileUri());
      const raw = JSON.parse(doc.getText());
      return Array.isArray(raw.agents) ? raw.agents : [];
    } catch (e) {
      return [];
    }
  }

  async save(agents) {
    await vscode.workspace.fs.createDirectory(vscode.Uri.file(path.dirname(this.fileUri().fsPath)));
    const content = JSON.stringify({ agents }, null, 2);
    await vscode.workspace.fs.writeFile(this.fileUri(), Buffer.from(content, 'utf8'));
  }
}

module.exports = AgentStore;
