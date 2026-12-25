#!/usr/bin/env python3
"""The routine work of a story film: one command, one short report. Made to save tokens without giving up a single quality check.

  python3 solitude-autopilot/scripts/film.py brief 3            read this instead of the files: the chapter's shots and lines with their times, its storyboard on one sheet, every drawing and sound tool
  python3 solitude-autopilot/scripts/film.py voice 3            record all parts, repeat those that differ from the script, choose, cut, check, print the lines with their times
  python3 solitude-autopilot/scripts/film.py new 3              the starting files of the next chapter, made from the one before
  python3 solitude-autopilot/scripts/film.py look 3 [12.5,40]   one sheet of pictures (without times: one every 4 seconds); after the times, if wanted: columns, width of one picture, scale (look 8 1,2,3 2 900 0.8)
  python3 solitude-autopilot/scripts/film.py fig ch8-t.tsx Ch8t 0,1,2 [columns] [scale]   test pictures of figures from a small file of their own
  python3 solitude-autopilot/scripts/film.py moves 3 ch3-a.tsx  every moment in a drawing file when something moves and the voice does not name it: for the sound
  python3 solitude-autopilot/scripts/film.py levels 3 door=32.7 coin=163.4   how far these sounds stand out in the finished mix, and where it is almost silent
  python3 solitude-autopilot/scripts/film.py cues 3             the times of all cues, for the sound (written to chN.cues.json as well)
  python3 solitude-autopilot/scripts/film.py hits [frog wet]    where inside a recorded sound its single hits are, how long each is and how high it sounds
  python3 solitude-autopilot/scripts/film.py test 3 [40-60 80-82]  a small quick version: finds sudden changes and stuck pictures before the long rendering, and shows only those moments
  python3 solitude-autopilot/scripts/film.py strip 3 35-37 45-47  movements and transitions at a glance, eight pictures each, taken from the last whole test
  python3 solitude-autopilot/scripts/film.py finish 3           sound, pictures (only what changed), every check, the joined film, one report
  python3 solitude-autopilot/scripts/film.py save [notes.md]    knowledge notes and the story's working files into the database

Start it once in the background and read only the report: "ok" is fine, "!!" needs work, "--" is worth knowing. Whatever is finished is kept, so the same command
carries on after a restart. Intended hard changes go into chN.cfg.json as "okJumps": [seconds], so they are not reported again. A new check belongs in here, not in
a one-off script. Stories live in solitude-autopilot/stories (private, kept in the database); with more than one, add --story=<folder>.
"""
import sys, os, re, json, glob, shutil, hashlib, subprocess, tempfile, time
from concurrent.futures import ThreadPoolExecutor
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); av = [a for a in sys.argv[1:] if not a.startswith('--story=')]; named = [a[8:] for a in sys.argv[1:] if a.startswith('--story=')]
have = sorted(os.path.basename(os.path.dirname(p)) for p in glob.glob(ROOT+'/stories/*/script.txt'))
if not av or av[0] not in ('brief', 'voice', 'new', 'cues', 'hits', 'look', 'fig', 'moves', 'levels', 'test', 'strip', 'finish', 'save'): print(__doc__); sys.exit(1)
if not named and len(have) != 1: sys.exit(f'which story? {have or "none here: node solitude-autopilot/scripts/studio.js load-story <name>"}')
STORY = (named or have)[0]; D = f'{ROOT}/stories/{STORY}'; os.chdir(D); os.environ.update(NODE_USE_ENV_PROXY='1', NODE_NO_WARNINGS='1', OPENBLAS_NUM_THREADS='1'); T0 = time.time()
J = lambda p: json.load(open(p)); new = lambda *p: max([os.path.getmtime(f) for q in p for f in glob.glob(q)] or [0])
def run(*c, ok=False):
    r = subprocess.run([str(x) for x in c], capture_output=True, text=True); o = r.stdout+r.stderr
    if r.returncode and not ok: print('!! stopped at:', ' '.join(map(str, c))[:160]); print('\n'.join(o.strip().splitlines()[-8:])[:1500]); sys.exit(1)
    return o
def ff(*a): return subprocess.run(['ffmpeg', '-v', 'error', *map(str, a)], capture_output=True).stdout
def pics(p, idx, w=480, h=270, how='format=rgb24'):                                    # chosen frames of a video as numbers
    import numpy as np
    return np.frombuffer(ff('-i', p, '-vf', "select='"+'+'.join(f'eq(n,{i})' for i in idx)+f"',{how},scale={w}:{h}:flags=area,format=rgb24", '-vsync', '0', '-f', 'rawvideo', '-'), 'u1').reshape(-1, h, w, 3).astype('f4')
def stills(n, idx, out, scale, entry='', comp=''):
    shutil.rmtree(out, ignore_errors=True); o = run('node', 'still.js', entry or f'ch{n}.tsx', comp or f'Ch{n}', ','.join(map(str, idx)), out, scale); return [l for l in o.splitlines() if 'rror' in l][:2]
def sheet(files, names, out, cols, w):
    from PIL import Image, ImageDraw
    h = w*9//16; S = Image.new('RGB', (w*cols, h*-(-len(files)//cols)))
    for i, (f, s) in enumerate(zip(files, names)): im = (f if not isinstance(f, str) else Image.open(f)).convert('RGB').resize((w, h)); ImageDraw.Draw(im).text((5, 4), s, fill='#fff', stroke_width=2, stroke_fill='#000'); S.paste(im, ((i % cols)*w, (i//cols)*h))
    S.save(out, quality=88); return out

def tools(f):                                                                          # every tool of a drawing file on one line: its name, its inputs with their defaults, its comment
    L = open(f).read().split('\n'); out = []
    for i, l in enumerate(L):
        m = re.match(r'(?:export )?(const|function|type) (\w+)', l)
        if not m or not (l.startswith('export') or m[1] == 'type'): continue
        c = re.search(r'\s// (.*)$', l); note = c[1] if c else L[i-1].strip('/* ') if i > 1 and L[i-1].startswith('/') else ''; a = ''; j = l.find('= (') if m[1] == 'const' else l.find('(')
        if m[1] == 'type': a = '= '+l.split('=', 1)[1].split('//')[0].strip()
        elif j >= 0 and '=>' in l or m[1] == 'function':
            s = l.index('(', j); d = 0
            for k in range(s, len(l)):
                d += (l[k] in '([{')-(l[k] in ')]}')
                if not d: a = l[s+1:k]; break
            a = re.sub(r': (?:number|string|boolean)(\[\])*', '', a).replace(': [number, number]', '')
        out.append(f'{m[2]} {a}'[:260]+(f'   // {note[:170]}' if note else ''))
    return out

def brief(n):
    C = json.loads(run('node', '-e', f"console.log(JSON.stringify(require('./script.js').read()[{n}]))")); T = J(f'ch{n}.json')['lines'] if os.path.exists(f'ch{n}.json') else []; k = 0; print('CHAPTER', n, '|', *[f'{C[x]} |' for x in ('name', 'word', 'sky', 'moon', 'day')])
    for x in C['items']:
        if x['k'] == 'line': print(f'  {k:2d} '+(f'{T[k]["s"]:.1f}-{T[k]["e"]:.1f} ' if k < len(T) else '')+x['t']+(' [HOLE]' if x['hole'] else '')+f' [{x["p"]}]'); k += 1
        else: print({'shot': '@ ', 'trans': '~ '}.get(x['k'], '! ')+' | '.join(str(v) for q, v in x.items() if q != 'k'))
    keys = [q for f in sorted(glob.glob('boards-[0-9].tsx')) for q in re.findall(r"^  '(\d+\.\w+)':", open(f).read(), re.M)]; mine = [(i, q) for i, q in enumerate(keys) if q.split('.')[0] == str(n)]; os.makedirs(f'out/ch{n}', exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp: stills(n, [i for i, _ in mine], tmp+'/s', .35, 'boards-root.tsx', 'Boards'); print('storyboard:', D+'/'+sheet(sorted(glob.glob(tmp+'/s/*.jpeg')), [q for _, q in mine], f'out/ch{n}/story.jpg', 3, 520))
    print(f'its drawings: grep "^  \'{n}\\." boards-*.tsx')
    for f in ['ch1-lib.tsx', f'ch{int(n)-1}-lib.tsx', 'kit.tsx', 'cast.tsx']: print(f'\n{f}:'); print('\n'.join(tools(f)))
    print('\nstart.py:'); print('\n'.join(l[:170] for l in open('start.py').read().split('\n') if l and not l.startswith(('from', 'T =')))); fx = J('film.json').get('sfx', {}); print('\nsounds made so far:', ', '.join(fx) if isinstance(fx, dict) else fx)

def voice(n):
    seen = {}; cfg = f'ch{n}.cfg.json'; G = {'part': 340, 'takes': '', 'lead': 2.4, 'tempo': .93, 'beats': {}, 'gaps': {}, **(J(cfg) if os.path.exists(cfg) else {})}; json.dump(G, open(cfg, 'w')); good, said, todo = {}, {}, 'all'
    for tk in 'ABCDE':
        o = run('node', 'chapter.js', 'voice', n, todo, tk)
        for m in re.finditer(r'part (\d+) take \w (.*?)(?=\npart |\Z)', o, re.S): k = int(m[1]); said[k] = m[2]; 'exactly the script' in m[2] and good.setdefault(k, tk)
        bad = [k for k in sorted(said) if k not in good]; twice = [k for k in bad if (x := said[k].split('DIFFERENT: ')[-1].strip()) in seen.setdefault(k, set()) or seen[k].add(x)]; todo = ','.join(map(str, bad))
        if not bad or twice: break
    if bad: print('!! no exact take for parts', bad); [print(said[k][:400]) for k in bad]; twice and print('the same difference twice: probably only spelling. If it sounds the same, add it to ONE in numbers.js; the transcripts are kept.'); sys.exit(1)
    G['takes'] = ''.join(good[k] for k in sorted(good)); json.dump(G, open(cfg, 'w')); run('node', 'words.js', *[f'c{n}-p{k}{t}' for k, t in enumerate(G['takes'])]); o = run('node', 'chapter.js', 'timeline', n); print(o.strip()); print('takes', G['takes']); heard = run('python3', 'listen.py', n)
    print('ok ' if 'chops 0' in heard else '!! ', heard.strip().splitlines()[-1])

def begin(n):
    p = int(n)-1
    for a in (f'ch{p}-lib.tsx', f'ch{p}-cues.ts', f'ch{p}.tsx'):
        b = a.replace(f'ch{p}', f'ch{n}'); os.path.exists(b) or open(b, 'w').write(open(a).read().replace(f'ch{p}', f'ch{n}').replace(f'Ch{p}', f'Ch{n}').replace(f'chapter {p}', f'chapter {n}').replace(f'Chapter {p}', f'Chapter {n}')); print('ready:', b)
    if not os.path.exists(f'ch{n}.py'): open(f'ch{n}.py', 'w').write(f"# Chapter {n}, the sound. start.py holds the shared tools; every sound sits on a cue.\nN = {n}; exec(open('start.py').read())\n\nm.master(f'{{D}}/audio/ch{{N}}.wav', -14)\n"); print(f'ready: ch{n}.py')

def cues(n, show=True):
    O = f'out/ch{n}'; os.makedirs(O, exist_ok=True); cue = f'ch{n}.cues.json'; run('npx', 'esbuild', f'ch{n}-cues.ts', '--bundle', '--platform=node', '--loader:.jpg=dataurl', '--log-level=error', f'--outfile={O}/cues.js'); js = run('node', f'{O}/cues.js')
    if not os.path.exists(cue) or J(cue) != json.loads(js): open(cue, 'w').write(js)
    f = lambda v: v if isinstance(v, str) else f'{v:.2f}'.rstrip('0').rstrip('.') if isinstance(v, (int, float)) else '['+' '.join(map(f, v))+']' if isinstance(v, list) else ' '.join(f'{k} {f(x)}' for k, x in v.items()); show and [print(f'{k}: {f(v if not isinstance(v, list) or len(v) < 60 else v[:12])}'+('' if not isinstance(v, list) or len(v) < 60 else f' ... {len(v)} in all')) for k, v in J(cue).items()]

def hits(*names):
    import numpy as np
    any(not os.path.exists(f'audio/sfx-{k}.mp3') for k in J('film.json')['sfx']) and run('node', 'chapter.js', 'sfx')                              # sounds that are in the list but not made yet
    sys.path.insert(0, D); from sound import fx, box, SR
    for k in names or J('film.json')['sfx']:
        x = fx(k); e = 20*np.log10(np.sqrt(box(x**2, int(.02*SR)))+1e-6)[::240]; on = np.flatnonzero(e > max(e.max()-24, np.percentile(e, 15)+6)); cut = np.flatnonzero(np.diff(on) > 12); out = []
        for a, b in zip(np.r_[on[:1], on[cut+1]], np.r_[on[cut], on[-1:]]):
            s = x[a*240:(b+1)*240]; i = a*240+int(np.argmax(box(np.abs(s), 960))); w = x[max(0, i-2048):i+2048]*1.; tone = ''
            if b-a > 6 and len(w) == 4096: w -= w.mean(); c = np.fft.irfft(np.abs(np.fft.rfft(w*np.hanning(4096), 8192))**2)[:1200]; j = 40+int(np.argmax(c[40:])); tone = f' {SR/j:.0f} Hz' if c[j] > .55*c[0] else ''
            out.append(f'{a/200:.2f}-{(b+1)/200:.2f}{"" if e[a:b+1].max() > e.max()-8 else " quiet"}{tone}')
        print(f'{k} ({len(x)/SR:.1f} s): '+', '.join(out[:16]))

def look(n, times=None, cols=None, w=None, scale=None):
    end = J(f'ch{n}.json')['end']; t = [float(x) for x in times.split(',')] if times else [x*4+2. for x in range(int(end//4))]; os.makedirs(f'out/ch{n}', exist_ok=True)
    c = int(cols or (3 if len(t) < 13 else 4 if len(t) < 25 else 8)); w = int(w or {3: 520, 4: 480, 8: 240}.get(c, 1920//c))
    with tempfile.TemporaryDirectory() as tmp: err = stills(n, [round(x*24) for x in t], tmp+'/s', float(scale or (.5 if len(t) < 25 else .25))); f = sorted(glob.glob(tmp+'/s/*.jpeg'), key=lambda p: int(p[:-5].split('-')[-1])); print(*err, D+'/'+sheet(f, [f'{int(p[:-5].split("-")[-1])/24:.2f}' for p in f], f'out/ch{n}/look.jpg', c, w))

def fig(entry, comp, frames, cols=1, scale=.6):                                          # figures alone, from a small test file: legs, hands, heads, before they stand in a scene
    os.makedirs('out', exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp: err = stills(0, [int(x) for x in frames.split(',')], tmp+'/s', scale, entry, comp); f = sorted(glob.glob(tmp+'/s/*.jpeg'), key=lambda p: int(p[:-5].split('-')[-1])); print(*err, D+'/'+sheet(f, [p[:-5].split('-')[-1] for p in f], 'out/fig.jpg', int(cols), 1920//int(cols)))

def moves(n, *files):                                                                    # time constants of the drawing files that are not cues: most missing sounds are found here
    Q = J(f'ch{n}.cues.json'); T = J(f'ch{n}.json')['lines']; word = lambda x: x['w'].lower().strip('.,?!:;').replace('\u2019', "'")
    class O(dict): __getattr__ = dict.__getitem__
    def say(l, w, k=0): c = [x for x in T[l]['words'] if word(x) == w.lower()]; return (c[k] if len(c) > k else T[l]['words'][0])['s']
    for f in files or sorted(glob.glob(f'ch{n}-[a-z].tsx')):
        E = {'say': say, 'from_': lambda l: T[l]['words'][0]['s'], 'to': lambda l: T[l]['words'][-1]['e'], **{k: O(v) if isinstance(v, dict) else v for k, v in Q.items()}}; o = []
        for m in re.finditer(r'(?:const|,)\s*([A-Z][A-Z0-9]*)\s*(?::[^=;]{0,40})?=\s*(\[[^\[\]=>]{1,160}\]|[A-Z][A-Za-z0-9.]*\s*[-+]\s*[\d.]+|-?[\d.]+)\s*(?=[,\n;])', open(f).read()):
            try: v = E[m[1]] = eval(m[2].replace('from(', 'from_('), {'__builtins__': {}}, E)
            except Exception: continue
            v = v if isinstance(v, (list, tuple)) else [v]
            if all(isinstance(x, (int, float)) for x in v) and any(abs(x-round(x)) > 1e-6 for x in v) and max(map(abs, v)) <= J(f'ch{n}.json')['end']: o.append(f'{m[1]} '+'-'.join(f'{x:.2f}' for x in v))
        print(f, '|', ', '.join(o))

def levels(n, *named):                                                                   # does the sound that matters stand out at its moment?
    import numpy as np
    r = 12000; x = np.frombuffer(ff('-i', f'audio/ch{n}.wav', '-ac', 1, '-ar', r, '-f', 'f32le', '-'), 'f4'); k = r//20; e = 10*np.log10((x[:len(x)//k*k].reshape(-1, k)**2).mean(1)+1e-9)
    for q in named: a, t = q.split('='); i = int(float(t)*20); hi = e[max(0, i-3):i+10].max(); bg = np.median(e[max(0, i-24):max(1, i-4)]); print(f'{a:>12} {float(t):7.2f} s  {hi:6.1f} dB, stands out {max(-99, hi-bg):5.1f}'+('   !! hardly to be heard' if hi-bg < 1 and hi < -18 else ''))
    print('almost silent at', [i/2 for i in range(len(e)//10) if np.median(e[i*10:i*10+10]) < -62])

def test(n, *parts):                                                                      # the whole chapter, or only the seconds that were changed: test 5 53-62 80-82
    from PIL import Image
    T = J(f'ch{n}.json'); total = round(T['end']*24); ok = J(f'ch{n}.cfg.json').get('okJumps', []); O = f'out/ch{n}'; os.makedirs(O, exist_ok=True); span = [[min(total-1, round(float(x)*24)) for x in p.split('-')] for p in parts]; cut = [total*k//3 for k in range(4)]
    jobs = [(f'{O}/part-{k}.mp4', a, b) for k, (a, b) in enumerate(span)] or [(f'{O}/test-{k}.mp4', cut[k], cut[k+1]-1) for k in range(3)]
    with ThreadPoolExecutor(3) as ex: list(ex.map(lambda j: run('node', 'play.js', f'ch{n}.tsx', f'Ch{n}', j[0], f'{j[1]}-{j[2]}', .25, 24), jobs))
    if not parts: open(f'{O}/test.txt', 'w').write(''.join(f"file 'test-{k}.mp4'\n" for k in range(3))); ff('-y', '-f', 'concat', '-i', f'{O}/test.txt', '-c', 'copy', f'{O}/test.mp4'); jobs = [(f'{O}/test.mp4', 0, total-1)]
    P, L = [], []
    for V, a, b in jobs:
        o = run('python3', 'jumps.py', V); g = lambda k: re.search(k+r': ?(.*)', o)[1].strip(); at = [a/24+float(x) for x in re.findall(r'([\d.]+)s\(', g('jumps'))]; at = [t for t in at if not any(abs(t-k) < .06 for k in ok)]
        print(f'{a/24:.1f}-{(b+1)/24:.1f} s | sudden changes at', ', '.join(f'{t:.2f}' for t in at) or 'none', '| stuck:', re.sub(r'[\d.]+', lambda q: f'{a/24+float(q[0]):.2f}', g('frozen')) or 'nothing')
        w = sorted({min(b-a, max(0, round(t*24)-a+d)) for t in at[:10] for d in (-2, -1, 0, 1)}); P += [Image.fromarray(f.astype('u1')) for f in (pics(V, w) if w else [])]; L += [f'{(a+x)/24:.2f}' for x in w]
    if P: print(D+'/'+sheet(P, L, f'{O}/jumps.jpg', 4, 400))

def strip(n, *spans):                                                                    # movements at a glance, from the last test video: eight pictures per span, nothing is rendered
    from PIL import Image
    w = [round((float(s.split('-')[0])+(float(s.split('-')[1])-float(s.split('-')[0]))*k/7)*24) for s in spans for k in range(8)]; u = sorted(set(w)); fr = dict(zip(u, pics(f'out/ch{n}/test.mp4', u))); print(D+'/'+sheet([Image.fromarray(fr[i].astype('u1')) for i in w], [f'{i/24:.1f}' for i in w], f'out/ch{n}/strip.jpg', 8, 240))

def finish(n):
    import numpy as np
    sys.path.insert(0, D); from sound import box, SR
    O = f'out/ch{n}'; os.makedirs(O, exist_ok=True); rep = []; say = lambda good, text: rep.append(('--  ' if good is None else 'ok  ' if good else '!!  ')+text); G = J(f'ch{n}.cfg.json'); T = J(f'ch{n}.json'); end = round(T['end']*24)/24; total = round(end*24); keep = lambda f, make: open(f).read() if os.path.exists(f) else (lambda x: (open(f, 'w').write(x), x)[1])(make())
    # cues, then the sound if anything in it is newer
    cues(n, False); cue = f'ch{n}.cues.json'
    wav = f'audio/ch{n}.wav'; Q = J(cue)
    if not os.path.exists(f'{O}/sound.txt') or new(wav) < new(f'ch{n}.py', 'sound.py', 'start.py', f'ch{n}.json', cue): x = run('python3', f'ch{n}.py'); open(f'{O}/sound.txt', 'w').write(x)
    x = open(f'{O}/sound.txt').read(); over = json.loads(re.search(r'per line: (\[.*?\])', x)[1]); lu, pk = map(float, re.search(r'loudness (\S+) LUFS, peak (\S+) dB', x).groups()); w = min(over); say(w >= 11, f'voice above the rest: at least {w} dB (line {over.index(w)})'); say(abs(lu+14) < .3 and pk <= -1.4, f'loudness {lu} LUFS, peak {pk} dB')
    # pictures: a piece is made again only if it no longer looks like the present code
    ps = lambda: sorted(p for p in glob.glob(f'{O}/[0-9]*.mp4') if '.tmp.' not in p); at = lambda p: int(os.path.basename(p)[:5]); src = new(f'ch{n}*.tsx', 'ch1-lib.tsx', 'kit.tsx', 'cast.tsx', f'ch{n}.json'); old = [p for p in ps() if new(p) < src]; again = []
    if old:
        idx = {p: [i for i in range(at(p), min(at(p)+600, total)) if i % 48 == 24] for p in old}
        with tempfile.TemporaryDirectory() as tmp:
            stills(n, sum(idx.values(), []), tmp+'/s', .25); from PIL import Image
            for p in old:
                a = pics(p, [i-at(p) for i in idx[p]]); b = np.stack([np.asarray(Image.open(f'{tmp}/s/Ch{n}-{i:04d}.jpeg').convert('RGB').resize((480, 270)), 'f4') for i in idx[p]]); m = min(len(a), len(b)); d = (np.abs(a[:m]-b[:m]).mean(3)[:, :264].reshape(m, 33, 8, 60, 8).mean((2, 4))).max()
                if len(a) != len(b) or d > float(os.environ.get('STALE', 22)): again.append(at(p)); os.replace(p, p+'.old')
                else: os.utime(p)
                os.environ.get('SHOW') and print(p, round(float(d), 1))
    run('bash', 'parts.sh', f'ch{n}.tsx', f'Ch{n}', f'ch{n}', total); P = ps(); again and say(None, f'pictures made again from {", ".join(f"{a/24:.0f} s" for a in again)}')
    # every check that needs no thinking, side by side
    def jumps(p):
        o = run('python3', 'jumps.py', p); g = lambda k: re.search(k+r': ?(.*)', o)[1]; return [(at(p)/24+float(a), b) for a, b in re.findall(r'([\d.]+)s\((\d+)\)', g('jumps'))], g('frozen').strip()
    def seam(ab): x, y = pics(ab[0], [at(ab[1])-at(ab[0])-k for k in (3, 2, 1)]), pics(ab[1], [0, 1, 2]); d = lambda a, b: float(np.abs(a-b).mean()); return at(ab[1])/24, d(x[2], y[0]), max(d(x[0], x[1]), d(x[1], x[2]), d(y[0], y[1]), d(y[1], y[2]))
    def heard(): sha = hashlib.sha1(open(wav, 'rb').read()).hexdigest()[:10]; mp3 = f'{O}/mix.mp3'; ff('-y', '-i', wav, '-ac', '1', '-b:a', '96k', mp3); return keep(f'{O}/heard-{sha}.txt', lambda: run('node', 'heard.js', mp3, f'ch{n}.json'))
    with ThreadPoolExecutor(3) as ex: ju = ex.map(jumps, P); se = ex.map(seam, zip(P, P[1:])); he = ex.submit(heard); li = ex.submit(run, 'python3', 'listen.py', n); ju, se, he, li = list(ju), list(se), he.result(), li.result()
    okj = G.get('okJumps', []); hard = [f'{t:.2f}' for j, _ in ju for t, _ in j if not any(abs(t-k) < .06 for k in okj)]; fro = [f'{at(p)/24:.0f}+{f}' for p, (_, f) in zip(P, ju) if f]; say(not hard and not fro, f'pictures: {total} frames'+(f', hard changes at {", ".join(hard)} s' if hard else ', no unplanned hard changes')+(f', frozen: {fro}' if fro else ', nothing frozen')); bad = [f'{t:.0f} s' for t, a, b in se if a > 1.6*b+1]; say(not bad, 'seams between the pieces '+('jump at '+', '.join(bad) if bad else 'are smooth'))
    say(', 0 heard' in he.replace('script,', ','), 'transcribed: '+he.strip()[:400]); l = li.strip().splitlines()[-1]; st = re.search(r'stalls \d+: (.*?) \|', l)[1]; hush = [Q[k] for k in Q if k.startswith('HUSH')]; hush = [h for q in hush for h in (q if isinstance(q[0], list) else [q])]; w = [q for l_ in T['lines'] for q in l_['words']]
    free = [x for x in re.findall(r"after '(.*?)' ([\d.]+) s", st) if not any(q['w'].strip('.,!?;:"').lower() == x[0].strip('.,!?;:"').lower() and any(-.2 < h[0]-q['e'] < 1 for h in hush) for q in w)]; say('chops 0' in l and not free, 'voice alone: '+(re.search(r'chops.*?(?= \|)', l)[0])+(f', stalls {free}' if free else ', no stall outside the planned silences'))
    if os.path.exists(f'audio/ch{n}.put.json'):                                         # is every sound that should be heard really audible at its moment?
        X = np.frombuffer(ff('-i', wav, '-f', 'f32le', '-ac', '1', '-ar', SR, '-'), 'f4').astype('f8'); e = 10*np.log10(box(X**2, int(.02*SR))+1e-12)[::240]; v = np.percentile(np.concatenate([e[int(l_['s']*200):int(l_['e']*200)] for l_ in T['lines']]), 85); lost = []
        for t, g, b, long in J(f'audio/ch{n}.put.json'):
            i = int(t*200); z, y = e[max(0, i-6):i+int(200*min(2.5, max(.5, long)))], e[max(0, i-100):max(1, i-16)]
            if g > -17 and len(z) and z.max()-v < -6 and z.max()-np.median(y) < 3: lost.append(f'{t:.1f}')
        lost and say(None, f'sounds that hardly come through, at {", ".join(lost[:8])} s')
    # the joined film and a last look at the finished file
    ch = [k for k in range(1, int(n)+1) if glob.glob(f'out/ch{k}/[0-9]*.mp4')]; title = J('film.json').get('title', STORY); film = f'out/{title} - opening, chapter{"s 1 to "+str(ch[-1]) if len(ch) > 1 else " 1"}.mp4'
    if new(film) < max(new(f'out/ch{k}/[0-9]*.mp4', f'audio/ch{k}.wav') for k in ch) or new(film) < new('join.py'): os.environ['LIGHT'] = '1'; run('python3', 'join.py', film, 23, *ch); del os.environ['LIGHT']
    S = json.loads(run('ffprobe', '-v', 'error', '-show_entries', 'stream=codec_type,nb_frames,duration', '-of', 'json', film))['streams']; V, A = (next(s for s in S if s['codec_type'] == k) for k in ('video', 'audio')); start = int(V['nb_frames'])-total; err = subprocess.run(['ffmpeg', '-v', 'error', '-i', film, '-f', 'null', '-'], capture_output=True, text=True).stderr.strip()
    pick = [int(total*k) for k in (.2, .5, .8)]; true = 'zscale=matrixin=709:rangein=limited:primariesin=709:transferin=709:matrix=gbr:range=full:primaries=709:transfer=709,format=gbrp'
    with tempfile.TemporaryDirectory() as tmp: stills(n, pick, tmp+'/s', .25); from PIL import Image; b = np.stack([np.asarray(Image.open(f'{tmp}/s/Ch{n}-{i:04d}.jpeg').convert('RGB').resize((480, 270)), 'f4') for i in pick])
    off = np.abs((pics(film, [start+i for i in pick], how=true)-b).mean((1, 2))).max(); gap = abs(float(V['duration'])-float(A['duration'])); say(not err and gap < .06 and off < 2, f'film: {int(V["nb_frames"])} frames, '+('decodes' if not err else 'DAMAGED: '+err[:120])+f', sound and picture differ by {gap*1000:.0f} ms, colours off by {off:.1f} of 255')
    idx = [int(i) for i in np.linspace(6, total-6, 64)]; fr = [f for p in P for f in pics(p, [i-at(p) for i in idx if at(p) <= i < at(p)+600], 240, 135)]; from PIL import Image; sheet([Image.fromarray(f.astype('u1')) for f in fr], [f'{i/24:.0f}' for i in idx], f'{O}/sheet.jpg', 8, 240)
    sec = float(V['duration']); head = f'CHAPTER {n}: {end:.1f} s, starts at {int(start/24//60)}:{start/24%60:04.1f} | film {int(sec//60)}:{sec%60:04.1f}, {os.path.getsize(film)/1e6:.0f} MB | took {(time.time()-T0)/60:.1f} min'; txt = '\n'.join([head]+sorted(rep, key=lambda r: '!-o'.index(r[0]))+[f'film  {D}/{film}', f'sheet {D}/{O}/sheet.jpg']); open(f'{O}/report.txt', 'w').write(txt); print(txt); sys.exit(any(r[0] == '!' for r in rep))

def save(notes=None): notes and print(run('node', '../../scripts/studio.js', 'push', os.path.join(ROOT, 'studio', os.path.basename(notes))).strip().splitlines()[-1]); print(run('node', '../../scripts/studio.js', 'save-story', STORY).strip().splitlines()[-1])
{'brief': brief, 'voice': voice, 'new': begin, 'cues': cues, 'hits': hits, 'look': look, 'fig': fig, 'moves': moves, 'levels': levels, 'test': test, 'strip': strip, 'finish': finish, 'save': save}[av[0]](*av[1:])
