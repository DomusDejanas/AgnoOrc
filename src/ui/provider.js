'use strict';

const vscode = require('vscode');
const { getHtml } = require('./html');
const { validateAgent } = require('../core/schema');
const { listPresets, getPreset, instantiatePreset } = require('../core/presets');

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
          this.postMessage({ type: 'presets', presets: listPresets() });
          break;
        case 'save': {
          const errors = [];
          for (const a of msg.agents) {
            errors.push(...validateAgent(a, msg.agents));
          }
          if (errors.length > 0) {
            vscode.window.showErrorMessage(
              `AgnoOrc: definitions NOT saved — ${errors.length} validation error(s). Details in the AgnoOrc panel.`
            );
            this.postMessage({ type: 'validationErrors', errors });
            break;
          }
          await this._store.save(msg.agents);
          vscode.window.showInformationMessage('AgnoOrc: definitions saved to .agnoorc/agents.json');
          break;
        }
        case 'export':
          const result = await this._exporters.exportAll(msg.agents, msg.targets);
          this.postMessage({ type: 'agents', agents: msg.agents, exportResult: result });
          break;
        case 'instantiatePreset':
          // The webview sends its in-memory agents so unsaved form edits are
          // not lost; the command-palette path loads from the store instead.
          await this.addPreset(msg.presetId, msg.agents);
          break;
      }
    });
  }

  /**
   * Add a preset's agents to the workspace definitions. `baseAgents` is the
   * array to extend (webview state); when omitted, definitions are loaded
   * from the store. Validates the combined result before saving anything.
   */
  async addPreset(presetId, baseAgents) {
    const preset = getPreset(presetId);
    if (!preset) {
      vscode.window.showErrorMessage(`AgnoOrc: unknown preset "${presetId}"`);
      return;
    }
    const base = Array.isArray(baseAgents) ? baseAgents : await this._store.load();
    let next;
    try {
      next = instantiatePreset(preset, base);
    } catch (e) {
      vscode.window.showErrorMessage(`AgnoOrc: preset "${preset.name}" is invalid — ${e.message}`);
      return;
    }
    const errors = [];
    for (const a of next) {
      errors.push(...validateAgent(a, next));
    }
    if (errors.length > 0) {
      vscode.window.showErrorMessage(
        `AgnoOrc: preset NOT added — ${errors.length} validation error(s). Details in the AgnoOrc panel.`
      );
      this.postMessage({ type: 'validationErrors', errors });
      return;
    }
    await this._store.save(next);
    this.postMessage({ type: 'agents', agents: next });
    vscode.window.showInformationMessage(
      `AgnoOrc: added preset "${preset.name}" (${preset.agents.length} agents). Customize them in the panel, then export.`
    );
  }

  /**
   * Command-palette entry point: if the panel is alive, let the webview
   * perform the instantiation (it holds the freshest agent state); otherwise
   * fall back to the store.
   */
  requestAddPreset(presetId) {
    if (this._view) {
      this.postMessage({ type: 'addPreset', presetId });
    } else {
      this.addPreset(presetId);
    }
  }

  postMessage(msg) {
    if (this._view) { this._view.webview.postMessage(msg); }
  }

  focus() {
    if (this._view) { this._view.show(true); }
  }
}

module.exports = { AgnoOrcProvider };
