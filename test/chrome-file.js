// Opens a page in headless Chrome (no window, no sound) in real time and runs a script in it.
//   node test/chrome-file.js <url> <script file> [picture.png] [width] [height] [extra chrome flag]
// Several script files joined with a comma run one after the other, with the page reloaded in between.
const { spawn } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const [url, scriptFile, picture, w = '1366', h = '950', extra] = process.argv.slice(2);
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find((p) => fs.existsSync(p));
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'chromamath-chrome-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const proc = spawn(exe, ['--headless=new', `--user-data-dir=${home}`, '--no-first-run', '--mute-audio', '--remote-debugging-port=0', `--window-size=${w},${h}`, ...(extra ? [extra] : []), 'about:blank'], { stdio: 'ignore' });
  try {
    const portFile = path.join(home, 'DevToolsActivePort'); for (let i = 0; i < 100 && !fs.existsSync(portFile); i += 1) await sleep(100); await sleep(200);
    const port = fs.readFileSync(portFile, 'utf8').split('\n')[0], tab = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
    const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
    let id = 0; const wait = new Map(), events = []; ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)(d); wait.delete(d.id); } else if (d.method === 'Runtime.bindingCalled') { const q = JSON.parse(d.params.payload); send(q.m, q.p).then((r) => send('Runtime.evaluate', { expression: `window.__done[${q.id}](${JSON.stringify(r.result || r.error || {})})` })); } else events.push(d); };
    const send = (method, params = {}) => new Promise((r) => { id += 1; wait.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
    await send('Runtime.enable'); await send('Page.enable');
    // a test script can ask for real events: await cdp('Input.dispatchMouseEvent', {...})
    await send('Runtime.addBinding', { name: '__cdpRaw' }); await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__done = {}; window.__n = 0; window.cdp = (m, p = {}) => new Promise((r) => { const id = (window.__n += 1); window.__done[id] = r; window.__cdpRaw(JSON.stringify({ id, m, p })); });' });
    await send('Network.enable'); await send('Page.navigate', { url }); await sleep(3000);
    for (const [i, file] of scriptFile.split(',').entries()) {
    if (i) { await send('Page.reload'); await sleep(3000); }
    const r = await send('Runtime.evaluate', { expression: `(async () => { ${fs.readFileSync(file, 'utf8')} })()`, awaitPromise: true, returnByValue: true });
    console.log(r.result.exceptionDetails ? `ERROR ${JSON.stringify(r.result.exceptionDetails).slice(0, 1500)}` : typeof r.result.result.value === 'string' ? r.result.result.value : JSON.stringify(r.result.result.value, null, 1));
    }
    const bad = events.filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(e.params.type))); console.log(`errors or warnings in the console: ${bad.length}${bad.length ? ` ${JSON.stringify(bad.map((e) => e.params)).slice(0, 1500)}` : ''}`);
    console.log('requests:', events.filter((e) => e.method === 'Network.requestWillBeSent').map((e) => e.params.request.url.split('#')[0].slice(0, 60)).join(' | '));
    if (picture) fs.writeFileSync(picture, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'));
    ws.close();
  } finally { proc.kill(); await sleep(500); try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) { /* Windows may still hold a file; it is in the temp folder */ } }
})().catch((e) => { console.error(e); process.exit(1); });
