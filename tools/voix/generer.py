#!/usr/bin/env python3
"""Vraies voix des répliques écrites (shared/coco-textes.js), hors du jeu.

Qwen3-TTS (Apache 2.0) : le modèle VoiceDesign invente un timbre d'après une
description, le modèle Base dit ensuite toutes les répliques avec CE timbre
(sinon la voix change à chaque phrase). Aucune voix de personne réelle.
Lancé par .github/workflows/voix.yml.

  python3 tools/voix/generer.py textes.json sortie/ [--garder=index.json]
"""
import difflib, gc, hashlib, json, os, re, shutil, subprocess, sys, time, unicodedata
import numpy as np
import soundfile as sf
import torch
from faster_whisper import WhisperModel
from qwen_tts import Qwen3TTSModel

entree, sortie = sys.argv[1], sys.argv[2]
os.makedirs(sortie, exist_ok=True)
d = json.load(open(entree))
torch.set_num_threads(os.cpu_count() or 2)
torch.manual_seed(int(os.environ.get('GRAINE', 1998)))
SEUIL = 0.86
# (12,5 jetons par seconde : sans borne, une prise ratée parle trois minutes)
empreinte = lambda t: hashlib.sha1(t.encode()).hexdigest()[:12]


# bfloat16 seulement si le processeur le calcule vraiment : émulé, une prise de
# 15 s passait de quelques secondes à 12 minutes (selon la machine attribuée)
_cpu = open('/proc/cpuinfo').read() if os.path.exists('/proc/cpuinfo') else ''
FORMAT = torch.bfloat16 if 'avx512_bf16' in _cpu or 'amx_bf16' in _cpu else torch.float32
print('calcul en', FORMAT, flush=True)


def charger(nom):
    return Qwen3TTSModel.from_pretrained(f'Qwen/{nom}', device_map='cpu', dtype=FORMAT)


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


def lire(f):
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f, '-ar', '24000', '-ac', '1', '/tmp/r.wav'], check=True)
    return sf.read('/tmp/r.wav', dtype='float32')


def mots(t):
    t = unicodedata.normalize('NFD', t.lower().replace('’', "'").replace('œ', 'oe'))
    return re.sub(r'[^a-z0-9]+', '', ''.join(c for c in t if not unicodedata.combining(c)))


# CONTRÔLE : chaque prise est réécoutée par un modèle de transcription ; si le
# texte entendu s'éloigne du texte écrit, on refait une prise (la meilleure gagne)
oreille = WhisperModel('small', device='cpu', compute_type='int8')


def note(f, texte):
    seg, _ = oreille.transcribe(f, language='fr', beam_size=3)
    entendu = ' '.join(x.text for x in seg).strip()
    return difflib.SequenceMatcher(None, mots(texte), mots(entendu)).ratio(), entendu


def francais(f):
    """À quel point l'oreille entend du français plutôt que de l'anglais (log du
    rapport des probabilités) : sert à écarter les timbres à accent."""
    from faster_whisper.audio import decode_audio
    _, _, tous = oreille.detect_language(decode_audio(f))
    p = dict(tous)
    return float(np.log(p.get('fr', 1e-9) + 1e-9) - np.log(p.get('en', 1e-9) + 1e-9))


def o_ferme(f):
    """Formants (F1, F2) de la voyelle des « gône » d'une prise : plus ils sont bas,
    plus le o est fermé, comme à Lyon. None si le mot n'est pas retrouvé."""
    import parselmouth
    seg, _ = oreille.transcribe(f, language='fr', beam_size=3, word_timestamps=True)
    m = [w for s in seg for w in (s.words or []) if re.match(r'(g(o|au|eau)n|gomm)', mots(w.word))]
    if not m:
        return None
    son = parselmouth.Sound(lire(f)[0].astype(np.float64), 24000)
    fo, ton, r = son.to_formant_burg(max_number_of_formants=5, maximum_formant=5200), son.to_pitch(), []
    for w in m:
        for t in np.linspace(w.start + .25 * (w.end - w.start), w.start + .6 * (w.end - w.start), 9):
            a, b = fo.get_value_at_time(1, t), fo.get_value_at_time(2, t)
            if ton.get_value_at_time(t) > 0 and a == a and b == b and b < 1900:
                r.append((a, b))
    return tuple(np.median(r, axis=0)) if len(r) > 3 else None


def hauteur(x, sr):
    x = np.asarray(x, dtype=np.float32).squeeze()
    n, out = int(sr * .064), []
    for i in range(0, len(x) - n, n // 2):
        w = x[i:i + n] - x[i:i + n].mean()
        if w.std() < .03:
            continue
        a = np.correlate(w, w, 'full')[n - 1:]
        lo, hi = sr // 400, sr // 70
        k = lo + int(np.argmax(a[lo:hi]))
        if a[k] > .45 * a[0]:
            out.append(sr / k)
    return float(np.median(out)) if out else 0.0


t0 = time.time()
index = {}
if os.path.exists(f'{sortie}/index.json'):
    index = json.load(open(f'{sortie}/index.json'))
refs = {}
neufs = [k for k in d['voix'] if k in os.environ.get('TIMBRES', '').split(',') or not os.path.exists(f'{sortie}/ref_{k}.mp3')]
if neufs:  # timbres à inventer (TIMBRES=S,C pour en changer) : ses répliques sont à refaire
    m = charger('Qwen3-TTS-12Hz-1.7B-VoiceDesign')
    for k in neufs:
        v = d['voix'][k]
        bas, haut = v.get('f0', [0, 1000])
        prises = []
        for essai in range(8):
            w, sr = m.generate_voice_design(text=v['ref'], language='French', instruct=v['instruct'], max_new_tokens=240)
            f, fr = hauteur(w[0], sr), 0
            if v.get('accent'):  # toutes les prises sont gardées à l'écoute, la plus française l'emporte
                ranger(w[0], sr, f'{sortie}/essai_{k}_{essai}.mp3')
                fr = francais(f'{sortie}/essai_{k}_{essai}.mp3')
            print('  essai', k, essai, round(f), 'Hz', 'français', round(fr, 2), flush=True)
            prises.append((max(bas - f, f - haut, 0) / 20 - fr, essai, w, sr))
            if bas <= f <= haut and (not v.get('accent') or fr > 5.5):
                break
        _, _, w, sr = min(prises, key=lambda p: p[:2])
        ranger(w[0], sr, f'{sortie}/ref_{k}.mp3')
        index = {i: x for i, x in index.items() if d['textes'].get(i, [k])[0] != k}
        print('timbre', k, round(time.time() - t0), 's', flush=True)
    del m
    gc.collect()
refs = {k: lire(f'{sortie}/ref_{k}.mp3') for k in d['voix']}

# ce qui est déjà bon est gardé
faire = {}
for i, (qui, texte) in d['textes'].items():
    f, h = f'{sortie}/{i}.mp3', empreinte(texte)
    if index.get(i, {}).get('h') == h and os.path.exists(f):
        n, e = note(f, texte)
        index[i].update(n=round(n, 2))
        if n >= SEUIL and index[i]['s'] > 0.6:
            continue
        print(f'À REFAIRE {i} {n:.2f} « {e} » / « {texte} »', flush=True)
    faire[i] = (qui, texte, h)
m = charger('Qwen3-TTS-12Hz-1.7B-Base') if faire else None
for k, v in d['voix'].items():
    lot = {i: x for i, x in faire.items() if x[0] == k}
    if not lot:
        continue
    invite = m.create_voice_clone_prompt(ref_audio=refs[k], ref_text=v['ref'])
    for i, (_, texte, h) in lot.items():
        mieux, bonnes, gone = (-1, None, ''), [], 'gône' in texte.lower()
        if gone and os.path.exists(f'{sortie}/{i}.mp3'):
            print('  avant', i, o_ferme(f'{sortie}/{i}.mp3'), flush=True)
        for essai in range(7 if gone else 5):
            w, sr = m.generate_voice_clone(text=texte, language='French', voice_clone_prompt=invite, max_new_tokens=45 + int(len(texte) * 1.5))
            f = f'/tmp/{i}_{essai}.mp3'
            s = ranger(w[0], sr, f)
            n, e = note(f, texte)
            if s < 0.45:
                n -= 0.5
            if n > mieux[0]:
                mieux = (n, f, e, s)
            if n >= SEUIL and not gone:
                break
            if n >= SEUIL and (o := o_ferme(f)):
                bonnes.append((o[0] + o[1] / 2, (n, f, e, s)))
                print('  prise', i, essai, round(n, 2), [round(v) for v in o], flush=True)
                if len(bonnes) >= 4:
                    break
        if bonnes:  # le « gône » au o le plus fermé
            mieux = min(bonnes)[1]
        shutil.copy(mieux[1], f'{sortie}/{i}.mp3')
        index[i] = {'s': mieux[3], 'h': h, 'n': round(mieux[0], 2)}
        print(f'{i} {mieux[3]} s  {mieux[0]:.2f} « {mieux[2]} »  {round(time.time() - t0)} s', flush=True)
index = {i: index[i] for i in d['textes']}
json.dump(index, open(f'{sortie}/index.json', 'w'), ensure_ascii=False, indent=0, sort_keys=True)
