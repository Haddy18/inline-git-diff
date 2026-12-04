'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { diffLines } = require('../src/diff');

test('no changes', () => {
  assert.deepStrictEqual(diffLines(['a', 'b'], ['a', 'b']), []);
});

test('pure insertion in the middle', () => {
  const blocks = diffLines(['a', 'b'], ['a', 'x', 'y', 'b']);
  assert.deepStrictEqual(blocks, [{ newStart: 1, newCount: 2, oldLines: [] }]);
});

test('pure deletion in the middle', () => {
  const blocks = diffLines(['a', 'x', 'y', 'b'], ['a', 'b']);
  assert.deepStrictEqual(blocks, [{ newStart: 1, newCount: 0, oldLines: ['x', 'y'] }]);
});

test('replacement keeps the old lines of that spot', () => {
  const blocks = diffLines(['a', 'old', 'b'], ['a', 'new', 'b']);
  assert.strictEqual(blocks.length, 1);
  assert.strictEqual(blocks[0].newStart, 1);
  assert.strictEqual(blocks[0].newCount, 1);
  assert.deepStrictEqual(blocks[0].oldLines, ['old']);
});

test('two separate hunks', () => {
  const blocks = diffLines(['a', 'b', 'c', 'd', 'e'], ['a', 'B', 'c', 'D', 'e']);
  assert.deepStrictEqual(
    blocks.map((b) => b.newStart),
    [1, 3]
  );
});

test('deletion at the top of the file', () => {
  const blocks = diffLines(['x', 'a'], ['a']);
  assert.deepStrictEqual(blocks, [{ newStart: 0, newCount: 0, oldLines: ['x'] }]);
});

test('insertion at the end of the file', () => {
  const blocks = diffLines(['a'], ['a', 'b', 'c']);
  assert.deepStrictEqual(blocks, [{ newStart: 1, newCount: 2, oldLines: [] }]);
});
