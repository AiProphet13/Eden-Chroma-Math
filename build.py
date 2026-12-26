"""Builds dist/chromamath-racked.html: one file, no internet, the owner's rack parts byte for byte.
   python -B build.py          build
   python -B build.py check    build in memory and fail if dist is out of date"""
import getpass, hashlib, pathlib, re, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent
PINS = {  # the rack parts are never edited; a changed byte stops the build
    'vendor/rack-help-module-v0.1.0.js': '06d70dede4a226b96954d1977e7f42b4ed48a9027d1dcf67721a5baa8f814ba2',
    'vendor/light-rack-v1.0-registry.js': '4ff415e62abfece5a12efd4ca6316dfdce57bd9d94bee2a69d292fc756c10864',
    'vendor/ultra-light-rack-v0.1.0.browser.js': '528815564065538a946a7e6c587a1a38a6392b445b6ca4acbad6eb95e9a5595d',
}
MODULES = ['00-core', '10-palette', '20-rule', '22-recipe', '24-resonance', '26-share', '30-sequence', '32-tables-pascal-orbits', '40-snap', '50-zoom', '52-spiral', '54-wave', '60-sound', '62-mycolors', '70-intro', '75-files', '80-shell', '99-boot']


def sha(b):
    return hashlib.sha256(b).hexdigest()


def build():
    blocks = []
    for name, pin in PINS.items():
        raw = (ROOT / name).read_bytes()
        if sha(raw) != pin:
            sys.exit(f'STOP: {name} is not the pinned file')
        # the Help module's own header comment shows a closing script tag; escaped so it cannot end the block early
        blocks.append((name, raw.decode('utf-8').replace('</script', '<\\/script')))
    for m in MODULES:
        p = ROOT / 'src' / f'{m}.js'
        text = p.read_text(encoding='utf-8')
        if '</script' in text.lower():
            sys.exit(f'STOP: {p.name} contains a closing script tag')
        syntax = subprocess.run(['node', '--check', str(p)], capture_output=True, text=True, encoding='utf-8')
        if syntax.returncode:
            sys.exit(f'STOP: {p.name} is not valid JavaScript\n{syntax.stderr}')
        blocks.append((f'src/{p.name}', text))
    page = (ROOT / 'src' / 'page.html').read_text(encoding='utf-8')
    css = (ROOT / 'src' / 'style.css').read_text(encoding='utf-8')
    for mark in ('/*@@STYLE@@*/', '<!--@@SCRIPTS@@-->'):
        if page.count(mark) != 1:
            sys.exit(f'STOP: {mark} must appear once in page.html')
    scripts = '\n'.join(f'<script data-part="{n}">\n{t}\n</script>' for n, t in blocks)
    out = page.replace('/*@@STYLE@@*/', css.strip()).replace('<!--@@SCRIPTS@@-->', scripts)
    out = out.replace('\r\n', '\n')
    if not out.rstrip().endswith('</html>'):
        sys.exit('STOP: the page does not end with </html>')
    if out.count('<script') - out.count('<script src=') < len(blocks):
        sys.exit('STOP: a script block is missing')
    ours = page + css + ''.join(t for n, t in blocks if n.startswith('src/'))
    outside = [u for u in re.findall(r'(?:https?:)?//[a-z0-9.-]+\.[a-z]{2,}[^\s"\'<)]*', ours, re.I) if 'www.w3.org/2000/svg' not in u]
    if outside:
        sys.exit(f'STOP: the page points outside: {outside[:5]}')
    for bad in (r'\beval\s*\(', r'new\s+Function\b', r'\.innerHTML\s*=', r'\bfetch\s*\(', r'XMLHttpRequest', r'WebSocket', r'sendBeacon'):
        if re.search(bad, ours):
            sys.exit(f'STOP: {bad} is not allowed in this page')
    for person in (r'(?:Users|home)[\\/]+' + re.escape(getpass.getuser()), r'[A-Z]:[\\/]+Users', r'[\w.+-]+@[\w-]+\.[a-z]{2,}'):      # the user name of this computer, a home folder, a mail address
        if re.search(person, out, re.I):
            sys.exit('STOP: private text in the page')
    return out.encode('utf-8')


if __name__ == '__main__':
    data, dest = build(), ROOT / 'dist' / 'chromamath-racked.html'
    if sys.argv[1:] == ['check']:
        same = dest.exists() and dest.read_bytes() == data
        print('CURRENT' if same else 'OUT OF DATE'); sys.exit(0 if same else 1)
    dest.parent.mkdir(exist_ok=True)
    dest.write_bytes(data)
    print(f'{dest}  {len(data):,} bytes  sha256 {sha(data)}')
