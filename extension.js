'use strict';

const vscode = require('vscode');
const { diffLines } = require('./src/diff');
const { baseText } = require('./src/git');
const { RowRenderer } = require('./src/insets');
const { argvPathFor, enableProposedApi } = require('./src/argv');
const variant = require('./src/variant');
const { cssColor } = require('./src/color');

const DEBOUNCE = 220;
const BASE_TTL = 1200;

function log(msg) {
  console.warn('[inline-git-diff]', msg && msg.stack ? msg.stack : msg);
}

function cfg() {
  const c = vscode.workspace.getConfiguration('inlineGitDiff');
  return {
    enabled: c.get('enabled', true),
    base: c.get('base', 'head'),
    maxLines: c.get('maxLines', 20000),
    addedColor: c.get('addedColor', ''),
    removedColor: c.get('removedColor', ''),
  };
}

class Controller {
  constructor(context) {
    this.context = context;
    this.extId = context.extension.id;
    this.renderer = new RowRenderer(log, variant.insets);
    this.cache = new Map(); // "<uri>|<base>" -> {t, text}
    this.timer = null;
    this.enabled = true;
    this.added = null;
    this.addedKey = null;
    this.useAddedColor('');
    this.wire();
    this.ensureProposedApi();
    this.refreshAll();
  }

  wire() {
    const w = vscode.window;
    const ws = vscode.workspace;
    this.context.subscriptions.push(
      w.onDidChangeActiveTextEditor(() => this.refreshAll()),
      w.onDidChangeVisibleTextEditors((editors) => {
        // a document that is no longer shown keeps no rows behind
        this.renderer.keepOnly(editors.map((e) => e.document.uri.toString()));
        this.refreshAll();
      }),
      ws.onDidChangeTextDocument((e) => {
        if (e.document.uri.scheme !== 'file') return;
        this.schedule();
      }),
      ws.onDidSaveTextDocument(() => {
        this.cache.clear();
        this.schedule();
      }),
      ws.onDidCloseTextDocument((doc) => {
        this.renderer.clear(doc.uri.toString());
      }),
      ws.onDidChangeConfiguration((e) => {
        if (!e.affectsConfiguration('inlineGitDiff')) return;
        this.cache.clear();
        this.refreshAll();
      })
    );
  }

  /** The green decoration; `empty` means the theme color, an explicit hex is the user's own choice. */
  useAddedColor(hex) {
    const key = cssColor(hex);
    if (key === this.addedKey) return;
    this.addedKey = key;
    if (this.added) this.added.dispose();
    const background = key || new vscode.ThemeColor('inlineGitDiff.addedLineBackground');
    this.added = vscode.window.createTextEditorDecorationType({
      isWholeLine: true,
      backgroundColor: background,
      overviewRulerColor: background,
      overviewRulerLane: vscode.OverviewRulerLane.Left,
      rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
    });
  }

  ensureProposedApi() {
    // the VS Code build ships without the proposal, so there is nothing to grant there
    if (!variant.insets) return;
    try {
      const { argvPath, changed } = enableProposedApi(argvPathFor(vscode.env.appRoot), this.extId);
      if (!changed) return;
      vscode.window
        .showInformationMessage(
          'Inline Git Diff: enabled, but the red rows need one editor restart. Close the editor completely and open it again.',
          'Close the editor now'
        )
        .then((choice) => {
          if (choice) vscode.commands.executeCommand('workbench.action.quit');
        }, () => {});
      log(`added ${this.extId} to "enable-proposed-api" in ${argvPath}`);
    } catch (err) {
      log(err);
    }
  }

  schedule() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      this.refreshAll();
    }, DEBOUNCE);
  }

  refreshAll() {
    for (const editor of vscode.window.visibleTextEditors) this.refresh(editor);
  }

  clear(editor) {
    if (this.added) editor.setDecorations(this.added, []);
    this.renderer.clear(editor.document.uri.toString());
  }

  baseFor(doc, mode) {
    const key = `${doc.uri.toString()}|${mode}`;
    const now = Date.now();
    const hit = this.cache.get(key);
    if (hit && now - hit.t < BASE_TTL) return hit.text;
    let text = null;
    try {
      text = baseText(doc.uri.fsPath, mode);
    } catch (err) {
      log(err);
    }
    this.cache.set(key, { t: now, text });
    return text;
  }

  refresh(editor) {
    const doc = editor.document;
    const c = cfg();
    this.useAddedColor(c.addedColor);
    if (!doc || doc.uri.scheme !== 'file' || !this.enabled || !c.enabled || doc.lineCount > c.maxLines) {
      return this.clear(editor);
    }
    const base = this.baseFor(doc, c.base);
    if (base === null || base === undefined) return this.clear(editor);

    const docLines = doc.getText().split(/\r?\n/);
    const baseLines = base.split(/\r?\n/);
    let blocks;
    try {
      blocks = diffLines(baseLines, docLines);
    } catch (err) {
      log(err);
      return this.clear(editor);
    }
    if (!blocks.length) return this.clear(editor);

    const added = [];
    const removed = [];
    for (const b of blocks) {
      if (b.newCount > 0) {
        const last = Math.min(b.newStart + b.newCount - 1, doc.lineCount - 1);
        added.push(new vscode.Range(b.newStart, 0, last, doc.lineAt(last).text.length));
      }
      if (b.oldLines.length) removed.push(b);
    }
    editor.setDecorations(this.added, added);
    this.renderer.sync(editor, removed, Number(editor.options.tabSize) || 4, cssColor(c.removedColor));
  }

  toggle() {
    this.enabled = !this.enabled;
    this.refreshAll();
  }

  dispose() {
    if (this.timer) clearTimeout(this.timer);
    if (this.added) this.added.dispose();
    this.added = null;
    this.renderer.dispose();
  }
}

/** @param {import('vscode').ExtensionContext} context */
function activate(context) {
  const controller = new Controller(context);
  context.subscriptions.push(
    { dispose: () => controller.dispose() },
    vscode.commands.registerCommand('inlineGitDiff.refresh', () => {
      controller.cache.clear();
      controller.refreshAll();
    }),
    vscode.commands.registerCommand('inlineGitDiff.toggle', () => controller.toggle()),
    vscode.commands.registerCommand('inlineGitDiff.enableRows', () => {
      if (!variant.insets) {
        vscode.window.showInformationMessage(
          'Inline Git Diff: the red rows need an editor that ships the editorInsets API. Install the "Inline Git Diff for Antigravity" build instead.'
        );
        return;
      }
      controller.ensureProposedApi();
      controller.refreshAll();
    })
  );
  return controller;
}

function deactivate() {}

module.exports = { activate, deactivate };
