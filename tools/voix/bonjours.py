#!/usr/bin/env python3
"""Garde, pour chaque bonjour des PNJ, la prise la mieux comprise parmi celles de
essai-serveur.mjs, et l'écrit en MP3 avec son index.
  python tools/voix/bonjours.py textes.json prises/ sortie/
"""
import difflib, glob, hashlib, json, os, re, subprocess, sys, unicodedata
from faster_whisper import WhisperModel

textes = json.load(open(sys.argv[1]))['textes']; P, S = sys.argv[2:4]
os.makedirs(S, exist_ok=True)
o = WhisperModel('small', device='cpu', compute_type='int8')


def mots(t):
    t = unicodedata.normalize('NFD', t.lower().replace('’', "'"))
    return re.sub(r'[^a-z0-9]+', '', ''.join(c for c in t if not unicodedata.combining(c)))


index = {}
for k, (_, t) in textes.items():
    notes = []
    for f in sorted(glob.glob(f'{P}/{k}.*.wav')):
        e = ' '.join(x.text for x in o.transcribe(f, language='fr', beam_size=3)[0]).strip()
        notes.append((difflib.SequenceMatcher(None, mots(t), mots(e)).ratio(), f, e))
    n, f, e = max(notes)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f, '-af', 'silenceremove=start_periods=1:start_threshold=-45dB,loudnorm=I=-16:TP=-1.5', '-ar', '24000', '-ac', '1', '-b:a', '64k', f'{S}/{k}.mp3'], check=True)
    index[k] = {'h': hashlib.sha1(t.encode()).hexdigest()[:12], 'n': round(n, 2), 'entendu': e}
    print(k, round(n, 2), '|', t, '|', e, flush=True)
json.dump(index, open(f'{S}/index.json', 'w'), ensure_ascii=False, indent=1)
