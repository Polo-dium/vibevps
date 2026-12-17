// Un meilleur passage par épreuve, trois fichiers au maximum en mémoire.
// Les timestamps sont ceux de performance.now(), comme dans clips.js.
export function raceHighlights({ enabled, cut, toast, changed }) {
  const recent=[];
  let active=null;
  function begin(name) {
    if (!enabled()) return null;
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
      abort() { if (active===run) active=null; },
      finish(result,record=false) {
        if (active!==run) return null;
        const now=performance.now();
        active=null;
        if (run.pending || !run.clip) snapshot(run,now);
        if (!run.clip) return null;
        const {blob,label}=run.clip;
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
      const blob=cut(Math.max(run.start,end-7000),end);
      run.pending=false;
      if (blob) {
        run.clip={blob,label:run.label || 'Franchissement de la ligne'};
      }
    } catch (e) { run.pending=false; console.warn('Clip de course',e); }
  }
  return {
    begin, recent,
    get active(){return !!active;},
    get title(){return active?.name;},
    get action(){return active?.pending && performance.now()-active.at<2150 ? active.label : '';},
    cancel(){active=null;},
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
