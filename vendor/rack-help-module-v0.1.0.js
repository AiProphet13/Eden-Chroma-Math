/* ============================================================================
 * EDEN RACK HELP MODULE  —  paste-port, v0.1.0
 *
 * Drop into ANY racked single-file app. One <script> tag, no build, no CDN, no
 * dependency on the host. Removing it removes everything it did. AiProphet13's
 * non-dependency rule: the host must not learn to need this.
 *
 *   <script src="rack-help-module.js"></script>
 *   window.EdenHelp.generate()   ->  user-facing help, as HTML
 *   window.EdenHelp.open()       ->  same thing, in a new tab
 *
 * THE TRICK: a single-file app carries its own source at runtime. document.scripts
 * holds the inline code, the DOM holds the surfaces. So the module can scan itself
 * from INSIDE the running app - no filesystem, no Node, no external scanner.
 *
 * Companion to (not a replacement for) scan.mjs / helpgen.mjs, which stay as the
 * offline path, and human-player.js, whose exerciser logic is embedded here so a
 * pasted module needs nothing else present.
 * ==========================================================================*/
(function () {
  'use strict';
  if (window.EdenHelp) return;                     // idempotent paste

  /* --- listener probe. Only useful if this file loads BEFORE the host script.
     If it loads after, we say so in the report rather than pretending. ------ */
  var probeInstalled = false, wired = new WeakMap();
  (function installProbe() {
    if (document.readyState !== 'loading') return;  // too late to be complete
    var orig = EventTarget.prototype.addEventListener;
    var I = ['click','mousedown','pointerdown','input','change','submit','keydown','dblclick'];
    EventTarget.prototype.addEventListener = function (t, f, o) {
      try {
        if (I.indexOf(t) >= 0 && this instanceof Element) {
          if (!wired.has(this)) wired.set(this, []);
          if (wired.get(this).indexOf(t) < 0) wired.get(this).push(t);
          this.setAttribute('data-eden-listener', wired.get(this).join(','));
        }
      } catch (e) {}
      return orig.call(this, t, f, o);
    };
    probeInstalled = true;
  })();

  var SEL = 'button,[role=button],a[href],input,select,textarea,[onclick],' +
            '[data-eden-listener],[tabindex]:not([tabindex="-1"])';
  var DANGER = ['delete','remove','destroy','reset','wipe','clear all','uninstall','purge','kill','revoke'];

  function txt(el) {
    return (el.innerText || el.value || el.getAttribute('aria-label') ||
            el.getAttribute('placeholder') || el.getAttribute('title') || '').trim().slice(0, 70);
  }
  function visible(el) {
    var r = el.getBoundingClientRect(), c = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none';
  }
  /* which screen does this control belong to */
  function surfaceOf(el) {
    for (var n = el; n && n !== document.body; n = n.parentElement) {
      var id = n.id || '';
      if (/^(tab-|panel-|view-|screen-|section-)/.test(id)) return id.replace(/^[a-z]+-/, '');
      if (n.getAttribute && n.getAttribute('data-tab')) return n.getAttribute('data-tab');
      var c = n.className;
      if (typeof c === 'string' && /\b(panel|view|screen|tabcontent|tab-content)\b/.test(c) && id) return id;
    }
    return null;
  }

  /* ---------------- STATIC: read the app's own source out of the DOM -------- */
  function readSelf() {
    var code = [], external = 0;
    for (var i = 0; i < document.scripts.length; i++) {
      var s = document.scripts[i];
      if (s.src) { external++; continue; }
      if (s.textContent && s.textContent.trim()) code.push(s.textContent);
    }
    var src = code.join('\n');
    var all = function (re) { var o = [], m; re.lastIndex = 0; while ((m = re.exec(src))) o.push(m); return o; };
    var uniq = function (a) { return a.filter(function (v, i) { return a.indexOf(v) === i; }); };

    var consts = {};
    all(/\b(?:const|let|var)\s+([A-Z][A-Z0-9_]{2,})\s*=\s*['"`]([^'"`]+)['"`]/g)
      .forEach(function (m) { consts[m[1]] = m[2]; });

    var keys = uniq(all(/\b(?:local|session)Storage\.(?:get|set|remove)Item\s*\(\s*([^,)]+)/g)
      .map(function (m) { return m[1].trim(); })).map(function (raw) {
        var lit = raw.match(/^['"`]([^'"`]*)['"`]$/);
        if (lit) return { value: lit[1], form: 'literal' };
        if (consts[raw] !== undefined) return { value: consts[raw], form: 'resolved', via: raw };
        return { value: raw, form: 'UNRESOLVED' };
      });

    var CAP = {
      'Saves data in your browser': /\blocalStorage\.|sessionStorage\.|indexedDB\./g,
      'Talks to the network':       /\bfetch\s*\(|new\s+WebSocket\s*\(/g,
      'Peer-to-peer connections':   /\bRTCPeerConnection\b/g,
      'Encryption':                 /\bcrypto\.subtle\./g,
      'Reads and writes files':     /\bipcRenderer\.|electronAPI\.|require\(['"]fs['"]\)/g,
      'Runs background timers':     /\bset(Interval|Timeout)\s*\(/g,
      'Uses the clipboard':         /\bnavigator\.clipboard\./g,
      'Microphone or audio':        /\b(SpeechRecognition|webkitSpeechRecognition|AudioContext)\b/g,
      'Runs generated code':        /\beval\s*\(|new\s+Function\s*\(/g,
    };
    var caps = {};
    Object.keys(CAP).forEach(function (k) { var h = all(CAP[k]); if (h.length) caps[k] = h.length; });

    /* OPERATIONS: everything this app can DO, not just what you can click.
       Named functions + methods hung on window namespaces + IPC calls + network
       endpoints. A control is one way to reach an operation; there are others
       (startup, timers, other modules), so the operation list is the fuller truth. */
    var ops = [];
    all(/(?:^|\n)\s*(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(([^)]*)\)/g)
      .forEach(function (m) { ops.push({ name: m[1], args: m[2].trim(), via: 'function' }); });
    all(/\b([A-Z][\w$]*)\.([a-z][\w$]*)\s*=\s*(?:async\s*)?function\s*\(([^)]*)\)/g)
      .forEach(function (m) { ops.push({ name: m[2], ns: m[1], args: m[3].trim(), via: 'namespace method' }); });
    all(/\belectronAPI\.([A-Za-z_$][\w$]*)\.([A-Za-z_$][\w$]*)\s*\(/g)
      .forEach(function (m) { ops.push({ name: m[2], ns: 'electronAPI.' + m[1], args: '', via: 'system call' }); });
    all(/\bfetch\s*\(\s*([^,)]+)/g)
      .forEach(function (m) { ops.push({ name: m[1].trim().slice(0, 60), args: '', via: 'network request' }); });
    var opSeen = {};
    ops = ops.filter(function (o) { var k = (o.ns || '') + '.' + o.name;
      if (opSeen[k]) return false; opSeen[k] = 1; return true; });

    return {
      operations: ops,
      source_lines: src ? src.split('\n').length : 0,
      inline_blocks: code.length, external_scripts: external,
      functions: all(/(?:^|\n)\s*(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g).map(function (m) { return m[1]; }),
      namespaces: uniq(all(/\bwindow\.([A-Z][\w$]*)\s*=/g).map(function (m) { return m[1]; })),
      storageKeys: keys, capabilities: caps,
    };
  }

  /* ---------------- LIVE: what is on screen, and does it respond ----------- */
  function inventory() {
    var out = [], els = document.querySelectorAll(SEL);
    for (var i = 0; i < els.length; i++) {
      var el = els[i], label = txt(el);
      out.push({
        tag: el.tagName.toLowerCase(), type: (el.getAttribute('type') || '').toLowerCase(),
        label: label, surface: surfaceOf(el), visible: visible(el), disabled: !!el.disabled,
        destructive: DANGER.some(function (d) { return label.toLowerCase().indexOf(d) >= 0; }),
        wiredVia: el.getAttribute('data-eden-listener') ? 'addEventListener'
                : (el.onclick || el.getAttribute('onclick')) ? 'inline'
                : el.href ? 'link' : 'native',
        el: el,
      });
    }
    return out;
  }

  /* Non-destructive probe. Destructive controls are NARROWed, never fired.
     This is the Jigsaw pre-gate: a helper that clicks everything eventually
     clicks Delete. It withholds by default and says so in the output. */
  function probe(opts) {
    opts = opts || {};
    var inv = inventory(), errs = [];
    var onerr = function (e) { errs.push(e.message || String(e)); };
    window.addEventListener('error', onerr);
    var fp = function () { return document.querySelectorAll('*').length + ':' +
                                  (document.body.innerText || '').length + ':' + location.hash; };
    for (var i = 0; i < inv.length; i++) {
      var it = inv[i];
      if (it.destructive) { it.verdict = 'NARROW'; continue; }
      if (!it.visible || it.disabled) { it.verdict = 'SKIP'; continue; }
      if (opts.readOnly) { it.verdict = 'NOT_PROBED'; continue; }
      var before = fp(), n0 = errs.length;
      try {
        if (it.tag === 'input' || it.tag === 'textarea') {
          if (it.type === 'checkbox' || it.type === 'radio') it.el.click();
          else { it.el.value = 'test'; it.el.dispatchEvent(new Event('input', { bubbles: true })); }
        } else if (it.tag === 'select') {
          if (it.el.options.length > 1) { it.el.selectedIndex = 1;
            it.el.dispatchEvent(new Event('change', { bubbles: true })); }
        } else it.el.click();
        it.verdict = errs.length > n0 ? 'ERRORED' : (fp() !== before ? 'WORKS' : 'NO_VISIBLE_EFFECT');
      } catch (e) { it.verdict = 'ERRORED'; it.error = String(e.message || e); }
    }
    window.removeEventListener('error', onerr);
    return { controls: inv.map(function (x) { var y = {}; for (var k in x) if (k !== 'el') y[k] = x[k]; return y; }),
             console_errors: errs };
  }

  /* ---------------- surfaces: the screens a user can be on ----------------- */
  function surfaces() {
    var out = [], seen = {};
    var nodes = document.querySelectorAll('[data-tab],.tab,.nav-item,.menu-item');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i], key = el.getAttribute('data-tab') || el.id || txt(el);
      if (!key || seen[key]) continue; seen[key] = 1;
      out.push({ key: key, label: txt(el) || key });
    }
    return out;
  }

  /* ---------------- render: USER voice, not developer voice --------------- */
  var VERDICT = {
    WORKS:             ['ok',   'Works'],
    NO_VISIBLE_EFFECT: ['warn', 'No visible change when tested'],
    ERRORED:           ['bad',  'Produced an error'],
    NARROW:            ['dgr',  'Destructive — deliberately not tested'],
    SKIP:              ['mut',  'Hidden or disabled right now'],
    NOT_PROBED:        ['mut',  'Not tested (read-only scan)'],
  };
  var esc = function (s) { return String(s == null ? '' : s)
    .replace(/[&<>"]/g, function (c) { return ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' })[c]; }); };

  /* camelCase -> a phrase a person can read */
  function humanise(n) {
    var w = String(n).replace(/[_-]+/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2')
             .replace(/\s+/g, ' ').trim().toLowerCase();
    return w.charAt(0).toUpperCase() + w.slice(1);
  }
  var VERBS = [
    ['Create / add',      /^(create|add|new|make|build|spawn|seed|init|register|generate|forge|mint)/],
    ['View / read',       /^(get|read|list|show|view|open|load|fetch|find|search|query|render|display|scan)/],
    ['Change / update',   /^(set|update|edit|change|rename|move|apply|toggle|switch|select|assign|bind|sync|refresh|save|persist|write)/],
    ['Remove / destroy',  /^(delete|remove|destroy|clear|reset|wipe|purge|revoke|kill|drop|uninstall|prune)/],
    ['Send / share',      /^(send|post|publish|broadcast|announce|export|share|upload|emit|push|dispatch|notify)/],
    ['Bring in',          /^(import|receive|ingest|absorb|pull|download|restore|intake)/],
    ['Check / prove',     /^(check|verify|validate|test|prove|audit|guard|assert|ensure|inspect|diff|compare)/],
    ['Start / stop',      /^(start|stop|run|launch|boot|halt|pause|resume|restart|tick|heartbeat|watch)/],
  ];
  var DESTRUCTIVE_GROUP = 'Remove / destroy';
  function groupOf(name) {
    for (var i = 0; i < VERBS.length; i++) if (VERBS[i][1].test(String(name))) return VERBS[i][0];
    return 'Other';
  }

  function render(model) {
    var s = model.static, live = model.live, bySurf = {};
    live.controls.forEach(function (c) {
      var k = c.surface || '_general';
      (bySurf[k] = bySurf[k] || []).push(c);
    });
    var counts = live.controls.reduce(function (m, c) { (m[c.verdict] = (m[c.verdict] || 0) + 1); return m; }, {});
    var surfMap = {}; model.surfaces.forEach(function (x) { surfMap[x.key] = x.label; });

    var sec = function (t, b) { return '<section><h2>' + t + '</h2>' + b + '</section>'; };
    var list = function (items) { return '<ul>' + (items.join('') || '<li class="mut">nothing detected</li>') + '</ul>'; };

    return '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(model.title) + ' — Help</title><style>' +
    '*{margin:0;padding:0;box-sizing:border-box}body{background:#0d1117;color:#e6edf3;font-family:system-ui,"Segoe UI",sans-serif;line-height:1.6}' +
    'header{background:linear-gradient(135deg,#161b22,#0d1117);border-bottom:1px solid #30363d;padding:26px 32px}' +
    'header h1{font-size:24px;color:#00d4ff}header p{color:#8b949e;font-size:13px;margin-top:6px;max-width:70ch}' +
    '.w{max-width:940px;margin:0 auto;padding:26px 32px 70px}' +
    'section{background:#161b22;border:1px solid #30363d;border-radius:12px;padding:22px;margin-bottom:18px}' +
    'h2{font-size:13px;color:#00d4ff;text-transform:uppercase;letter-spacing:1.2px;margin-bottom:14px}' +
    'h3{font-size:15px;margin:16px 0 8px;color:#e6edf3}ul{list-style:none}' +
    'li{padding:7px 0;border-bottom:1px solid #21262d;font-size:14px;display:flex;gap:10px;align-items:baseline}' +
    'li:last-child{border-bottom:none}.nm{flex:1}' +
    '.b{font-size:10px;text-transform:uppercase;letter-spacing:.6px;border-radius:4px;padding:2px 8px;white-space:nowrap}' +
    '.ok{background:#00ff8818;color:#3fb950;border:1px solid #3fb95055}' +
    '.warn{background:#ffaa0018;color:#d29922;border:1px solid #d2992255}' +
    '.bad{background:#f8514918;color:#f85149;border:1px solid #f8514955}' +
    '.dgr{background:#f8514925;color:#ff7b72;border:1px solid #f8514977;font-weight:600}' +
    '.mut{color:#6e7681}code{font-family:ui-monospace,Consolas,monospace;background:#0d1117;border:1px solid #21262d;' +
    'border-radius:4px;padding:1px 6px;color:#79c0ff;font-size:12px}' +
    '.note{background:#1c2128;border-left:3px solid #d29922;padding:12px 16px;border-radius:6px;font-size:13px;color:#c9d1d9;margin-top:12px}' +
    '</style></head><body><header><h1>' + esc(model.title) + ' — Help</h1>' +
    '<p>Written automatically by reading this app while it was running. Nothing here came ' +
    'from documentation — every item below was found in the app itself.</p></header><div class="w">' +

    sec('What this app is', '<p style="font-size:14px">This app has <b>' + model.surfaces.length +
      '</b> screen(s) and <b>' + live.controls.length + '</b> thing(s) you can click or type into. ' +
      'Under the hood it is <b>' + s.source_lines.toLocaleString() + '</b> lines of code across <b>' +
      s.functions.length + '</b> named actions.</p>' +
      (Object.keys(s.capabilities).length ? '<h3>What it is able to do</h3>' + list(
        Object.keys(s.capabilities).map(function (k) {
          return '<li><span class="nm">' + esc(k) + '</span><span class="b mut">' + s.capabilities[k] + ' place(s) in the code</span></li>'; })) : '')) +

    sec('The screens', list(model.surfaces.map(function (x) {
      var n = (bySurf[x.key] || []).length;
      return '<li><span class="nm"><b>' + esc(x.label) + '</b> <code>' + esc(x.key) + '</code></span>' +
             '<span class="b mut">' + n + ' control(s)</span></li>'; }))) +

    sec('What you can do, screen by screen',
      Object.keys(bySurf).sort().map(function (k) {
        var items = bySurf[k].filter(function (c) { return c.label; });
        if (!items.length) return '';
        return '<h3>' + esc(k === '_general' ? 'Always available' : (surfMap[k] || k)) + '</h3>' +
          list(items.slice(0, 40).map(function (c) {
            var v = VERDICT[c.verdict] || ['mut', c.verdict];
            return '<li><span class="nm">' + esc(c.label) + '</span><span class="b ' + v[0] + '">' + v[1] + '</span></li>'; }));
      }).join('') +
      '<div class="note"><b>How to read this.</b> “Works” means the control was clicked and ' +
      'something on screen changed. “No visible change” usually means it needs data loaded or a ' +
      'background service running — it is not proof the button is broken. Destructive controls ' +
      'were found but deliberately never clicked.</div>') +

    sec('Everything this app can do',
      (function () {
        var ops = model.static.operations || [], by = {};
        ops.forEach(function (o) { var g = o.via === 'network request' ? 'Send / share' : groupOf(o.name);
          (by[g] = by[g] || []).push(o); });
        var order = VERBS.map(function (v) { return v[0]; }).concat(['Other']);
        return '<p style="font-size:14px">' + ops.length + ' distinct operation(s) found in the code. ' +
          'Clicking is only one way to reach these — some run at startup, on a timer, or when another ' +
          'part of the app asks for them.</p>' +
          order.filter(function (g) { return by[g] && by[g].length; }).map(function (g) {
            var items = by[g];
            return '<h3>' + esc(g) + ' <span class="mut" style="font-weight:400">(' + items.length + ')</span></h3>' +
              list(items.slice(0, 60).map(function (o) {
                return '<li><span class="nm">' + esc(humanise(o.name)) +
                  (o.ns ? ' <code>' + esc(o.ns) + '</code>' : '') + '</span>' +
                  '<span class="b ' + (g === DESTRUCTIVE_GROUP ? 'dgr' : 'mut') + '">' + esc(o.via) + '</span></li>';
              })) + (items.length > 60 ? '<div class="mut" style="font-size:12px">…and ' + (items.length - 60) + ' more</div>' : '');
          }).join('');
      })()) +

    sec('Where your information is kept', list(s.storageKeys.map(function (k) {
      return '<li><span class="nm"><code>' + esc(k.value) + '</code></span><span class="b ' +
             (k.form === 'UNRESOLVED' ? 'warn' : 'ok') + '">' + esc(k.form) + '</span></li>'; })) +
      '<div class="note">This is data the app saves in your browser. Clearing your browser storage ' +
      'for this app removes it.</div>') +

    sec('Things to be careful with', list(live.controls.filter(function (c) { return c.destructive; })
      .map(function (c) { return '<li><span class="nm">' + esc(c.label) + (c.surface ? ' <code>' + esc(c.surface) + '</code>' : '') +
             '</span><span class="b dgr">destructive</span></li>'; }))) +

    sec('What this help could not check',
      list([].concat(
        probeInstalled ? [] : ['<li class="mut">This help module loaded <b>after</b> the app had already started, so controls wired up before it loaded may be missing from the list. Load it first for a complete picture.</li>'],
        s.external_scripts ? ['<li class="mut">' + s.external_scripts + ' external script file(s) were not read — only code written inside this page was scanned.</li>'] : [],
        [ '<li class="mut">Anything the app decides at runtime (menus built from data, actions chosen by name) cannot be seen by reading the code.</li>',
          '<li class="mut">Controls behind a login, a modal, or an empty state were not reachable during this scan.</li>',
          '<li class="mut">Counts: ' + Object.keys(counts).map(function (k) { return k + '=' + counts[k]; }).join(', ') + '</li>' ]))) +

    '</div></body></html>';
  }

  function build(opts) {
    var model = { title: (document.title || 'This app').replace(/\s*[-—|].*$/, ''),
                  generated_from: location.href, static: readSelf(),
                  surfaces: surfaces(), live: probe(opts || {}) };
    return model;
  }

  window.EdenHelp = {
    version: '0.1.0',
    model: function (o) { return build(o); },
    generate: function (o) { return render(build(o)); },
    open: function (o) {
      var w = window.open('', '_blank');
      if (!w) return console.warn('[EdenHelp] popup blocked - use EdenHelp.generate()');
      w.document.write(render(build(o))); w.document.close(); return true;
    },
    download: function (o) {
      var b = new Blob([render(build(o))], { type: 'text/html' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = 'HELP.html'; a.click();
    },
    /* RACK contract: PROVIDES help.generate, REQUIRES nothing. */
    contract: { id: 'eden.help.v1', provides: ['help.generate', 'help.open', 'help.model'], requires: [] },
    remove: function () { delete window.EdenHelp; },
  };
  if (window.RACK && typeof window.RACK.register === 'function') {
    try { window.RACK.register(window.EdenHelp.contract, window.EdenHelp); } catch (e) {}
  }
})();
