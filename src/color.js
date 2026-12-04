'use strict';
// The colors the user types in the settings end up inside the webview's CSS, so only plain CSS colors get
// through: anything else (brackets, semicolons, url(), …) is ignored and the theme color is used instead.

// hex, a named color (red, transparent, currentColor, …), rgb()/rgba() or hsl()/hsla(); nothing with
// punctuation that could close the declaration and add another one.
const COLOR = /^(#[0-9a-fA-F]{3,8}|[a-zA-Z]{3,20}|rgba?\([0-9.,\s%]{1,40}\)|hsla?\([0-9.,\sa-z%]{1,40}\))$/;

/** @returns {string} a CSS color, or '' when the value is not one */
function cssColor(value) {
  const v = String(value === undefined || value === null ? '' : value).trim();
  return COLOR.test(v) ? v : '';
}

module.exports = { cssColor };
