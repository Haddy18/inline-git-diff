'use strict';
// Reads the base version of a file straight from git. Nothing is sent anywhere: only `git` runs, locally.

const path = require('path');
const { execFileSync } = require('child_process');

function git(args, cwd) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
}

/**
 * @returns {{root: string, rel: string} | null}
 */
function locate(fsPath) {
  try {
    const root = git(['rev-parse', '--show-toplevel'], path.dirname(fsPath)).trim();
    if (!root) return null;
    return { root, rel: path.relative(root, fsPath).split(path.sep).join('/') };
  } catch {
    return null; // not a git repository
  }
}

/**
 * @param {string} fsPath
 * @param {'head'|'index'|'upstream'} mode
 * @returns {string | null} the base content, or null when the file does not exist on the base side
 */
function baseText(fsPath, mode) {
  const loc = locate(fsPath);
  if (!loc) return null;
  let ref = 'HEAD';
  try {
    if (mode === 'index') ref = ':';
    else if (mode === 'upstream') ref = git(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'], loc.root).trim();
    if (!ref) return null;
    return git(['show', `${ref}:${loc.rel}`], loc.root);
  } catch {
    return null; // untracked file, no commit yet, no upstream...
  }
}

module.exports = { baseText, locate };
