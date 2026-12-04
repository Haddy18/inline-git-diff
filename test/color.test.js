'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { cssColor } = require('../src/color');

test('accepts the colors a user may type', () => {
  for (const color of [
    '#0f02',
    '#2ea04326',
    '#FFF',
    'rgba(255,0,0,0.18)',
    'rgb(0,255,0)',
    'hsl(120,50%,50%)',
    'red',
    'transparent',
  ]) {
    assert.strictEqual(cssColor(color), color);
  }
});

test('trims whitespace and treats empty as "use the theme color"', () => {
  assert.strictEqual(cssColor('  #0f0 '), '#0f0');
  assert.strictEqual(cssColor(''), '');
  assert.strictEqual(cssColor(undefined), '');
  assert.strictEqual(cssColor(null), '');
});

test('refuses anything that could break out of the declaration', () => {
  for (const bad of ['red;background:url(http://x)', '#fff}', 'var(--x)', 'url(http://x)', '#ggg', 'a)', '"red"']) {
    assert.strictEqual(cssColor(bad), '');
  }
});
