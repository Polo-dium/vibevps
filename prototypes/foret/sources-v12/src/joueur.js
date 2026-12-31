// Commandes, état partagé, interaction, monture et rencontres ordinaires.
var musique = el("musique");
function jouerRepos() {
  if (!musique.play || musique.muted) return;
  musique.currentTime = 0;
  musique.play().catch(() => {});
}
el("son").onclick = () => {
  musique.muted = !musique.muted;
  el("son").textContent = musique.muted
    ? "Activer la musique"
    : "Couper la musique";
  if (!musique.muted && t < repos) {
    jouerRepos();
  }
};
el("braise").onclick = etincelle;
el("saut").onclick = bond;
el("faille").onclick = franchir;
var touches = new Set();
var pris = new Set();
var pad = el("pad");
var carnet = el("carnet");
var action = el("action");
var angle = 0;
var inclinaison = 0.49;
var x = 0;
var z = 100;
var dx = 0;
var dz = 0;
var doigt = null;
var regard = null;
var px;
var py;
var vie = 74;
var monture = null;
var appel = null;
var cible = null;
var invocation = null;
var t = 0;
var fin = 0;
var termine = false;
var soin = 0;
var petale = false;
try {
  petale = localStorage.getItem("lyon_fleur_couzon") === "1";
} catch {}
function dit(s, delai = 3) {
  el("note").textContent = s;
  fin = t + delai;
}
function retour() {
  dive = null;
  glob = shot = null;
  cycle = 0;
  awake = 0;
  sparked = false;
  caveVisit = false;
  perchoir = -1;
  altitude = 0;
  verticale = 0;
  enVol = false;
  repos = 0;
  musique.pause?.();
  for (let i of foyers.values()) peindre(i, 6526841);
  foyers.clear();
  x = 0;
  z = 100;
  angle = 0;
  inclinaison = 0.49;
  vie = 100;
  monture = null;
  invocation = null;
  cible = null;
  magie.visible = false;
  for (let i of faune) {
    [i.x, i.z] = i.depart;
    i.etat = "veille";
    i.chrono = 0;
  }
  dit("Au seuil • Tes éclats sont conservés.");
}
function pause() {
  touches.clear();
  relache();
  regard = null;
}
el("aide").onclick = () => {
  pause();
  carnet.showModal();
};
el("fermer").onclick = () => carnet.close();
el("retour").onclick = () => {
  retour();
  carnet.close();
};
onkeydown = (i) => {
  carnet.open ||
    (!i.repeat &&
      i.key === " " &&
      (monture || canDive()) &&
      (i.preventDefault(), bond()),
    !i.repeat && i.key.toLowerCase() === "g" && bloomAction(),
    !i.repeat && i.key.toLowerCase() === "f" && etincelle(),
    !i.repeat && i.key.toLowerCase() === "r" && franchir(),
    i.key.toLowerCase() === "e" && !i.repeat && agir(),
    touches.add(i.key.toLowerCase()));
};
onkeyup = (i) => touches.delete(i.key.toLowerCase());
function relache() {
  doigt = null;
  dx = dz = 0;
  pad.firstElementChild.style.transform = "";
}
onblur = () => {
  touches.clear();
  relache();
  regard = null;
};
pad.onpointerdown = (i) => {
  doigt = i.pointerId;
  pad.setPointerCapture(doigt);
  pad.onpointermove(i);
};
pad.onpointermove = (i) => {
  if (i.pointerId !== doigt) return;
  let e = pad.getBoundingClientRect(),
    valeur56 = i.clientX - e.left - 52,
    n = i.clientY - e.top - 52,
    s = Math.max(36, hypot(valeur56, n));
  dx = valeur56 / s;
  dz = n / s;
  pad.firstElementChild.style.transform =
    "translate(" + dx * 35 + "px," + dz * 35 + "px)";
};
pad.onlostpointercapture = relache;
rendu.domElement.onpointerdown = (i) => {
  regard = i.pointerId;
  px = i.clientX;
  py = i.clientY;
  rendu.domElement.setPointerCapture(regard);
};
rendu.domElement.onlostpointercapture = () => (regard = null);
rendu.domElement.onpointermove = (i) => {
  if (i.pointerId === regard) {
    angle -= (i.clientX - px) * 0.005;
    inclinaison = T.MathUtils.clamp(
      inclinaison - (i.clientY - py) * 0.005,
      -1.35,
      1.35,
    );
    px = i.clientX;
    py = i.clientY;
  }
};
var tactile = getComputedStyle(pad).display !== "none";
var touche = (...i) => Number(i.some((e) => touches.has(e)));
function distance(b) {
  return hypot(x - b.x, z - b.z);
}
function changer(b, etat, delai = 0) {
  b.etat = etat;
  b.chrono = delai;
}
function agir() {
  if (!(carnet.open || invocation || enHauteur())) {
    if (monture) {
      let i = monture;
      monture = null;
      i.x = x - 3 * sin(angle);
      i.z = z - 3 * cos(angle);
      separer(i, 0.65);
      changer(i, "ami");
      dit("Le Veilleur reste près de toi.");
      return;
    }
    if (cible && cible.etat === "face" && distance(cible) < 5) {
      invocation = cible;
      changer(cible, "sort", 2.4);
      pause();
      dit(
        cible === premier
          ? "« Par la sève et le courant, je jure de veiller avec toi. »"
          : "« Que la rivière se souvienne de nos deux noms. »",
        2.4,
      );
    } else {
      if (cible && cible.lie && distance(cible) < 5) {
        monture = cible;
        inclinaison = -0.075;
        dit("Dirige le Veilleur avec les commandes de marche.");
      } else {
        if (appel) {
          appel.x = x - 3.6 * sin(angle);
          appel.z = z - 3.6 * cos(angle);
          separer(appel, 0.6);
          changer(appel, "ami");
        }
      }
    }
  }
}
action.onclick = agir;
function separer(p, marge) {
  for (const [a, b, r] of murs) {
    if (Math.abs(a - p.x) > r + marge || Math.abs(b - p.z) > r + marge)
      continue;
    const d = hypot(a - p.x, b - p.z);
    if (d < r + marge) {
      p.x = a + (d ? (p.x - a) / d : 1) * (r + marge);
      p.z = b + (d ? (p.z - b) / d : 0) * (r + marge);
    }
  }
  const k = Math.max(1, hypot(p.x, p.z) / 149);
  p.x /= k;
  p.z /= k;
}
function rencontre(animal, dt, enMouvement) {
  if (animal === premier && !animal.lie && animal !== invocation)
    return wakeGuard(animal, dt, enMouvement);
  let ecart = distance(animal);
  animal.racine.visible = ecart < 56;
  if (ecart >= 56) {
    animal.lie || changer(animal, "veille");
    return;
  }
  animal.chrono -= dt;
  let directionX = (x - animal.x) / (ecart || 1),
    directionZ = (z - animal.z) / (ecart || 1),
    vitesse = 0;
  if (chaleur(animal.x, animal.z) && animal !== invocation) {
    changer(animal, "veille", 2);
    vitesse = -6;
  } else if (animal.douce) {
    if (ecart < 1.97 && ecart > 0.01) {
      animal.x = x - directionX * 2.08;
      animal.z = z - directionZ * 2.08;
      separer(animal, 0.12);
    }
    if (ecart < 16 && ecart > 2.75) {
      vitesse = Math.min(5, (ecart - 2.68) * 4);
      changer(animal, "course");
    } else {
      if (ecart <= 2.75) {
        changer(animal, "accueil");
        if (vie < 100 && t > soin && !enHauteur()) {
          vie = Math.min(100, vie + 13);
          soin = t + 0.9;
          if (
            !invocation &&
            !faune.some((a) => ["face", "charge"].includes(a.etat))
          ) {
            dit("Une Oreille-de-lune te soigne ✧", 1.25);
          }
        }
      } else {
        changer(animal, "veille");
      }
    }
  } else if (!animal.lie && !monture && !invocation && t >= repos) {
    animal.etat === "veille" &&
      ecart < 19 &&
      animal.chrono <= 0 &&
      (changer(animal, "alerte", 1.15 - 0.1 * vagues),
      dit("Un Veilleur baisse les cornes… Reste immobile.", 1.2));
    animal.etat === "alerte" &&
      animal.chrono <= 0 &&
      (changer(animal, "charge", 3.4),
      (animal.fuite = false),
      dit("Ne bouge plus.", 2));
    if (animal.etat === "charge") {
      enMouvement && (animal.fuite = true);
      if (ecart <= 4.64) {
        if (animal.fuite) {
          vie = Math.max(0, vie - 36);
          apaiser();
          changer(animal, "recul", 1.4);
          dit("Le choc te repousse. Reste immobile dès la charge.");
          x += directionX * 2;
          z += directionZ * 2;
          if (vie === 0) {
            retour();
            repos = t + 24;
            return;
          }
        } else {
          if (ecart < 4.2) {
            animal.x = x - directionX * 4.4;
            animal.z = z - directionZ * 4.4;
            separer(animal, 0.35);
          }
          changer(animal, "face", 7);
          dit("Il attend ta voix.", 7);
        }
      } else if (animal.chrono < 0) {
        changer(animal, "veille", 2);
      } else {
        vitesse = 13 + 2 * vagues;
      }
    } else if (
      animal.etat === "face" &&
      (enMouvement || animal.chrono < 0 || ecart > 5.1)
    ) {
      changer(animal, "recul", 1.5);
      dit("Le Veilleur reprend son élan.", 1.6);
    } else {
      if (animal.etat === "recul") {
        vitesse = -5;
        if (animal.chrono < 0) {
          changer(animal, "veille", 1.2);
        }
      }
    }
  } else if (!animal.lie && animal !== invocation) {
    changer(animal, "veille");
  }
  animal.x += directionX * vitesse * dt;
  animal.z += directionZ * vitesse * dt;
  if (vitesse) {
    separer(animal, animal.douce ? 0.12 : 0.35);
  }
  animal.racine.rotation.y = Math.atan2(directionX, directionZ);
  posture(animal, t, dt, vitesse);
}
