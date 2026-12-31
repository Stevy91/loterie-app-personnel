import * as Notifications from 'expo-notifications';
import { AppState, AppStateStatus, Platform } from 'react-native';
import { useEffect, useRef } from 'react';

import { appelApi } from './api';
import { getItem, setItem } from './storage';

/**
 * Le telephone sonne quand un resultat tombe -- et RATTRAPE ce qui est
 * tombe pendant que l'application etait fermee.
 *
 * Ce sont des notifications LOCALES : l'application demande au serveur ce
 * qui est nouveau, puis demande a Android de sonner. Rien ne passe par
 * Firebase, et c'est un choix -- une notification poussee depuis un serveur
 * exigerait un projet Firebase par application, a creer et a maintenir.
 *
 * LA CONTREPARTIE, a dire clairement : application completement fermee, le
 * telephone reste SILENCIEUX au moment du tirage. Rien n'est perdu pour
 * autant : l'heure du dernier resultat annonce est gardee sur l'appareil,
 * si bien qu'a la reouverture tout ce qui est tombe entre-temps sonne d'un
 * coup. Le vendeur ne rate pas un resultat ; il l'apprend en rouvrant.
 *
 * Trois garde-fous valent la peine d'etre notes.
 *
 * 1. L'horloge de reference est celle du SERVEUR, jamais celle du
 *    telephone. Les tablettes de point de vente sont souvent a plusieurs
 *    minutes de decalage ; comparer les deux ferait sauter des resultats ou
 *    les repeterait sans fin.
 *
 * 2. L'heure est gardee PAR COMPTE (cle suffixee de l'identifiant). Sans
 *    cela, un vendeur qui prend la releve d'un autre sur la meme tablette
 *    heriterait des resultats de son collegue, ou pire, n'aurait rien parce
 *    que le precedent les a deja « consommes ».
 *
 * 3. Au-dela de quelques resultats d'un coup, une seule notification qui
 *    les resume. Rouvrir l'application au matin ne doit pas declencher huit
 *    sonneries d'affilee : on les ferme sans les lire, et le but est perdu.
 *
 * Un compte qui se connecte pour la PREMIERE FOIS sur un appareil ne reçoit
 * rien du passe : il n'y a pas d'heure gardee, le serveur se contente de
 * donner la sienne. Deverser la journee ecoulee a la premiere ouverture
 * n'apprendrait rien a personne.
 */

/** Toutes les minutes : assez vif pour un resultat, assez calme pour le reseau. */
const INTERVALLE_MS = 60_000;

const CANAL_ANDROID = 'resultats';

/** Prefixe de la cle de stockage ; l'identifiant du compte est colle derriere. */
const CLE_DERNIERE_ANNONCE = 'derniere_annonce_';

/** Au-dela, on resume au lieu d'enchainer les sonneries. */
const SEUIL_GROUPEMENT = 3;

export type Annonce = {
  id: number;
  loterie: string;
  numero_1: string | null;
  numero_2: string | null;
  numero_3: string | null;
};

// Une notification recue application ouverte doit quand meme s'afficher :
// sans ce reglage, Android l'avale silencieusement et le vendeur ne voit
// rien alors qu'il a l'application sous les yeux.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

async function preparerCanal(): Promise<void> {
  if (Platform.OS !== 'android') return;

  // Sans canal declare, Android 8 et plus n'affiche simplement rien.
  await Notifications.setNotificationChannelAsync(CANAL_ANDROID, {
    name: 'Resultats',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#2563eb',
  });
}

async function autorisee(): Promise<boolean> {
  const actuelle = await Notifications.getPermissionsAsync();
  if (actuelle.granted) return true;

  // Android 13 et plus demande la permission comme pour la camera. Refusee,
  // on n'insiste pas : le systeme ne redemanderait pas de toute facon.
  if (!actuelle.canAskAgain) return false;

  const demandee = await Notifications.requestPermissionsAsync();
  return demandee.granted;
}

function texteDesNumeros(a: Annonce): string {
  return [a.numero_1, a.numero_2, a.numero_3].filter(Boolean).join(' - ');
}

async function sonner(annonce: Annonce): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: annonce.loterie,
      body: texteDesNumeros(annonce),
      sound: true,
    },
    // null = tout de suite.
    trigger: null,
  });
}

/**
 * Plusieurs resultats d'un coup : une seule notification qui les resume.
 *
 * Le detail de chaque tirage est sur l'ecran des resultats ; ce qui compte
 * ici est de dire « il s'est passe quelque chose pendant ton absence », pas
 * de reciter huit series de numeros dans la barre de notifications.
 */
async function sonnerLeGroupe(annonces: Annonce[]): Promise<void> {
  const zones = annonces.map((a) => a.loterie);
  const apercu = zones.slice(0, 3).join(', ');
  const reste = zones.length - 3;

  await Notifications.scheduleNotificationAsync({
    content: {
      title: `${annonces.length} nouveaux resultats`,
      body: reste > 0 ? `${apercu} et ${reste} autre${reste > 1 ? 's' : ''}` : apercu,
      sound: true,
    },
    trigger: null,
  });
}

/**
 * Interroge le serveur et fait sonner ce qui est nouveau.
 *
 * `depuis` est l'horodatage rendu par l'appel precedent. null = ce compte
 * n'a jamais rien annonce sur cet appareil : le serveur repond alors avec
 * sa seule heure, sans resultat. Rend le nouvel horodatage, a conserver
 * pour la fois suivante.
 */
export async function verifierLesResultats(depuis: string | null): Promise<string | null> {
  const chemin = depuis
    ? `/tirages/annonces?depuis=${encodeURIComponent(depuis)}`
    : '/tirages/annonces';

  const reponse = await appelApi(chemin);
  if (!reponse.ok) return depuis;

  const donnees = (await reponse.json()) as { maintenant: string; resultats: Annonce[] };
  const resultats = donnees.resultats ?? [];

  if (resultats.length > SEUIL_GROUPEMENT) {
    await sonnerLeGroupe(resultats);
  } else {
    for (const annonce of resultats) {
      await sonner(annonce);
    }
  }

  return donnees.maintenant ?? depuis;
}

/**
 * Branche la surveillance des resultats, tant que l'utilisateur est connecte.
 *
 * Le minuteur s'arrete quand l'application passe en arriere-plan et repart
 * -- avec un appel immediat -- quand elle revient : continuer a interroger
 * le serveur dans le dos de l'utilisateur viderait la batterie et son
 * forfait pour rien.
 *
 * Prend l'utilisateur entier et non un booleen : l'heure du dernier
 * resultat annonce est gardee par compte (voir le garde-fou 2 en tete de
 * fichier).
 */
export function useNotificationsResultats(utilisateur: { id: number } | null): void {
  const depuis = useRef<string | null>(null);
  const enCours = useRef(false);
  const idUtilisateur = utilisateur?.id ?? null;

  useEffect(() => {
    if (idUtilisateur === null) {
      depuis.current = null;
      return;
    }

    const cle = CLE_DERNIERE_ANNONCE + idUtilisateur;
    let vivant = true;
    let minuterie: ReturnType<typeof setInterval> | null = null;

    const verifier = async () => {
      // Un reseau lent peut faire trainer un appel au-dela de la minute :
      // sans ce verrou, les appels s'empileraient et le meme resultat
      // sonnerait plusieurs fois.
      if (enCours.current || !vivant) return;
      enCours.current = true;
      try {
        const nouveau = await verifierLesResultats(depuis.current);
        depuis.current = nouveau;

        // Ecrit APRES avoir sonne, et non avant : si l'application est tuee
        // entre les deux, le resultat resonnera a la prochaine ouverture.
        // Une sonnerie en double se remarque a peine ; un resultat avale en
        // silence, lui, ne se rattrape jamais.
        if (nouveau) await setItem(cle, nouveau);
      } catch {
        // Reseau coupe, serveur indisponible : on retentera dans une
        // minute. Rien a dire a l'utilisateur, le bandeau hors ligne s'en
        // charge deja.
      } finally {
        enCours.current = false;
      }
    };

    const demarrer = () => {
      if (minuterie) return;
      minuterie = setInterval(verifier, INTERVALLE_MS);
    };

    const arreter = () => {
      if (!minuterie) return;
      clearInterval(minuterie);
      minuterie = null;
    };

    const surChangementEtat = (etat: AppStateStatus) => {
      if (etat === 'active') {
        // Rattrapage immediat : ce qui est tombe pendant que l'ecran etait
        // eteint doit s'afficher des le retour, sans attendre la minute.
        void verifier();
        demarrer();
      } else {
        arreter();
      }
    };

    void (async () => {
      await preparerCanal();
      if (!(await autorisee()) || !vivant) return;

      // LE RATTRAPAGE est ici. On repart de l'heure gardee sur l'appareil,
      // et non de zero : le premier appel apres l'ouverture annonce donc
      // tout ce qui est tombe pendant que l'application etait fermee.
      //
      // Rien de garde (premiere connexion de ce compte sur cet appareil) :
      // le serveur repond avec sa seule heure, sans resultat.
      depuis.current = await getItem(cle);
      if (!vivant) return;

      await verifier();
      if (vivant) demarrer();
    })();

    const abonnement = AppState.addEventListener('change', surChangementEtat);

    return () => {
      vivant = false;
      arreter();
      abonnement.remove();
    };
  }, [idUtilisateur]);
}
