"""Packs Eden ChromaMath into an Ultra-Light RACK with the lab's own compiler (EDEN-MUSIC/rack/ultra/driver.py, used as it is, never copied or changed).

    python -B rack/rack_up.py          stage, compile, check with both verifiers, restore, compare every byte, write the rack and its proof
    python -B rack/rack_up.py check    is the rack current? (the files inside it are the files of this folder)

The rack carries the finished page, its source, the vendor parts, the tests and the build script. It promotes nothing: owner approval stays false."""
import io, json, pathlib, shutil, subprocess, sys, tempfile, zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
DRIVER = ROOT.parents[1] / 'EDEN-MUSIC' / 'rack' / 'ultra' / 'driver.py'
OUT = ROOT / 'rack' / 'eden-chromamath.ulrack.zip'
PROOF = ROOT / 'rack' / 'ULTRA-PROOF.json'
FILES = ['build.py', 'README.md', 'dist/chromamath-racked.html', 'original/chromamath_colored_digit_agents_0_9.html']
FOLDERS = ['src', 'vendor', 'test', 'docs']
ENDINGS = {'.js', '.css', '.html', '.png'}


def wanted():
    out = [ROOT / f for f in FILES] + [p for d in FOLDERS for p in sorted((ROOT / d).iterdir()) if p.suffix in ENDINGS]
    return {p.relative_to(ROOT).as_posix(): p.read_bytes() for p in out}


def inside():
    with zipfile.ZipFile(OUT) as z:
        with zipfile.ZipFile(io.BytesIO(z.read('payload/source-archive.zip'))) as s:
            return {n.split('/', 1)[1]: s.read(n) for n in s.namelist() if not n.endswith('/')}


if __name__ == '__main__':
    files = wanted()
    if sys.argv[1:] == ['check']:
        same = OUT.exists() and inside() == files
        print('CURRENT' if same else 'OUT OF DATE')
        sys.exit(0 if same else 1)
    subprocess.run([sys.executable, '-B', str(ROOT / 'build.py'), 'check'], check=True)
    with tempfile.TemporaryDirectory(prefix='chromamath-rack-') as tmp:
        stage = pathlib.Path(tmp) / 'eden-chromamath'
        for rel, data in files.items():
            dest = stage / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(data)
        run = subprocess.run([sys.executable, '-B', str(DRIVER), 'build', '--stage', str(stage), '--rack-id', 'eden-chromamath', '--out', str(OUT)], capture_output=True, text=True)
    if run.returncode:
        sys.exit(f'STOP: the rack compiler refused\n{run.stdout[-3000:]}\n{run.stderr[-3000:]}')
    proof = json.loads(run.stdout.strip().splitlines()[-1])
    if inside() != files:
        sys.exit('STOP: the files inside the rack are not the files of this folder')
    PROOF.write_bytes((json.dumps(proof, indent=1) + '\n').encode('utf-8'))
    print(json.dumps({k: proof[k] for k in ('ok', 'rack', 'rack_bytes', 'rack_sha256', 'modules', 'leaves', 'verify_v010', 'verify_independent_v020', 'restore')}, indent=1))
