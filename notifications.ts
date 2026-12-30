import * as Notifications from 'expo-notifications';
import { AppState, AppStateStatus, Platform } from 'react-native';
import { useEffect, useRef } from 'react';

import { appelApi } from './api';

/**
 * Le telephone sonne quand un resultat tombe.
 *
 * Ce sont des notifications LOCALES : l'application demande au serveur ce
 * qui est nouveau, puis demande a Android de sonner. Rien ne passe par
 * Firebase, et c'est un choix -- une notification poussee depuis un serveur
 * exigerait un projet Firebase par application, a creer et a maintenir,
 * pour un gain limite dans ce metier : la tablette d'un point de vente
 * reste ouverte sur l'application toute la journee.
 *
 * La contrepartie est claire : application completement fermee, rien ne
 * sonne. Le vendeur verra le resultat en la rouvrant.
 *
 * Deux garde-fous valent la peine d'etre notes.
 *
 * 1. L'horloge de reference est celle du SERVEUR, jamais celle du
 *    telephone. Les tablettes de point de vente sont souvent a plusieurs
 *    minutes de decalage ; comparer les deux ferait sauter des resultats ou
 *    les repeterait sans fin.
 *
 * 2. Le premier appel apres l'ouverture n'annonce rien (le serveur s'en
 *    charge, voir /api/tirages/annonces). Ouvrir l'application a 20 h ne
 *    doit pas declencher dix sonneries pour la journee ecoulee.
 */

/** Toutes les minutes : assez vif pour un resultat, assez calme pour le reseau. */
const INTERVALLE_MS = 60_000;

const CANAL_ANDROID = 'resultats';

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
 * Interroge le serveur et fait sonner ce qui est nouveau.
 *
 * `depuis` est l'horodatage rendu par l'appel precedent. Rend le nouvel
 * horodatage, a conserver pour la fois suivante.
 */
export async function verifierLesResultats(depuis: string | null): Promise<string | null> {
  const chemin = depuis
    ? `/tirages/annonces?depuis=${encodeURIComponent(depuis)}`
    : '/tirages/annonces';

  const reponse = await appelApi(chemin);
  if (!reponse.ok) return depuis;

  const donnees = (await reponse.json()) as { maintenant: string; resultats: Annonce[] };

  for (const annonce of donnees.resultats ?? []) {
    await sonner(annonce);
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
 */
export function useNotificationsResultats(connecte: boolean): void {
  const depuis = useRef<string | null>(null);
  const enCours = useRef(false);

  useEffect(() => {
    if (!connecte) {
      // Deconnexion : on repart de zero, sinon le compte suivant recevrait
      // les resultats tombes pendant l'absence du precedent.
      depuis.current = null;
      return;
    }

    let vivant = true;
    let minuterie: ReturnType<typeof setInterval> | null = null;

    const verifier = async () => {
      // Un reseau lent peut faire trainer un appel au-dela de la minute :
      // sans ce verrou, les appels s'empileraient et le meme resultat
      // sonnerait plusieurs fois.
      if (enCours.current || !vivant) return;
      enCours.current = true;
      try {
        depuis.current = await verifierLesResultats(depuis.current);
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

      // Premier passage : il ne sonne pas, il pose seulement l'heure de
      // reference du serveur.
      await verifier();
      if (vivant) demarrer();
    })();

    const abonnement = AppState.addEventListener('change', surChangementEtat);

    return () => {
      vivant = false;
      arreter();
      abonnement.remove();
    };
  }, [connecte]);
}
