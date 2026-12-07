import { API_URL } from './config';
import { obtenirToken } from './auth';
import { fetchAvecTimeout } from './fetchAvecTimeout';

/**
 * Le serveur a repondu, et il a refuse : limite de mise depassee, zone fermee,
 * solde insuffisant... Son message explique pourquoi et doit arriver tel quel
 * au vendeur.
 *
 * A distinguer d'une panne de reseau, ou l'app ne sait justement PAS ce que le
 * serveur a fait -- il a pu enregistrer la fiche sans pouvoir le dire. Les
 * deux demandent au vendeur des gestes opposes : corriger sa saisie d'un cote,
 * aller verifier la liste des fiches de l'autre.
 */
export class ErreurServeur extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ErreurServeur';
  }
}

/**
 * Cette erreur vient-elle du serveur (et non du reseau) ?
 *
 * On ne se fie pas au seul « instanceof » : une classe qui herite d'Error
 * perd cette verification des que le code est transpile vers une cible
 * ancienne, en silence. Le nom, lui, survit. Se tromper ici afficherait
 * « pas de connexion » a un vendeur dont la mise depasse simplement la
 * limite -- il chercherait son reseau au lieu de corriger sa fiche.
 */
export function estErreurServeur(e: unknown): e is ErreurServeur {
  return e instanceof ErreurServeur || (e as any)?.name === 'ErreurServeur';
}

/** Delai du test de presence du serveur : court, le vendeur attend. */
const DELAI_TEST_RESEAU_MS = 5000;

/**
 * Le serveur repond-il, maintenant ?
 *
 * A poser AVANT tout envoi qui CREE une fiche (vente, rejeu) : sans reseau,
 * rien ne part, donc rien ne peut etre enregistre, et le vendeur n'a aucun
 * doute a lever.
 *
 * On interroge le serveur lui-meme et non l'etat du wifi : un POS accroche a
 * une borne sans internet se declare « connecte » alors qu'aucun appel ne
 * passe. C'est le cas courant en bord de route.
 *
 * Cela retrecit la fenetre, sans la fermer : si la coupure survient apres le
 * depart de la requete, le serveur peut l'avoir recue et enregistre la fiche
 * sans que l'app le sache. C'est pour ce cas-la que l'echec d'envoi renvoie
 * le vendeur vers « Liste Fiches » au lieu de lui dire de reessayer.
 */
export async function serveurJoignable(): Promise<boolean> {
  try {
    // N'importe quelle reponse suffit, meme une erreur : elle prouve que le
    // reseau passe. On ne regarde PAS si elle est bonne -- sinon une panne
    // passagere de cet appel-la empecherait toute vente, alors que la
    // connexion est la.
    await appelApi('/configuration', {}, DELAI_TEST_RESEAU_MS);
    return true;
  } catch {
    // Rien n'est revenu, ou le delai est passe : pas de reseau.
    return false;
  }
}

// Gestionnaire appele quand la session n'est plus valide : compte suspendu
// (403 + compte_suspendu) OU token revoque/expire (401). App.tsx l'enregistre
// pour deconnecter aussitot vers l'ecran de login.
let gestionnaireSuspension: (() => void) | null = null;
// Garde one-shot : evite de declencher plusieurs deconnexions (et plusieurs
// alertes) quand plusieurs appels echouent en meme temps.
let sessionDejaInvalidee = false;

export function definirGestionnaireSuspension(cb: (() => void) | null): void {
  gestionnaireSuspension = cb;
  if (cb) {
    // Nouvelle session active (login) : on reactive la detection.
    sessionDejaInvalidee = false;
  }
}

function signalerSessionInvalide(): void {
  if (sessionDejaInvalidee) return;
  sessionDejaInvalidee = true;
  gestionnaireSuspension?.();
}

async function verifierSession(reponse: Response): Promise<void> {
  // Token revoque (reseau suspendu -> tokens supprimes) ou expire : le serveur
  // repond 401. Sans ca, le sous-agent restait "connecte" et l'app plantait.
  if (reponse.status === 401) {
    signalerSessionInvalide();
    return;
  }

  // Compte suspendu signale explicitement par le backend.
  if (reponse.status === 403) {
    try {
      const data = await reponse.clone().json();
      if (data?.compte_suspendu) {
        signalerSessionInvalide();
      }
    } catch {
      // Reponse 403 sans corps JSON exploitable : on ignore.
    }
  }
}

export async function appelApi(
  chemin: string,
  options: RequestInit = {},
  // Certains appels meritent plus que le delai par defaut : enregistrer une
  // fiche de plusieurs centaines de mises prend du temps au serveur, et
  // abandonner trop tot faisait reessayer le vendeur alors que la fiche etait
  // deja enregistree.
  delaiMs?: number,
): Promise<Response> {
  const token = await obtenirToken();

  const reponse = await fetchAvecTimeout(`${API_URL}${chemin}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  }, delaiMs);

  if (reponse.ok) {
    // Reponse valide : la session est bien active, on re-arme la detection
    // (utile apres une reconnexion suivant une suspension precedente).
    sessionDejaInvalidee = false;
  } else {
    await verifierSession(reponse);
  }
  return reponse;
}

// Pour l'upload de fichiers (multipart) : pas de Content-Type force,
// le navigateur/RN doit definir lui-meme la boundary du FormData.
export async function appelApiFichier(chemin: string, formData: FormData): Promise<Response> {
  const token = await obtenirToken();

  return fetchAvecTimeout(`${API_URL}${chemin}`, {
    method: 'POST',
    body: formData,
    headers: {
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  }, 30000);
}
