'use strict';
// Removed lines are drawn as rows inside the editor with the `editorInsets` proposed API, but the rows live in a
// tiny webview: the text keeps its own leading whitespace and the font/tab-size of the editor, so each row lines
// up with the code exactly — no prefix, no indent, no padding, no border (GitHub's deleted lines).

const vscode = require('vscode');

const MAX_ROWS = 40;

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const THEME_REMOVED_BG = 'var(--vscode-inlineGitDiff-removedLineBackground, rgba(248,81,73,.1))';

function rowsHtml(lines, tabSize, background) {
  const rows = [];
  for (const l of lines.slice(0, MAX_ROWS)) rows.push(`<div class="l">${escapeHtml(l) || ' '}</div>`);
  if (lines.length > MAX_ROWS) {
    rows.push(`<div class="l more">… ${lines.length - MAX_ROWS} more removed line(s)</div>`);
  }
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">
<style>
html,body{margin:0;padding:0;height:100%;overflow:hidden;background:var(--vscode-editor-background);}
body{font-family:var(--vscode-editor-font-family,monospace);font-size:var(--vscode-editor-font-size,14px);font-weight:var(--vscode-editor-font-weight,normal);color:var(--vscode-editor-foreground);}
.w{display:flex;flex-direction:column;height:100%;}
.l{flex:1 1 0;min-height:0;display:flex;align-items:center;white-space:pre;overflow:hidden;
   tab-size:${tabSize};background:${background || THEME_REMOVED_BG};}
.more{opacity:.7;font-style:italic;padding-left:1em;}
</style></head><body><div class="w">${rows.join('')}</div></body></html>`;
}

/** Where the rows of a block go: right above its first new line (or where the deleted lines were). */
function rowsAfter(block, lineCount) {
  const after = block.newStart - 1;
  if (after < 0) return -1;
  return Math.min(after, lineCount - 1);
}

class RowRenderer {
  constructor(log, enabled = true) {
    this.log = log;
    // The proposal is only there when the build asks for it, the editor ships it and it was granted
    // (argv.json + restart). The VS Code build passes `false` and never touches the API.
    this.available = enabled && typeof vscode.window.createWebviewTextEditorInset === 'function';
    /** @type {Map<string, {sig: string, insets: any[]}>} keyed by document uri */
    this.state = new Map();
  }

  /**
   * Make the rows of `editor` match `blocks`. Only rebuilds when the blocks or the color actually changed.
   * @param {string} [background] an explicit CSS color, or empty to use the theme's removed-line color
   */
  sync(editor, blocks, tabSize, background) {
    const uri = editor.document.uri.toString();
    const lineCount = editor.document.lineCount;
    const wanted = blocks.map((b) => ({ after: rowsAfter(b, lineCount), lines: b.oldLines }));
    const sig = JSON.stringify({ wanted, background: background || '' });

    const cur = this.state.get(uri);
    if (cur && cur.sig === sig) return;
    if (cur) this.clear(uri);
    if (!this.available || !wanted.length) return;

    const insets = [];
    for (const w of wanted) {
      try {
        const inset = vscode.window.createWebviewTextEditorInset(editor, w.after, w.lines.length, {
          enableScripts: false,
        });
        inset.webview.html = rowsHtml(w.lines, tabSize, background);
        insets.push(inset);
      } catch (err) {
        this.log(err);
        if (/proposed|CANNOT use/i.test(String(err && err.message))) {
          this.available = false;
          this.disposeAll(insets);
          insets.length = 0;
          break;
        }
      }
    }
    this.state.set(uri, { sig, insets });
  }

  disposeAll(list) {
    for (const i of list) {
      try {
        i.dispose();
      } catch {
        /* already gone */
      }
    }
  }

  clear(uri) {
    const cur = this.state.get(uri);
    if (!cur) return;
    this.state.delete(uri);
    this.disposeAll(cur.insets);
  }

  /** Drop rows for documents that are no longer open. */
  keepOnly(uris) {
    for (const uri of [...this.state.keys()]) {
      if (!uris.includes(uri)) this.clear(uri);
    }
  }

  dispose() {
    for (const uri of [...this.state.keys()]) this.clear(uri);
  }
}

module.exports = { RowRenderer, rowsHtml, MAX_ROWS };
