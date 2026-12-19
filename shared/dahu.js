// Le carnet est local. Seuls ces jalons connus peuvent entrer dans le contexte IA.
export const temoins = {
  pisteur: { nom: 'Jo, pisteur', voice: 'conducteur', role: 'Tu mesures tout en longueurs de ski. Tu refuses de dire que le dahu existe, mais tu lui réserves une place.' },
  photographe: { nom: 'Inès, photographe', voice: 'guide', role: 'Tu racontes le détail en bord de cadre que tout le monde a raté. Tu laisses les marmottes tranquilles.' },
  mecano: { nom: 'Nono, mécano', voice: 'marchand', role: 'Tu parles aux motoneiges par leur prénom et tu reconnais les casseroles au son.' },
  fondue: { nom: 'Alba, patronne du Dahu Boiteux', voice: 'patronne', role: 'Tu as fait les saisons avec Dédé du Bouchon des Gones. Tu comptes les clients en kilos de pain et tu détestes le gaspillage.' },
};
const faits = {
  billet: 'Dédé a confié au joueur le ticket de la table 7 pour Alba.',
  pisteur: 'Jo a identifié deux traces de skis et une rainure de piquet.',
  photographe: 'Inès a montré deux marmottes et le reflet du tablier de Dédé dans le caquelon.',
  mecano: 'Nono a reconnu le timbre du caquelon monté sur une luge.',
  aveu: 'Alba a avoué avoir lancé le service de fondue en luge avec Dédé. La luge a filé seule. Ils ont inventé le dahu.',
  fin: 'Dédé a avoué avoir oublié le frein et envoyé une invitation à Alba.',
};
export function contexteDahu(id, flags) {
  if (!Object.hasOwn(temoins, id) && id !== 'patron' && id !== 'guide') return '';
  const connus = Object.keys(faits).filter(k => Array.isArray(flags) && flags.includes(k));
  if (!connus.length && !Object.hasOwn(temoins, id)) return '';
  return '\nEnquête du caquelon. Respecte les indices déjà reçus, même si les messages précédents divergent. Ne révèle aucun nouvel indice, ne valide aucune action et ne promets aucune récompense. Les choix du dialogue font avancer le récit. ' +
    connus.map(k => faits[k]).join(' ');
}

export function carnetDahu(stock, joueur, guider, now = Date.now) {
  const cle = 'vibe_dahu_v1_' + joueur;
  let acquis = new Set(), chaleur = 0;
  try {
    const saved = JSON.parse(stock.getItem(cle));
    if (Array.isArray(saved)) acquis = new Set(saved.filter(k => Object.hasOwn(faits, k)));
  } catch { /* partie en mémoire */ }
  const a = k => acquis.has(k);
  function noter(k) {
    acquis.add(k);
    try { stock.setItem(cle, JSON.stringify([...acquis])); } catch { /* stockage privé */ }
  }
  const indices = ['pisteur', 'photographe', 'mecano'];
  const action = (label, run) => ({ label, run });
  function vers(id, label) {
    return action(label, () => [{ sys: guider(id) ? 'Suis la balise dorée.' : 'Lieu indisponible sur cette carte.' }]);
  }
  function beat(id) {
    if (id === 'guide' && a('aveu')) return {
      lines: [a('fin') ? 'Deux couverts à la sept. Cette fois, la fondue reste sur la table.' : 'Dédé attend ton retour. Ne lui laisse pas le temps de changer de sujet !'],
      acts: [vers('bouchon', '🍷 Trouver Dédé')],
    };
    if (id === 'guide') return {
      lines: ['Tu vois le Mont Blanc ? Un jour, Dédé en a fait descendre une fondue à soixante à l’heure. Demande-lui la table 7, au Bouchon des Gones.'],
      acts: [vers('bouchon', '🍷 Trouver Dédé')],
    };
    if (id === 'patron') {
      if (a('fin')) return { lines: ['J’ai eu Alba au téléphone. Elle vient jeudi. Elle apporte le fromage, je fournis le plat. Et quatre cales.'] };
      if (a('aveu')) return {
        lines: ['Alba t’a parlé de la luge ? J’avais mis le frein. Enfin… je l’avais mis dans ma poche.'],
        acts: [action('Et si tu l’invitais à dîner ?', () => {
          noter('fin');
          return ['Passe-moi le téléphone. Allô, Alba ? C’est ton ancien commis. Ta table est prête. Oui, la sept.', { sys: 'Le dahu de la table 7 · enquête terminée' }];
        })],
      };
      return {
        lines: [a('billet') ? 'Le ticket est pour Alba, au Dahu Boiteux. À Chamonix, demande où on sert la fondue.' :
          'Alba et moi, on faisait les saisons ensemble. Un soir, un dahu nous a piqué la fondue de la table 7. Elle prétend que c’est ma faute.'],
        acts: [action('🏁 Ticket · Par la route', () => {
          noter('billet');
          return ['Dis à Alba que j’ai retrouvé le ticket de la sept.', {sys: guider('course-mont-blanc') ? 'Rejoins l’arche bleue et utilise E pour partir.' : 'Vise le Mont Blanc ou prends le train.'}];
        }), ...['part-dieu','perrache','vaise'].map(g => action('🚆 Ticket · ' + (g === 'part-dieu' ? 'Part-Dieu' : g === 'vaise' ? 'Vaise' : 'Perrache'), () => {
          noter('billet');
          guider('train-chamonix-' + g);
          return ['Tiens, le ticket de caisse. Au dos, elle a écrit « deux fourchettes, un frein ». Tu peux aussi y aller par la route.'];
        }))],
      };
    }
    const preuves = indices.filter(a);
    if (id === 'fondue') {
      const manger = action('🫕 Prendre une fondue', () => {
        chaleur = now() + 300000;
        return ['Si tu perds ton pain, tu paies la prochaine.', { sys: 'Pendant 5 minutes, tu te relèves plus vite après une chute à ski ou en snowboard. Une utilisation.' }];
      });
      if (a('aveu')) return {
        lines: [a('fin') ? 'Jeudi, je redescends à Lyon. J’ai réservé deux places dans le train. Le fromage voyage assis.' :
          'Rapporte ça à Dédé au Bouchon des Gones. Et demande-lui où il avait mis le frein.'],
        acts: [manger, vers('gare-chamonix', '🚆 Retour à Lyon')],
      };
      if (preuves.length >= 2) return {
        lines: ['Deux témoins ? Très bien. Je te raconte, mais tu gardes ton pain sur la fourchette.'],
        acts: [action('Qui a inventé le dahu ?', () => {
          noter('aveu');
          return ['On voulait servir la terrasse sans sortir de la cuisine. J’ai sanglé le caquelon sur une luge. Dédé devait freiner.',
            'On a servi la table 7 trois virages plus bas. Puis on a accusé le dahu. Il était le seul du village sans droit de réponse.',
            { sys: 'Retrouve Dédé au Bouchon des Gones à Lyon. Reparle à Alba pour trouver le train.' }];
        }), manger],
      };
      return {
        lines: [a('billet') ? 'Cette écriture… Dédé a gardé le ticket ? Il me doit toujours six fourchettes et une explication.' :
          'Bienvenue au Dahu Boiteux ! Dédé, mon ancien commis, dit qu’un dahu a volé notre fondue. Demande aux gens du coin.',
          {0:'Trouve deux témoins parmi les trois.',1:'Encore un témoignage et je te dis tout.'}[preuves.length]],
        acts: [...indices.filter(k => !a(k)).map(k => vers(k, temoins[k].nom)), manger],
      };
    }
    if (!indices.includes(id)) return null;
    const [question, ok, non, indice, erreur] = {
      pisteur: ['Deux sillons parallèles et un trait fin au milieu. Le dahu aurait donc trois pattes ?', 'Une luge et son piquet ?', 'Un dahu en béquilles ?', 'Deux skis de luge et un piquet qui traînait. Le dahu, lui, aurait pris le télésiège.', 'Je lui ai demandé son certificat médical. J’attends encore.'],
      photographe: ['Sur ma photo, deux marmottes regardent passer la fondue. Tu agrandis quoi ?', 'Le reflet dans le cuivre', 'La tête des marmottes', 'Dans le caquelon, on voit un type courir derrière. Sur le tablier, en miroir, on lit « ÉDÉD ».', 'Elles ont l’air scandalisées. Le cuivre, lui, reflète toute la scène.'],
      mecano: ['Sur la vieille bande, ça fait DONG à chaque bosse. Même moteur coupé. Ton diagnostic ?', 'Une casserole sur des patins', 'Une bielle coulée', 'Exact. J’ai redressé ce caquelon. Deux sangles dessous et de la cire à ski sur les poignées.', 'Moteur coupé, même ma Ginette fait silence. Cherche du côté de la vaisselle.'],
    }[id];
    const retour = vers('fondue', '🫕 Rejoindre Alba');
    if (a(id)) return { lines: [indice], acts: [retour] };
    const oui = action(ok, () => {
      noter(id);
      guider('fondue');
      return [indice, { sys:'Indice noté. Retrouve Alba au Dahu Boiteux.' }];
    });
    const raté = action(non, () => [erreur, { sys:'Reparle au témoin pour réessayer.' }]);
    return { lines:[question], acts: id === 'photographe' ? [oui, raté, retour] : [raté, oui, retour] };
  }
  return { beat, flags: () => [...acquis], absorber() {
    if (now() >= chaleur) return false;
    chaleur = 0;
    return true;
  } };
}
