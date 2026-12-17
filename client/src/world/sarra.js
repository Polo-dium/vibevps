import * as T from 'three';
import { tracks, makeTrack, rider, step } from './sarraTrack.js';
import { makeView } from './sarraView.js';
import { state } from '../state.js';

const format = time => Math.floor(time/60) + '′' + (time%60).toFixed(2).padStart(5,'0') + '″';

export function installSarra(ctx,renderer,controls) {
  let render = null;
  function open() {
    if (render || state.overlayOpen || state.tournage || controls.vehicle || state.killcam) return;
    state.overlayOpen=true;
    document.exitPointerLock?.();
    const canvas=renderer.domElement, oldZ=canvas.style.zIndex;
    canvas.style.zIndex='2147483645';
    const root=document.createElement('div');
    root.id='sarra';
    root.innerHTML=`
    <style>
    #sarra{position:fixed;inset:0;z-index:2147483646;color:white;touch-action:none;font:600 14px system-ui;user-select:none}
    #sarra button,#sarra section,#sarra header,#sarra footer{background:#10222df2;color:white;border:0;border-radius:12px;padding:12px}
    #sarra button{cursor:pointer;font:inherit;min-height:44px}
    #sarra button:active,#sarra button:hover,#sarra .go{background:#c3ff27;color:#10222d}
    #sarra section{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:min(420px,94%);max-height:93%;overflow:auto;touch-action:pan-y;padding:20px}
    #sarra h2{font-size:clamp(23px,5vw,34px);line-height:1.1;margin:6px 0}
    #sarra p{font-weight:400;line-height:1.45;margin:10px 0;color:#d4e4ed}
    #sarra b{color:#c3ff27;letter-spacing:1px}
    #sarra nav{display:flex;gap:4px;flex-wrap:wrap;margin:8px 0}
    #sarra nav button{background:#28414e;flex:1;padding:7px}
    #sarra header,#sarra footer{position:absolute;top:10px;left:10px;font-variant-numeric:tabular-nums;max-width:calc(100% - 78px)}
    #sarra footer{top:auto;bottom:24%;left:50%;transform:translateX(-50%);white-space:nowrap}
    #sarra aside{position:absolute;bottom:max(12px,env(safe-area-inset-bottom));width:100%;padding:0 10px;display:flex;gap:5px}
    #sarra aside button{min-width:16%;height:64px;font-size:18px}
    #sarra [hidden]{display:none}
    </style>
    <button data-exit style="position:absolute;right:10px;top:10px">✕</button>
    <header hidden></header><footer hidden></footer>
    <aside hidden><button data-key="KeyA">◀</button><button data-key="KeyD">▶</button>
    <button data-key="KeyS" style="margin-left:auto">Frein</button><button data-key="KeyW">Go</button></aside>
    <section></section>`;
    document.body.append(root);
    const el=q=>root.querySelector(q);
    const panel=el('section'),hud=el('header'),hint=el('footer'),pads=el('aside');
    const keys=new Set(), fingers=new Map(), listeners=new AbortController();
    let t,b,view,best,key,running=false,acc=0,last=0,notice='',until=0;
    let reel=null, saved=null, launchHits=0, trick=0;
    function close() {
      reel?.abort();
      listeners.abort();
      view?.dispose();
      root.remove();
      canvas.style.zIndex=oldZ;
      state.overlayOpen=false;
      render=null;
    }
    function menu(i,finished=false) {
      running=false;
      keys.clear();
      fingers.clear();
      if (t?.index!==i) {
        view?.dispose();
        t=makeTrack(i);
        view=makeView(t);
        key='lyon_dh_v2_'+i;
        best=0;
        try { best=Number(localStorage.getItem(key))||0; } catch {}
      }
      const result=finished ? '<p>'+b.hits+' sorties · '+b.missed+' portes ratées'+
        (i?'':' · Meilleur saut '+b.flight.toFixed(2)+' s')+'</p>' : '';
      hud.hidden=hint.hidden=pads.hidden=true;
      panel.hidden=false;
      panel.innerHTML=`<b>VTT / LYON · ${t.length} M · −${t.drop} M</b>
        <h2>${finished?format(b.time):t.name}</h2>${result}
        <p>${t.place} · ${best?'Record local '+format(best):'Contre-la-montre'}</p>
        <nav>${tracks.map((r,j)=>'<button data-track="'+j+'" class="'+(i===j?'go':'')+'">'+r.name+'</button>').join('')}</nav>
        <p>Vise les fanions verts (+2 s si ratés). Freine avant les lacets. Toucher la rubalise coûte 1 s. En vol, maintiens ← ou → pour incliner le vélo.</p>
        <p>↑ pédaler · ↓ freiner · ← → diriger · R recommencer · Échap quitter</p>
        <div data-clips></div>
        <button class="go" data-start>${finished?'Rejouer':'Prendre le départ'}</button>
        <button data-close>Retour à Lyon</button>`;
      const clips=ctx.clips;
      if (clips?.available) {
        const slot=el('[data-clips]');
        const opt=document.createElement('label');
        opt.innerHTML='<input type="checkbox"> Temps forts auto · MP4';
        opt.firstChild.checked=clips.auto;
        opt.firstChild.onchange=e=>clips.autoClips(e.target.checked);
        if (finished && saved) slot.append(clips.shareButton(saved));
        else slot.append(opt);
        slot.style.marginBottom='12px';
      }
      panel.querySelectorAll('[data-track]').forEach(btn=>btn.onclick=()=>menu(+btn.dataset.track));
      el('[data-start]').onclick=start;
      el('[data-close]').onclick=close;
      if (!finished) b=rider();
    }
    function start() {
      reel?.abort();
      saved=null;
      reel=ctx.clips?.highlights?.begin(t.name);
      b=rider();
      acc=until=0;
      last=performance.now();
      panel.hidden=true;
      hud.hidden=false;
      pads.hidden=!matchMedia('(any-pointer:coarse)').matches && !navigator.maxTouchPoints;
      running=true;
    }
    el('[data-exit]').onclick=close;
    function listen(target,name,fn) {
      target.addEventListener(name,fn,{capture:true,signal:listeners.signal});
    }
    listen(window,'keydown',e=>{
      e.stopImmediatePropagation();
      if (e.code==='Escape') return close();
      if (!e.repeat && (e.code==='KeyR'||(!running && e.code==='Enter'))) { e.preventDefault(); start(); }
      keys.add(e.code);
    });
    listen(window,'keyup',e=>keys.delete(e.code));
    listen(window,'blur',()=>{keys.clear();fingers.clear();});
    for (const btn of pads.children) {
      btn.onpointerdown=e=>{
        btn.setPointerCapture(e.pointerId);
        fingers.set(e.pointerId,btn.dataset.key);
      };
      btn.onlostpointercapture=btn.onpointerup=btn.onpointercancel=e=>fingers.delete(e.pointerId);
    }
    for (const event of ['touchstart','touchend','touchmove','mousedown','mouseup'])
      root.addEventListener(event,e=>e.stopPropagation());
    const down=(...codes)=>codes.some(k=>keys.has(k)||[...fingers.values()].includes(k));
    function tick() {
      if (!running) return;
      const now=performance.now();
      acc+=Math.min(.25,(now-last)/1000);
      last=now;
      const input={pedal:down('KeyW','KeyZ','ArrowUp'),brake:down('KeyS','Space','ArrowDown'),
        steer:+down('KeyD','ArrowRight')-down('KeyA','KeyQ','ArrowLeft')};
      const hits=b.hits,missed=b.missed;
      while (acc>=1/120 && !b.done) {
        const air=b.air;
        step(t,b,input,1/120);
        if (!air && b.air) { launchHits=b.hits; trick=0; }
        // Incliner le vélo en vol, puis recentrer avant la réception.
        const lean=b.air ? input.steer*Math.min(1,(b.y-t.ground(b.s))*1.6) : 0;
        b.whip=(b.whip||0)+(lean-(b.whip||0))*.075;
        if (b.air) trick=Math.max(trick,Math.abs(b.whip));
        if (air>.45 && !b.air && launchHits===b.hits) {
          const styled=trick>.65;
          reel?.mark(55+air*26+(styled?25:0),(styled?'Whip':'Saut')+' · '+air.toFixed(2)+' s en vol');
        }
        acc-=1/120;
      }
      if (reel && b.v>9 && hits===b.hits && missed===b.missed) {
        const speed=Math.round(b.v*3.6);
        const margin=t.index ? Infinity : view.clearance(b);
        if (margin>0 && margin<1.2) reel.mark(65+b.v+(1.2-margin)*15,'Arbre frôlé · '+speed+' km/h');
        else if (Math.abs(t.turns[Math.round(b.s)])>.038) reel.mark(20+b.v,'Virage · '+speed+' km/h');
      }
      if (hits!==b.hits || missed!==b.missed) {
        notice=hits!==b.hits?'Rubalise +1 s':'Porte ratée +2 s';
        until=now+900;
      }
      const g=t.gates[b.gate];
      const next=g && g.s-b.s<38 ? (g.x<0?'◀ Gauche':'Droite ▶')+' · '+Math.ceil(g.s-b.s)+' m' : '';
      hint.textContent=now<until?notice:b.air?'En vol · '+b.air.toFixed(2)+' s':next;
      hint.hidden=!hint.textContent;
      const slope=Math.round((t.terrain(b.s+3)-t.terrain(b.s-3))*100/6);
      hud.innerHTML='<b>'+format(b.time)+'</b> · '+Math.round(b.v*3.6)+' km/h · '+(slope>0?'+':'')+slope+' %<br>'+t.sector(b.s)+' · '+Math.ceil(t.length-b.s)+' m';
      if (b.done) {
        saved=reel?.finish(format(b.time),!best || b.time<best);
        reel=null;
        if (!best || b.time<best) {
          best=b.time;
          try { localStorage.setItem(key,String(best)); } catch {}
        }
        menu(t.index,true);
      }
    }
    try {
      menu(0);
      render=()=>{
        if (!state.overlayOpen || state.killcam || state.tournage) { close(); return false; }
        tick();
        view.draw(renderer,b);
        return true;
      };
    } catch (error) { close(); throw error; }
  }
  // Accès au sommet et depuis la borne de Bellecour, à pied uniquement.
  const entries=[tracks[0].points[0]];
  const station=ctx.pois?.findLast(p=>String(p.id).startsWith('velov-'));
  if (station) entries.push([station.x-2.8,station.z]);
  for(const [x,z] of entries) {
    ctx.pois?.push({id:'sarra-'+x,nom:'Avalanche Cup · VTT',emoji:'🚵',x,z});
    const sign=document.createElement('canvas');
    sign.width=512;
    sign.height=128;
    const c=sign.getContext('2d');
    c.fillStyle='#10222d';
    c.fillRect(0,0,512,128);
    c.fillStyle='#c3ff27';
    c.textAlign='center';
    c.font='bold 47px sans-serif';
    c.fillText('VTT  /  LA SARRA',256,80);
    const map=new T.CanvasTexture(sign);
    map.colorSpace=T.SRGBColorSpace;
    const marker=new T.Sprite(new T.SpriteMaterial({map}));
    marker.scale.set(2.4,.6,1);
    marker.position.set(x,(ctx.terrainHeight?.(x,z)??0)+2.25,z);
    ctx.scene.add(marker);
    ctx.updatables.push(()=>{marker.visible=!state.tournage;});
    ctx.interactables.push({x,z,r:4,when:()=>!controls.vehicle&&!state.tournage,label:'E — VTT · Avalanche Cup',action:open});
  }
  // Accès direct pour les essais sur mobile, après le chargement de la ville.
  let direct=new URLSearchParams(location.search).has('sarra');
  return () => {
    if (direct && !state.tournage && !state.overlayOpen) {
      direct=false;
      open();
    }
    return render?.();
  };
}
