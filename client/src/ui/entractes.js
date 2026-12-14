export function interludeView() {
  let el, prop, locked, listeners;
  function panel(mode) {
    el = document.createElement('div');
    el.className = 'entracte ' + mode;
    el.setAttribute('role', 'status');
    document.body.append(el);
  }
  function release() {
    listeners?.abort();
    listeners = null;
    if (locked && !document.pointerLockElement) locked.requestPointerLock()?.catch(() => {});
    locked = null;
  }
  return {
    clear() {
      listeners?.abort();
      locked = null;
      el?.remove();
      el = prop = null;
    },
    pause(hidden) { el.hidden = hidden; },
    show([icon, title]) {
      panel('bonus');
      prop = document.createElement('span');
      prop.textContent = icon;
      el.append(prop, title);
    },
    move(p, sway, bounce, id) {
      const x = (p - 0.5) * 2;
      const spin = id === 'minigun' || id === 'kar98ks' || id === 'famas';
      const travel = id === 'm4' || id === 'sniper' || id === 'akimbo';
      const y = id === 'bazooka' ? 100 - 260 * p : 65 * x * x - bounce * 15;
      prop.style.transform = `translate(${travel ? x * 32 : sway * 6}vw,${y}px) rotate(${spin ? p * 720 : 24 * sway}deg)`;
      el.style.opacity = Math.min(1, (1 - Math.abs(x)) * 5);
    },
    prompt(learned, choose) {
      panel('panne');
      locked = document.pointerLockElement;
      if (locked) document.exitPointerLock();
      listeners = new AbortController();
      const options = { capture: true, signal: listeners.signal };
      el.textContent = 'ENRAYÉ !';
      const button = (label, retry) => {
        const b = document.createElement('button');
        b.textContent = label;
        b.onclick = () => { release(); choose(retry); };
        el.append(b);
        return b;
      };
      const first = button('1 · Regarder dans le canon', false);
      // les deux choix dès la première fois (avant : seule la mauvaise réponse)
      const second = button('2 · TAP RACK', true);
      for (const type of ['mousedown', 'pointerdown', 'touchstart']) {
        el.addEventListener(type, e => e.stopPropagation(), options);
      }
      window.addEventListener('keydown', e => {
        if (e.code !== 'Digit1' && e.code !== 'Digit2') return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) (e.code === 'Digit1' ? first : second || null)?.click();
      }, options);
    },
    card(retry, deluxe) {
      if (!el) panel('pan'); // « regarder dans le canon » : le panneau du choix est déjà parti
      el.replaceChildren();
      el.className = 'entracte ' + (retry ? 'reset' : 'pan');
      const word = document.createElement('strong');
      word.textContent = retry ? (deluxe ? '🖐️  PAF !' : 'CLIC !') : 'PAN !';
      el.append(word);
    },
  };
}
