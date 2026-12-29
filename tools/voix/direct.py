"""Choisit la meilleure prise de chaque réplique (direct.mjs) : réécoutée par transcription, ramenée au même niveau que les autres
voix du jeu (−16 LUFS), rangée en MP3 avec son index. python3 tools/voix/direct.py <prises> <sortie>"""
import difflib, glob, hashlib, json, os, re, subprocess, sys, unicodedata
import numpy as np, soundfile as sf
from faster_whisper import WhisperModel
prises, sortie = sys.argv[1:3]
oreille = WhisperModel('small', device='cpu', compute_type='int8')


def mots(t):
    t = unicodedata.normalize('NFD', t.lower().replace('œ', 'oe'))
    return re.sub(r'[^a-z0-9]+', '', ''.join(c for c in t if not unicodedata.combining(c)))


def ranger(pcm, hz, f):
    x = np.frombuffer(open(pcm, 'rb').read(), '<i2').astype(np.float32) / 32768
    e = np.abs(x) > .012
    if e.any():
        a, b = np.argmax(e), len(e) - np.argmax(e[::-1])
        x = x[max(0, a - int(hz * .04)):min(len(x), b + int(hz * .16))]
    sf.write('/tmp/v.wav', x, hz)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', '/tmp/v.wav', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=9', '-ar', '32000', '-ac', '1', '-b:a', '64k', f], check=True)
    return round(len(x) / hz, 2)


faibles = 0
for lot, textes in json.load(open(f'{prises}/liste.json')).items():
    os.makedirs(f'{sortie}/{lot}', exist_ok=True)
    index = {}
    for i, (_, texte) in textes.items():
        T = []
        for p in sorted(glob.glob(f'{prises}/{lot}/{i}_[0-9].pcm')):
            f = p[:-3] + 'mp3'
            s = ranger(p, int(open(p[:-3] + 'hz').read()), f)
            seg, _ = oreille.transcribe(f, language='fr', beam_size=3)
            e = ' '.join(x.text for x in seg).strip()
            T.append((difflib.SequenceMatcher(None, mots(texte), mots(e)).ratio(), s, f, e))
        med = float(np.median([t[1] for t in T]))
        n, s, f, e = max(T, key=lambda t: round(t[0], 2) - abs(t[1] - med) * .05)  # (à égalité : ni traînante ni avalée)
        os.replace(f, f'{sortie}/{lot}/{i}.mp3')
        index[i] = {'s': s, 'h': hashlib.sha1(texte.encode()).hexdigest()[:12], 'n': round(n, 2)}
        faibles += n < .86
        print(f'{lot} {i} {s} s {n:.2f} « {e} »' + ('' if n >= .86 else f'  FAIBLE / « {texte} »'), flush=True)
    json.dump(index, open(f'{sortie}/{lot}/index.json', 'w'), ensure_ascii=False, indent=0, sort_keys=True)
print('faibles :', faibles)
