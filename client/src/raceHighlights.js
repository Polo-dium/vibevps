// Dimensions fixes pendant un enregistrement : ne jamais mélanger deux
// configurations H.264 dans le même fichier, même après changement de palier.
export function captureProfile(level,touch) {
  if (level==='bas') return {w:640,h:360,fps:20,rate:1_200_000};
  if (touch && level!=='eleve') return {w:768,h:432,fps:24,rate:1_900_000};
  if (!touch && level==='eleve') return {w:1280,h:720,fps:30,rate:4_500_000};
  return {w:960,h:540,fps:30,rate:2_800_000};
}

// Un meilleur passage par épreuve, trois fichiers au maximum en mémoire.
// Les timestamps sont ceux de performance.now(), comme dans clips.js.
export function raceHighlights({ enabled, cut, toast, changed }) {
  const recent=[];
  let active=null;
  function begin(name) {
    if (!enabled()) return null;
    if (active) active.clip=null;
    const run={name,start:performance.now(),rank:0,label:'',at:0,clip:null};
    active=run;
    return {
      mark(rank,label) {
        if (active!==run || !Number.isFinite(rank) || rank<=run.rank) return;
        run.rank=rank;
        run.label=label;
        run.at=performance.now();
        run.pending=true;
      },
      abort() { run.clip=null; if (active===run) active=null; },
      finish(result,record=false) {
        if (active!==run) return null;
        const now=performance.now();
        active=null;
        if (run.pending || !run.clip) snapshot(run,now);
        if (!run.clip) return null;
        // Seule l'action gagnante est assemblée en MP4, une fois à l'arrivée.
        const {build,label}=run.clip;
        run.clip=null;
        let blob;
        try { blob=build(); }
        catch (err) { console.warn('Assemblage du clip',err); return null; }
        if (!blob) return null;
        const title=run.name+' · '+result;
        const text='VibeLyon — '+title+' · '+label+' • '+(record?'Viens battre mon record !':'À toi de faire mieux !');
        const item={blob,title,text,label};
        recent.unshift(item);
        recent.length=Math.min(3,recent.length);
        changed();
        toast('🎬 '+label+' · Clip prêt dans le menu Clips');
        return item;
      },
    };
  }
  function snapshot(run,now) {
    const at=run.pending ? run.at : now;
    const end=Math.min(now,at+2200);
    try {
      const build=cut(Math.max(run.start,end-7000),end);
      run.pending=false;
      if (build) {
        run.clip={build,label:run.label || 'Franchissement de la ligne'};
      }
    } catch (e) { run.pending=false; console.warn('Clip de course',e); }
  }
  return {
    begin, recent,
    get active(){return !!active;},
    get title(){return active?.name;},
    get action(){return active?.pending && performance.now()-active.at<2150 ? active.label : '';},
    cancel(){if (active) active.clip=null; active=null;},
    tick(now) {
      if (active?.pending && now>=active.at+2600) snapshot(active,now);
    },
  };
}

export function clipButton(item,toast) {
  const btn=document.createElement('button');
  const file=new File([item.blob],'VibeLyon-'+Date.now()+'.mp4',{type:'video/mp4'});
  const data={files:[file],title:item.title,text:item.text};
  const canShare=!!navigator.share && navigator.canShare?.({files:[file]});
  btn.textContent=canShare?'Partager le clip':'Télécharger le MP4';
  btn.onclick=async()=>{
    if (canShare) {
      try { await navigator.share(data); return; }
      catch (err) { if (err.name==='AbortError') return; }
    }
    const a=document.createElement('a');
    a.href=URL.createObjectURL(file);
    a.download=file.name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    toast('🎬 MP4 téléchargé · '+item.text);
  };
  return btn;
}
