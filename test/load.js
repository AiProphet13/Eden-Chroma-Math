// loads the rack and the pure math modules into Node, exactly the bytes the page carries
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
module.exports = (extra = []) => {
  const quiet = { log() {}, warn: console.warn, error: console.error };
  const box = { console: quiet, performance, Set, Map, TextDecoder };
  vm.createContext(box);
  const files = ['vendor/light-rack-v1.0-registry.js', 'vendor/ultra-light-rack-v0.1.0.browser.js', 'src/00-core.js', 'src/20-rule.js', 'src/22-recipe.js', 'src/24-resonance.js', ...extra];
  vm.runInContext(files.map((f) => fs.readFileSync(path.join(root, f), 'utf8')).join('\n;\n') + '\n;globalThis.CM = CM; globalThis.RACK = RACK;', box);
  return box;
};
