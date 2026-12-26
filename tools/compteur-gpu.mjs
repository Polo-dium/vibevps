// Mémoire graphique réelle (octets vivants des tampons et des textures WebGL), à passer à page.addInitScript.
export function compteurGpu() {
  window.__gpu = { buf: 0, tex: 0, nbuf: 0, ntex: 0 };
  {
    const P = WebGL2RenderingContext.prototype, sizes = new WeakMap(), tsz = new WeakMap();
    const bound = new WeakMap();
    const oBind = P.bindBuffer, oData = P.bufferData, oDel = P.deleteBuffer;
    P.bindBuffer = function (t, b) { (bound.get(this) ?? bound.set(this, {}).get(this))[t] = b; return oBind.call(this, t, b); };
    P.bufferData = function (t, d, u, ...r) {
      const b = bound.get(this)?.[t];
      const n = typeof d === 'number' ? d : d?.byteLength ?? 0;
      if (d && typeof d === 'object') (window.__up ??= new Map()).set(d, n);
      if (b) { window.__gpu.buf += n - (sizes.get(b) ?? 0); if (!sizes.has(b)) window.__gpu.nbuf++; sizes.set(b, n); }
      return oData.call(this, t, d, u, ...r);
    };
    P.deleteBuffer = function (b) { if (b && sizes.has(b)) { window.__gpu.buf -= sizes.get(b); window.__gpu.nbuf--; sizes.delete(b); } return oDel.call(this, b); };
    const tb = new WeakMap();
    const oBT = P.bindTexture, oTS = P.texStorage2D, oTI = P.texImage2D, oDT = P.deleteTexture, oTS3 = P.texStorage3D;
    P.bindTexture = function (t, x) { (tb.get(this) ?? tb.set(this, {}).get(this))[t] = x; return oBT.call(this, t, x); };
    const add = (gl, t, n) => { const x = tb.get(gl)?.[t]; if (!x) return; window.__gpu.tex += n - (tsz.get(x) ?? 0); if (!tsz.has(x)) window.__gpu.ntex++; tsz.set(x, n); if (n > 3e6) (window.__gpu.gros ??= []).push([window.__gpu.dim, (n / 1e6).toFixed(0) + ' Mo', new Error().stack.split('\n').slice(3, 12).map((l) => l.trim().replace(/^at /, '').replace(/\(?http.*\/(.*?)(\?.*?)?(:\d+):\d+\)?/, '$1$3')).join(' < ')]); };
    P.texStorage2D = function (t, lv, f, w, h) { window.__gpu.dim = `${w}x${h}`; add(this, t, w * h * 4 * (lv > 1 ? 1.33 : 1) * (t === this.TEXTURE_CUBE_MAP ? 6 : 1)); return oTS.apply(this, arguments); };
    P.texStorage3D = function (t, lv, f, w, h, dd) { add(this, t, w * h * dd * 4); return oTS3.apply(this, arguments); };
    P.texImage2D = function (t, lv, f, a, b) { if (lv === 0 && typeof a === 'number' && typeof b === 'number') add(this, t === this.TEXTURE_2D ? t : this.TEXTURE_CUBE_MAP, a * b * 4); return oTI.apply(this, arguments); };
    P.deleteTexture = function (x) { if (x && tsz.has(x)) { window.__gpu.tex -= tsz.get(x); window.__gpu.ntex--; tsz.delete(x); } return oDT.call(this, x); };
  }
}
