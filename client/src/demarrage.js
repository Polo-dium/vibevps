// ENTRÉE DU JEU : la progression du compte est posée sur l'appareil AVANT de charger le jeu, dont beaucoup de modules la
// lisent dès leur chargement. Deux secondes et demie au plus : sans réponse, on joue avec ce qu'il y a ici.
import './toiles.js';
import { cadreAJour } from './cadre.js';
import { authGardee, reunirAvecLeCompte, tenirAJour } from './compte/sauvegarde.js';

const auth = authGardee(), attente = new URLSearchParams(location.search).get('cadre') === 'attente'; // (monde préparé derrière un tunnel : l'autre page est déjà à jour)
cadreAJour().then((bon) => (bon ? auth && !attente && reunirAvecLeCompte(auth).catch(() => {}) : new Promise(() => {}))).then(() => { tenirAJour(); return import('./main.js'); });
