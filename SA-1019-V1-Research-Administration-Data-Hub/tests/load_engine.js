/** Load the built Engine.gs into a sandbox, the way Apps Script loads it, and return the Engine object. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

module.exports = function loadEngine() {
  const file = path.join(__dirname, '..', 'dist', 'google', 'Engine.gs');
  const ctx = vm.createContext({ console });
  vm.runInContext(fs.readFileSync(file, 'utf8') + '\n;this.Engine = Engine;', ctx, { filename: 'Engine.gs' });
  return ctx.Engine;
};
