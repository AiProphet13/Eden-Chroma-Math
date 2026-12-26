(function (global) {
  'use strict';
  function uniq(values) { return Array.from(new Set((Array.isArray(values) ? values : []).map(String))).sort(); }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function BrowserUltraRack(options) {
    options = options || {};
    this.id = String(options.id || 'ultra-rack');
    this._units = new Map();
    this._order = [];
  }
  BrowserUltraRack.prototype.install = function (input) {
    if (!input || !input.id) throw new TypeError('unit.id is required');
    var id = String(input.id);
    if (this._units.has(id)) throw new Error('duplicate unit: ' + id);
    var kind = input.kind === 'rack' ? 'rack' : 'module';
    if (kind === 'rack' && !(input.childRack instanceof BrowserUltraRack)) throw new TypeError('rack unit requires childRack');
    this._units.set(id, {
      id: id,
      kind: kind,
      name: String(input.name || id),
      version: String(input.version || '0.0.0'),
      provides: uniq(input.provides),
      requires: uniq(input.requires),
      commands: input.commands || {},
      childRack: input.childRack || null,
      enabled: input.enabled !== false,
      metadata: clone(input.metadata || {})
    });
    this._order.push(id);
    return this.get(id);
  };
  BrowserUltraRack.prototype.mount = function (id, childRack, options) {
    options = options || {};
    return this.install({ id: id, kind: 'rack', childRack: childRack, name: options.name || id, provides: options.provides || [] });
  };
  BrowserUltraRack.prototype.get = function (id) {
    var unit = this._units.get(id);
    if (!unit) return null;
    return { id: unit.id, kind: unit.kind, name: unit.name, version: unit.version, enabled: unit.enabled, provides: unit.provides.slice(), requires: unit.requires.slice(), childCount: unit.kind === 'rack' ? unit.childRack.list().length : 0 };
  };
  BrowserUltraRack.prototype.list = function () { var self = this; return this._order.map(function (id) { return self.get(id); }); };
  BrowserUltraRack.prototype.flatten = function (prefix) {
    prefix = prefix || this.id;
    var rows = [];
    for (var i = 0; i < this._order.length; i++) {
      var id = this._order[i], unit = this._units.get(id), path = prefix + '/' + id;
      rows.push(Object.assign(this.get(id), { logicalPath: path }));
      if (unit.kind === 'rack') rows = rows.concat(unit.childRack.flatten(path));
    }
    return rows;
  };
  BrowserUltraRack.prototype.enable = function (id) { var unit = this._units.get(id); if (!unit) return false; unit.enabled = true; return true; };
  BrowserUltraRack.prototype.disable = function (id) { var unit = this._units.get(id); if (!unit) return false; unit.enabled = false; return true; };
  BrowserUltraRack.prototype.routeCommand = function (command, payload) {
    command = String(command || '');
    var split = command.indexOf('::');
    if (split > 0) {
      var rackId = command.slice(0, split), childCommand = command.slice(split + 2), rackUnit = this._units.get(rackId);
      if (rackUnit && rackUnit.kind === 'rack' && rackUnit.enabled) return rackUnit.childRack.routeCommand(childCommand, payload);
    }
    for (var i = 0; i < this._order.length; i++) {
      var id = this._order[i], unit = this._units.get(id);
      if (unit.enabled && typeof unit.commands[command] === 'function') return { handled: true, unit: id, result: unit.commands[command](payload) };
    }
    return { handled: false };
  };
  BrowserUltraRack.prototype.manifest = function () { var self = this; return { schema: 'ultra-light-rack-browser-manifest-v1', id: this.id, units: this._order.map(function (id) { return self.get(id); }) }; };
  BrowserUltraRack.prototype.check = function () {
    var failures = [];
    if (this._order.length !== new Set(this._order).size) failures.push('duplicate-order-id');
    for (var i = 0; i < this._order.length; i++) if (!this._units.has(this._order[i])) failures.push('missing:' + this._order[i]);
    return { verdict: failures.length ? 'FAIL' : 'PASS', failures: failures };
  };
  global.UltraLightRack = { version: '0.1.0', UltraRack: BrowserUltraRack };
})(typeof globalThis !== 'undefined' ? globalThis : window);
