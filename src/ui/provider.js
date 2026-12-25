'use strict';

const vscode = require('vscode');
const { getHtml } = require('./html');

class AgnoOrcProvider {
  constructor(store, exporters) {
    this._store = store;
    this._exporters = exporters;
    this._view = null;
  }

  resolveWebviewView(view) {
    this._view = view;
    view.webview.options = { enableScripts: true };
    view.webview.html = getHtml(view.webview);
    view.webview.onDidReceiveMessage(async (msg) => {
      switch (msg.type) {
        case 'ready':
          this.postMessage({ type: 'agents', agents: await this._store.load() });
          break;
        case 'save':
          await this._store.save(msg.agents);
          vscode.window.showInformationMessage('AgnoOrc: definitions saved to .agnoorc/agents.json');
          break;
        case 'export':
          const result = await this._exporters.exportAll(msg.agents, msg.targets);
          this.postMessage({ type: 'agents', agents: msg.agents, exportResult: result });
          break;
      }
    });
  }

  postMessage(msg) {
    if (this._view) { this._view.webview.postMessage(msg); }
  }

  focus() {
    if (this._view) { this._view.show(true); }
  }
}

module.exports = { AgnoOrcProvider };
