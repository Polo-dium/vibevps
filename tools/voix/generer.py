#!/usr/bin/env python3
"""Vraies voix des répliques écrites (shared/coco-textes.js), hors du jeu.

Qwen3-TTS (Apache 2.0) : le modèle VoiceDesign invente un timbre d'après une
description, le modèle Base dit ensuite toutes les répliques avec CE timbre
(sinon la voix change à chaque phrase). Aucune voix de personne réelle.
Lancé par .github/workflows/voix.yml.

  python3 tools/voix/generer.py textes.json sortie/ [--garder=index.json]
"""
import gc, hashlib, json, os, subprocess, sys, time
import numpy as np
import soundfile as sf
import torch
from qwen_tts import Qwen3TTSModel

entree, sortie = sys.argv[1], sys.argv[2]
os.makedirs(sortie, exist_ok=True)
d = json.load(open(entree))
torch.set_num_threads(os.cpu_count() or 2)
torch.manual_seed(1998)
empreinte = lambda t: hashlib.sha1(t.encode()).hexdigest()[:12]


def charger(nom):
    return Qwen3TTSModel.from_pretrained(f'Qwen/{nom}', device_map='cpu', dtype=torch.bfloat16)


def ranger(x, sr, f):
    """Coupe les silences, ramène à −16 LUFS, MP3 mono 64 kb/s."""
    x = np.asarray(x, dtype=np.float32).squeeze()
    e = np.abs(x) > 0.012
    if e.any():
        a, b = np.argmax(e), len(e) - np.argmax(e[::-1])
        x = x[max(0, a - int(sr * .04)):min(len(x), b + int(sr * .16))]
    sf.write('/tmp/v.wav', x, sr)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', '/tmp/v.wav', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=9', '-ar', '32000', '-ac', '1', '-b:a', '64k', f], check=True)
    return round(len(x) / sr, 2)


t0 = time.time()
m = charger('Qwen3-TTS-12Hz-1.7B-VoiceDesign')
refs = {}
for k, v in d['voix'].items():
    w, sr = m.generate_voice_design(text=v['ref'], language='French', instruct=v['instruct'])
    refs[k] = (np.asarray(w[0], dtype=np.float32), sr)
    ranger(w[0], sr, f'{sortie}/ref_{k}.mp3')
    print('timbre', k, round(time.time() - t0), 's', flush=True)
del m
gc.collect()

m = charger('Qwen3-TTS-12Hz-1.7B-Base')
index = {}
for k, v in d['voix'].items():
    invite = m.create_voice_clone_prompt(ref_audio=refs[k], ref_text=v['ref'])
    for i, (qui, texte) in d['textes'].items():
        if qui != k:
            continue
        w, sr = m.generate_voice_clone(text=texte, language='French', voice_clone_prompt=invite)
        s = ranger(w[0], sr, f'{sortie}/{i}.mp3')
        index[i] = {'s': s, 'h': empreinte(texte)}
        print(i, s, 's', round(time.time() - t0), flush=True)
json.dump(index, open(f'{sortie}/index.json', 'w'), ensure_ascii=False, indent=0, sort_keys=True)
