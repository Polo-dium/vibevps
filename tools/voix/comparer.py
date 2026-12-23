#!/usr/bin/env python3
"""Quelle voix pour les réponses LIBRES des PNJ ? Compare, sur 2 cœurs comme le
VPS, des moteurs légers : Pocket TTS (Kyutai, CC BY 4.0), Supertonic 3 et Piper.
Relève le délai avant le premier son, la vitesse, la mémoire, et ce qu'un modèle
de transcription en comprend. Lancé par .github/workflows/essai-voix.yml.
  python tools/voix/comparer.py sortie/
"""
import difflib, glob, json, os, re, subprocess, sys, time, unicodedata, urllib.request, urllib.parse
import numpy as np, soundfile as sf


def hauteur(f):
    """fréquence médiane de la voix (autocorrélation), en Hz"""
    x, sr = sf.read(f, dtype='float32')
    x = x if x.ndim == 1 else x.mean(1)
    h = []
    for i in range(0, len(x) - sr // 20, sr // 50):
        w = x[i:i + sr // 20] * np.hanning(sr // 20)
        if np.sqrt((w * w).mean()) < .02: continue
        a = np.correlate(w, w, 'full')[len(w) - 1:]; lo, hi = sr // 350, sr // 65
        k = lo + int(a[lo:hi].argmax())
        if a[k] > .45 * a[0]: h.append(sr / k)
    return round(float(np.median(h))) if h else 0

S = sys.argv[1]; os.makedirs(S, exist_ok=True)
LONG = "Ah mon gone, t'as bien fait de pousser la porte ! Aujourd'hui j'ai une quenelle de brochet sauce Nantua, et un pot de côtes-du-rhône qui n'attend que toi. Assieds-toi donc, je t'apporte ça."
COURT = "Salut mon gone ! Qu'est-ce que je te sers ?"
HOMMES = 'javert marius jean paul michael george charles bill_boerst peter_yearsley stuart_bell'.split()
FEMMES = 'estelle alba cosette fantine mary jane eve vera anna caro_davy'.split()
R = {}
env = dict(os.environ, RAYON_NUM_THREADS='2', OMP_NUM_THREADS='2')


def mp3(wav, nom):
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-af', 'loudnorm=I=-16:TP=-1.5', '-ac', '1', '-b:a', '64k', f'{S}/{nom}.mp3'], check=True)


def demander(texte, voix, f):
    t = time.time()
    q = urllib.request.Request('http://localhost:8123/tts', urllib.parse.urlencode({'text': texte, 'voice_url': voix}).encode())
    premier, tout = None, b''
    with urllib.request.urlopen(q, timeout=120) as r:
        while (b := r.read1(65536)):
            tout += b
            if premier is None and len(tout) > 44 + 48000 * .1:
                premier = time.time() - t
    x = np.frombuffer(tout[44:len(tout) - len(tout) % 2], dtype='<i2').astype(np.float32) / 32768
    sf.write(f, x, 24000)
    d = len(x) / 24000
    return {'premier': round(premier or 0, 2), 'total': round(time.time() - t, 2), 'duree': round(d, 2), 'vitesse': round(d / (time.time() - t), 2)}


exe = glob.glob('/tmp/pocket/**/pocket-tts', recursive=True)[0]
for langue, opts, voix in [('french', ['--quantize'], HOMMES + FEMMES), ('french_24l', [], ['jean', 'estelle'])]:
    nom = langue + ('_q' if opts else '')
    p = subprocess.Popen(['taskset', '-c', '0,1', exe, 'serve', '--port', '8123', '--language', langue, *opts], env=env, stdout=open(f'/tmp/{nom}.log', 'w'), stderr=subprocess.STDOUT)
    for _ in range(600):
        try:
            urllib.request.urlopen('http://localhost:8123/health', timeout=2); break
        except Exception:
            time.sleep(1)
            if p.poll() is not None: break
    print(open(f'/tmp/{nom}.log').read()[-1500:], flush=True)
    for v in voix:
        k = f'{nom}_{v}'
        try:
            demander('Oui.', v, '/tmp/w.wav')  # voix en mémoire
            c = demander(COURT, v, '/tmp/c.wav')
            r = demander(LONG, v, '/tmp/w.wav'); r['court'] = c['total']; r['courtPremier'] = c['premier']
            rss = int(re.search(r'VmHWM:\s+(\d+)', open(f'/proc/{p.pid}/status').read())[1]) // 1024
            mp3('/tmp/w.wav', k); R[k] = {**r, 'Mo': rss, 'hz': hauteur('/tmp/w.wav')}
        except Exception as e:
            R[k] = {'erreur': str(e)}
        print(k, R[k], flush=True)
    p.kill(); p.wait()

try:
    os.sched_setaffinity(0, {0, 1})
    from supertonic import TTS
    t = time.time(); tts = TTS(auto_download=True); print('supertonic prêt', time.time() - t)
    for v in ['M1', 'M2', 'M3', 'M4', 'M5', 'F1', 'F2', 'F3', 'F4', 'F5']:
        st = tts.get_voice_style(voice_name=v)
        t = time.time(); tts.synthesize(COURT, voice_style=st, lang='fr'); c = time.time() - t
        t = time.time(); w, d = tts.synthesize(LONG, voice_style=st, lang='fr'); T = time.time() - t
        tts.save_audio(w, '/tmp/w.wav'); mp3('/tmp/w.wav', f'supertonic_{v}')
        d = float(np.ravel(d)[0])
        R[f'supertonic_{v}'] = {'hz': hauteur('/tmp/w.wav'), 'total': round(T, 2), 'court': round(c, 2), 'duree': round(d, 2), 'vitesse': round(d / T, 2)}
        print(v, R[f'supertonic_{v}'], flush=True)
except Exception as e:
    print('supertonic :', repr(e))

piper = '/tmp/piper/piper/piper'
for m in ['fr_FR-tom-medium', 'fr_FR-siwis-medium']:
    for nom, texte in (('court', COURT), ('long', LONG)):
        t = time.time()
        if subprocess.run(['taskset', '-c', '0,1', piper, '--model', f'/tmp/piper/voices/{m}.onnx', '--output_file', '/tmp/w.wav', '--quiet'], input=texte.encode()).returncode: print(m, nom, 'plante'); continue
        R.setdefault(f'piper_{m}', {})[nom] = round(time.time() - t, 2)
    if f'piper_{m}' not in R: continue
    R[f'piper_{m}']['Ko'] = os.path.getsize('/tmp/w.wav') // 1024
    mp3('/tmp/w.wav', f'piper_{m}')

os.sched_setaffinity(0, set(range(os.cpu_count())))
from faster_whisper import WhisperModel
from faster_whisper.audio import decode_audio
o = WhisperModel('small', device='cpu', compute_type='int8')
def mots(t):
    t = unicodedata.normalize('NFD', t.lower().replace('’', "'"))
    return re.sub(r'[^a-z0-9]+', '', ''.join(c for c in t if not unicodedata.combining(c)))
for f in sorted(glob.glob(f'{S}/*.mp3')):
    k = os.path.basename(f)[:-4]
    if k not in R: continue
    s, _ = o.transcribe(f, language='fr', beam_size=3); e = ' '.join(x.text for x in s).strip()
    _, _, tous = o.detect_language(decode_audio(f)); p = dict(tous)
    R[k] |= {'compris': round(difflib.SequenceMatcher(None, mots(LONG), mots(e)).ratio(), 2), 'francais': round(float(np.log((p.get('fr', 0) + 1e-9) / (p.get('en', 0) + 1e-9))), 1), 'entendu': e}
    print(k, R[k], flush=True)
json.dump(R, open(f'{S}/mesures.json', 'w'), ensure_ascii=False, indent=1)
