'use strict';
// Line diff without dependencies: trims the common prefix/suffix and runs an LCS on what is left.
// Returns change blocks: { newStart, newCount, oldLines } — newStart is a 0-based line index in the
// document, oldLines are the base lines that disappeared at that spot (empty for a pure insertion).

const MAX_CELLS = 4_000_000; // beyond this the middle of the file is reported as one replaced block

function diffLines(base, doc) {
  const a = base;
  const b = doc;
  let pre = 0;
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
  let suf = 0;
  while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;

  const am = a.slice(pre, a.length - suf);
  const bm = b.slice(pre, b.length - suf);
  if (!am.length && !bm.length) return [];

  if (!am.length || !bm.length || am.length * bm.length > MAX_CELLS) {
    return [{ newStart: pre, newCount: bm.length, oldLines: am }];
  }

  const n = am.length;
  const m = bm.length;
  const w = m + 1;
  const dp = new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i * w + j] =
        am[i] === bm[j] ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
    }
  }

  const blocks = [];
  let cur = null;
  const flush = () => {
    if (cur) blocks.push(cur);
    cur = null;
  };
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && am[i] === bm[j]) {
      flush();
      i++;
      j++;
      continue;
    }
    if (!cur) cur = { newStart: pre + j, newCount: 0, oldLines: [] };
    // prefer keeping LCS progress: insert (advance j) when it does not lose matches
    if (j < m && (i >= n || dp[i * w + j + 1] >= dp[(i + 1) * w + j])) {
      j++;
      cur.newCount++;
    } else {
      cur.oldLines.push(am[i]);
      i++;
    }
  }
  flush();
  return blocks;
}

module.exports = { diffLines };
