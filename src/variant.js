'use strict';
// Which flavour of the extension is running. `node build.js` writes this file again inside each build:
//   - "antigravity": full feature set, it declares the `editorInsets` proposed API (red rows).
//   - "vscode":      no proposed API at all, because VS Code stable refuses to activate an extension that
//                    declares a proposal it does not know. Only the green lines are painted there.
// The copy committed here is the Antigravity one, so running the sources directly has every feature.

module.exports = { variant: 'antigravity', insets: true };
