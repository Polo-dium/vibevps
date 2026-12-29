// LA PAIRE D'ARMES (PUR, tools/test-paire.mjs) : deux places, une seule en main. Prendre une arme qui n'y est pas la met
// dans la place qu'on tient — sauf si l'autre est encore vide.
export function creerPaire(garde) {
  const ids = Array.isArray(garde) ? [...new Set(garde.filter((x) => typeof x === 'string'))].slice(0, 2) : [];
  if (!ids.length) ids.push('ak', 'pistolet');
  let main = 0;
  return {
    ids,
    prendre(id) {
      const i = ids.indexOf(id);
      if (i >= 0) main = i;
      else if (ids.length < 2) { ids.push(id); main = 1; }
      else ids[main] = id;
    },
    /** l'arme de l'autre place, si on la possède ; sinon une autre de l'arsenal */
    autre(cur, arsenal) {
      const i = ids.indexOf(cur), n = ids.find((x, j) => j !== i && x !== cur && arsenal.includes(x));
      return n ?? arsenal.find((x) => x !== cur) ?? null;
    },
  };
}
