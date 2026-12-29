// CLIPS (07/12/2026, demande de Polo) : « garder les 15 / 30 / 60 dernières
// secondes ». L'image du jeu est encodée EN CONTINU par l'encodeur vidéo du
// navigateur (WebCodecs, H.264 matériel si possible, 360p à 720p,
// 20 à 30 i/s, une image clé par seconde) ; les morceaux encodés des 62 dernières
// secondes restent en mémoire (~30 Mo). F8 (ou menu ☰ → 🎬) : on choisit la
// durée, les morceaux depuis l'image clé voulue sont rangés dans un MP4
// (mp4-muxer, sans réencodage) et téléchargés. Le son du jeu (bus maître
// WebAudio) suit en AAC, ou Opus si l'AAC n'est pas encodable ici.
// Pas sur mobile ni au palier Bas par défaut (batterie, pixels) : réglage
// `lyon_clips` = '1' / '0' (bouton du panneau).
import { raceHighlights, clipButton, captureProfile } from './raceHighlights.js';
import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { getAudioGraph } from './audio.js';
import { state } from './state.js';

const KEEP_S = 62;
const LS = 'lyon_clips';

export function createClips({ renderer, ui, quality, isTouch }) {
  const supported = typeof window.VideoEncoder === 'function' && typeof window.VideoFrame === 'function';
  let wanted = (() => {
    try { const v = localStorage.getItem(LS); if (v === '1' || v === '0') return v === '1'; } catch { /* */ }
    return !isTouch && quality.level !== 'bas';
  })();

  let enc = null, aenc = null, W = 0, H = 0, off = null, g = null;
  let vChunks = [], aChunks = [], vMeta = null, aMeta = null, audioCfg = null;
  let fps=30, nextCap=null, frameN = 0, t0 = 0, lastKey = -1e9, failed = false, audioStop = null;

  let auto=wanted;
  try { auto=(localStorage.getItem('lyon_race_clips') ?? (wanted?'1':'0'))==='1'; } catch {}
  const highlights=raceHighlights({
    enabled:()=>auto && supported && !failed && !state.tournage,
    cut:(start,end)=>select((start-t0)*1000,(end-t0)*1000),
    toast:ui.toast, changed:renderRecent,
  });
  function autoClips(on) {
    auto=on;
    if (!auto) highlights.cancel();
    try { localStorage.setItem('lyon_race_clips',on?'1':'0'); } catch {}
    refresh();
  }

  const pushV = (chunk, meta) => {
    if (meta?.decoderConfig) vMeta = meta;
    const data = new Uint8Array(chunk.byteLength);
    chunk.copyTo(data);
    vChunks.push({ data, type: chunk.type, ts: chunk.timestamp, dur: chunk.duration ?? 1e6 / fps });
    // on ne garde que les 62 dernières secondes, en coupant sur une image clé
    // Une éviction par seconde, au lieu de reparcourir le premier GOP
    // à chaque image, sans couper entre deux images clés.
    if (chunk.type!=='key') return;
    const limit = chunk.timestamp - (wanted ? KEEP_S : 10) * 1e6;
    let i = 0;
    while (i < vChunks.length && vChunks[i].ts < limit) i++;
    while (i > 0 && vChunks[i]?.type !== 'key') i--;
    if (i > 0) vChunks.splice(0, i);
    while (aChunks.length && aChunks[0].ts < (vChunks[0]?.ts ?? 0) - 1e6) aChunks.shift();
  };

  let starting = false;
  async function start() {
    if (enc || starting || !supported || failed) return;
    starting = true;
    const profile=captureProfile(quality.level,isTouch);
    fps=profile.fps;
    const sizes=[[profile.w,profile.h,profile.w>1000?'avc1.4d0028':'avc1.4d0020']];
    if (profile.w>960) sizes.push([960,540,'avc1.42001f']);
    else if (profile.w>640) sizes.push([profile.w,profile.h,'avc1.42001f']);
    sizes.push([640,360,'avc1.42001f']);
    // matériel d'abord, logiciel ensuite (machines sans encodeur H.264 matériel)
    const tries = [];
    for (const z of sizes) for (const accel of ['prefer-hardware', 'no-preference']) tries.push([...z, accel]);
    for (const [w, h, codec, accel] of tries) {
      const cfg = { codec, width: w, height: h, bitrate: w===640 ? 1_200_000 : Math.min(profile.rate,w>960 ? 4_500_000 : 2_800_000), framerate: fps, avc: { format: 'avc' }, hardwareAcceleration: accel };
      try {
        const ok = await VideoEncoder.isConfigSupported(cfg);
        if (!ok.supported) continue;
        enc = new VideoEncoder({ output: pushV, error: (e) => { console.warn('Clips :', e); stop(); failed = true; } });
        enc.configure(cfg);
        W = w; H = h;
        break;
      } catch { /* configuration suivante */ }
    }
    starting = false;
    if (!enc) { failed = true; ui.toast('🎬 Encodage MP4 indisponible sur cet appareil.'); return; }
    if (!wanted && !highlights.active) { stop(); return; }
    off = document.createElement('canvas');
    off.width = W; off.height = H;
    g = off.getContext('2d', { alpha: false, willReadFrequently: false });
    t0 = performance.now();
    frameN = 0;
    if (wanted) startAudio();
  }

  // Son : bus maître du jeu → piste → AudioData → AudioEncoder
  async function startAudio() {
    try {
      if (typeof window.MediaStreamTrackProcessor !== 'function' || typeof window.AudioEncoder !== 'function') return;
      const { ctx, master } = getAudioGraph();
      const dest = ctx.createMediaStreamDestination();
      master.connect(dest);
      const track = dest.stream.getAudioTracks()[0];
      const base = { sampleRate: ctx.sampleRate, numberOfChannels: 2, bitrate: 128_000 };
      for (const codec of ['mp4a.40.2', 'opus']) {
        const cfg = { ...base, codec };
        if ((await AudioEncoder.isConfigSupported(cfg)).supported) { audioCfg = { ...cfg, mux: codec === 'opus' ? 'opus' : 'aac' }; break; }
      }
      if (!audioCfg) return;
      aenc = new AudioEncoder({
        output: (chunk, meta) => {
          if (meta?.decoderConfig) aMeta = meta;
          const data = new Uint8Array(chunk.byteLength);
          chunk.copyTo(data);
          aChunks.push({ data, ts: chunk.timestamp, dur: chunk.duration ?? 0 });
        },
        error: () => { aenc = null; },
      });
      aenc.configure(audioCfg);
      const reader = new MediaStreamTrackProcessor({ track }).readable.getReader();
      let live = true;
      audioStop = () => { live = false; try { master.disconnect(dest); } catch { /* */ } track.stop(); };
      (async () => {
        while (live) {
          const { value, done } = await reader.read();
          if (done || !live) { value?.close(); break; }
          // horodatage recalé sur l'horloge de l'image (même origine t0)
          const ts = Math.round((performance.now() - t0) * 1000);
          try {
            const copy = new AudioData({
              format: 'f32-planar', sampleRate: value.sampleRate, numberOfFrames: value.numberOfFrames,
              numberOfChannels: value.numberOfChannels, timestamp: ts, data: (() => {
                const buf = new Float32Array(value.numberOfFrames * value.numberOfChannels);
                for (let c = 0; c < value.numberOfChannels; c++) {
                  value.copyTo(buf.subarray(c * value.numberOfFrames, (c + 1) * value.numberOfFrames), { planeIndex: c, format: 'f32-planar' });
                }
                return buf;
              })(),
            });
            if (aenc?.state === 'configured') aenc.encode(copy);
            copy.close();
          } catch { /* format exotique : on saute ce bloc */ }
          value.close();
        }
      })();
    } catch { aenc = null; }
  }

  function stop() {
    try { enc?.close(); } catch { /* */ }
    try { aenc?.close(); } catch { /* */ }
    audioStop?.();
    lastKey=-1e9; nextCap=0; off=g=null;
    enc = aenc = null; audioStop = null;
    vChunks = []; aChunks = []; vMeta = aMeta = null; audioCfg = null;
  }

  // Appelé après chaque rendu (main.js) : 30 images/s au plus
  function capture() {
    if (state.tournage) highlights.cancel();
    if (!wanted && !highlights.active) { if (enc) stop(); return; }
    if (!supported || failed || state.tournage || state.clipsCoupes) return;
    if (!enc) { start(); return; }
    if (enc.state !== 'configured' || enc.encodeQueueSize > 4) return;
    const now = performance.now();
    if (nextCap!==null && now+0.5<nextCap) return;
    const interval=1000/fps;
    // Conserver la fraction de trame à 24 sur 60 Hz, sans rattrapage après pause.
    nextCap=(nextCap===null || now-nextCap>=interval ? now : nextCap)+interval;
    try {
      const src=renderer.domElement;
      const scale=Math.min(W/src.width,H/src.height);
      const w=src.width*scale, h=src.height*scale;
      if (w<W-.01 || h<H-.01) {
        g.fillStyle='#071320';
        g.fillRect(0,0,W,H);
      }
      g.drawImage(src,(W-w)/2,(H-h)/2,w,h);
      if (highlights.active) {
        g.fillStyle='rgba(8,20,30,.82)';
        g.fillRect(12,H-49,W*.55,36);
        g.fillStyle='#c3ff27';
        g.font='bold '+Math.round(W*.019)+'px sans-serif';
        g.fillText('VIBELYON   /   '+highlights.title+'   ·   À toi de jouer !',22,H-26,W*.53);
        if (highlights.action) {
          g.fillStyle='#fff';
          g.textAlign='right';
          g.fillText(highlights.action,W-20,H-26,W*.36);
          g.textAlign='left';
        }
        highlights.tick(now);
      }
      const frame = new VideoFrame(off, { timestamp: Math.round((now - t0) * 1000), duration: Math.round(1e6 / fps) });
      // une image clé par seconde de JEU (pas toutes les 30 images : à faible
      // cadence, les clips commençaient bien trop tôt)
      const key = now - lastKey >= 1000;
      if (key) lastKey = now;
      enc.encode(frame, { keyFrame: key });
      frame.close();
      frameN++;
    } catch (err) { console.warn('Clips :', err); failed = true; stop(); }
  }

  async function save(seconds) {
    if (!enc || vChunks.length < 2) { ui.toast('🎬 Rien à enregistrer pour l’instant (réessaie dans quelques secondes).'); return; }
    try { await enc.flush(); } catch { /* */ }
    try { await aenc?.flush(); } catch { /* */ }
    const last=vChunks.at(-1)?.ts;
    if (last==null) return;
    const result=select(last-seconds*1e6,last,true)?.();
    if (!result) return;
    download(result.blob,last,result.from,result.withAudio);
  }

  // Remuxe directement les blocs encodés. Les temps forts ne prennent
  // jamais d'images d'avant la course ou d'après l'action sélectionnée.
  function select(start,end,manual=false) {
    let i=vChunks.findIndex(c=>c.type==='key' && c.ts>=start);
    if (manual) {
      // Un clip manuel peut remonter à l'image clé précédente.
      i=vChunks.findLastIndex(c=>c.type==='key' && c.ts<=start);
      if (i<0) i=vChunks.findIndex(c=>c.type==='key');
    }
    if (i<0) return null;
    const from=vChunks[i].ts;
    let j=vChunks.length;
    while (j>i && vChunks[j-1].ts>end) j--;
    const video=vChunks.slice(i,j);
    if (video.length<2) return null;
    const to=video.at(-1).ts;
    const audio=aChunks.filter(c=>c.ts>=from && c.ts<=to);
    const withAudio=Boolean(audioCfg && aMeta && audio.length);
    // Garde des références aux blocs compressés même si le tampon tourne.
    const packet={video,audio,from,withAudio,W,H,fps,vMeta,aMeta,audioCfg};
    return manual ? ()=>pack(packet) : ()=>pack(packet).blob;
  }
  function pack({video,audio,from,withAudio,W,H,fps,vMeta,aMeta,audioCfg}) {
    const muxer = new Muxer({
      target: new ArrayBufferTarget(),
      video: { codec: 'avc', width: W, height: H, frameRate: fps },
      audio: withAudio ? { codec: audioCfg.mux, sampleRate: audioCfg.sampleRate, numberOfChannels: 2 } : undefined,
      fastStart: 'in-memory',
      firstTimestampBehavior: 'offset',
    });
    let first = true;
    for (const c of video) {
      muxer.addVideoChunkRaw(c.data, c.type, c.ts - from, c.dur, first ? vMeta : undefined);
      first = false;
    }
    if (withAudio) {
      let af = true;
      for (const c of audio) {
        if (c.ts < from) continue;
        muxer.addAudioChunkRaw(c.data, 'key', c.ts - from, c.dur, af ? aMeta : undefined);
        af = false;
      }
    }
    muxer.finalize();
    const blob = new Blob([muxer.target.buffer], { type: 'video/mp4' });
    return {blob,from,withAudio};
  }

  function download(blob,last,from,withAudio) {
    const d = new Date();
    const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}${String(d.getSeconds()).padStart(2, '0')}`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `lyon-arcade-clip-${stamp}.mp4`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
    const dur = Math.round((last - from) / 1e6);
    ui.toast(`🎬 Clip de ${dur} s enregistré (${(blob.size / 1e6).toFixed(1)} Mo)${withAudio ? '' : ' — sans le son'}.`);
  }

  // --- Panneau F8 ---------------------------------------------------------------
  const el = document.createElement('div');
  el.className = 'overlay hidden';
  el.id = 'clips';
  el.innerHTML = `<div class="panel clips-panel" style="max-height:92dvh;overflow:auto">
    <h2>🎬 CLIP</h2>
    <p class="sub" id="clips-sub"></p>
    <div class="clips-btns"><button data-s="15">15 s</button><button data-s="30">30 s</button><button data-s="60">1 min</button></div>
    <label class="clips-opt"><input type="checkbox" id="clips-on"> Enregistrement continu (garde la dernière minute en mémoire)</label>
    <label class="clips-opt"><input type="checkbox" id="clips-auto"> Temps forts automatiques des courses (MP4)</label>
    <div id="clips-recent" style="max-height:34vh;overflow:auto"></div>
    <div style="text-align:right"><button class="ghost" id="clips-close">Fermer (Échap)</button></div>
  </div>`;
  document.body.appendChild(el);
  const $ = (s) => el.querySelector(s);
  function clearPreviews() {
    for (const video of el.querySelectorAll('video')) {
      video.pause();
      URL.revokeObjectURL(video.src);
      video.remove();
    }
  }
  function renderRecent() {
    clearPreviews();
    const list=$('#clips-recent');
    list.replaceChildren();
    for (const item of highlights.recent) {
      const row=document.createElement('div'), label=document.createElement('p');
      label.textContent=item.title+' · '+item.label;
      const remove=document.createElement('button');
      remove.className='ghost';
      remove.textContent='Supprimer';
      remove.onclick=()=>{ highlights.recent.splice(highlights.recent.indexOf(item),1); renderRecent(); };
      const preview=document.createElement('button');
      preview.textContent='Revoir';
      preview.className='ghost';
      preview.onclick=()=>{
        clearPreviews();
        const video=document.createElement('video');
        video.playsInline=true;
        video.controls=true;
        video.style.width='100%';
        video.src=URL.createObjectURL(item.blob);
        label.after(video);
        video.play().catch(()=>{});
      };
      row.append(label,preview,clipButton(item,ui.toast),remove);
      list.append(row);
    }
    if (!list.childElementCount && auto) list.textContent='Les trois derniers temps forts restent ici jusqu’à la fermeture du jeu.';
  }
  $('#clips-auto').onchange=e=>autoClips(e.target.checked);
  function refresh() {
    $('#clips-auto').checked=auto && supported;
    $('#clips-auto').disabled=!supported;
    renderRecent();
    const have = vChunks.length ? Math.round((vChunks[vChunks.length - 1].ts - vChunks[0].ts) / 1e6) : 0;
    $('#clips-sub').textContent = !supported
      ? 'Ton navigateur ne sait pas encoder de vidéo (essaie Chrome, Edge ou la version Steam).'
      : failed ? 'L’encodeur vidéo a refusé de démarrer sur cette machine.'
        : wanted ? `Garde les dernières secondes de jeu en vidéo MP4 (${have} s en mémoire).`
          : auto ? 'Capture pendant les courses uniquement.' : 'Active la capture pour garder tes meilleurs moments.';
    $('#clips-on').checked = wanted;
    el.querySelectorAll('[data-s]').forEach((b) => { b.disabled = !wanted || !enc || Number(b.dataset.s) > have + 2 && b.dataset.s !== '15'; });
  }
  el.querySelectorAll('[data-s]').forEach((b) => {
    b.onclick = async () => { close(); await save(Number(b.dataset.s)); };
  });
  $('#clips-on').onchange = (e) => {
    wanted = e.target.checked;
    try { localStorage.setItem(LS, wanted ? '1' : '0'); } catch { /* */ }
    failed = false;
    if (!wanted) { stop(); autoClips(false); }
    else if (enc && !aenc) startAudio();
    refresh();
  };
  $('#clips-close').onclick = () => close();
  function open() {
    if (state.overlayOpen && el.classList.contains('hidden')) return;
    el.classList.remove('hidden');
    state.overlayOpen = true;
    document.exitPointerLock?.();
    refresh();
  }
  function close() {
    if (el.classList.contains('hidden')) return;
    clearPreviews();
    el.classList.add('hidden');
    state.overlayOpen = false;
  }
  el.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); });

  return { highlights, autoClips, get auto(){return auto && supported && !failed;},
    get available(){return supported && !failed;}, shareButton:item=>clipButton(item,ui.toast),
    capture, open, close, save, isOpen: () => !el.classList.contains('hidden'), get recording() { return Boolean(enc); }, get debug() { return { wanted, supported, failed, n: vChunks.length, W, H, fps, audio: audioCfg?.mux }; } };
}
