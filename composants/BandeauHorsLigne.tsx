import Ionicons from '@expo/vector-icons/Ionicons';
import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { t, useLangue } from '../i18n';

/**
 * Bandeau rouge « Pas de connexion internet », repris de l'app Smart509
 * (app-client/src/components/OfflineNotice.tsx) : meme detection NetInfo,
 * meme rouge, meme icone.
 *
 * Il apparait tout en haut, AU-DESSUS du contenu (et non par-dessus) : les
 * ecrans du POS ont un en-tete colle en haut, qu'un bandeau flottant
 * masquerait. Le contenu descend donc de la hauteur du bandeau, et remonte
 * tout seul des que le reseau revient.
 */

/** Delai avant d'afficher le bandeau. Voir useHorsLigne(). */
const DELAI_AVANT_AFFICHAGE_MS = 1500;

function reseauCoupe(etat: NetInfoState): boolean {
  // isInternetReachable vaut null tant que le test n'est pas termine : on ne
  // previent que quand c'est sur, sinon le bandeau clignoterait au demarrage.
  return etat.isConnected === false || etat.isInternetReachable === false;
}

/**
 * Vrai quand le telephone n'atteint pas internet (ni WiFi, ni donnees mobiles).
 *
 * L'affichage est RETARDE d'une seconde et demie, la disparition est IMMEDIATE.
 * Sur le terrain la 3G tombe une seconde puis revient : sans ce delai, le
 * bandeau clignoterait en permanence et ferait sauter toute la page. Un vrai
 * reseau coupe, lui, dure bien plus de 1,5 s.
 */
export function useHorsLigne(): boolean {
  const [horsLigne, definirHorsLigne] = useState(false);
  const minuterie = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const annulerAttente = () => {
      if (minuterie.current) {
        clearTimeout(minuterie.current);
        minuterie.current = null;
      }
    };

    const arreterEcoute = NetInfo.addEventListener((etat) => {
      if (reseauCoupe(etat)) {
        // Une coupure deja en cours d'observation : on laisse filer le compte
        // a rebours au lieu de le relancer a chaque evenement.
        if (minuterie.current) return;

        minuterie.current = setTimeout(() => {
          minuterie.current = null;
          definirHorsLigne(true);
        }, DELAI_AVANT_AFFICHAGE_MS);
        return;
      }

      annulerAttente();
      definirHorsLigne(false);
    });

    return () => {
      annulerAttente();
      arreterEcoute();
    };
  }, []);

  return horsLigne;
}

/**
 * Appelle `rappel` quand internet revient apres une coupure. Rend la fonction
 * qui arrete d'ecouter, a rendre depuis un useEffect.
 *
 * Sans ca, l'ecran garde les chiffres figes d'avant la coupure : le bandeau
 * disparait, mais les compteurs restent faux jusqu'a ce que le vendeur tire
 * la page vers le bas.
 */
export function surRetourDuReseau(rappel: () => void): () => void {
  let etaitCoupe = false;

  return NetInfo.addEventListener((etat) => {
    const coupe = reseauCoupe(etat);

    if (etaitCoupe && !coupe && etat.isInternetReachable) rappel();

    if (coupe) etaitCoupe = true;
    else if (etat.isInternetReachable) etaitCoupe = false;
  });
}

/**
 * Recharge l'ecran des que le reseau revient.
 *
 * A poser dans CHAQUE ecran qui affiche des donnees du serveur : sans ca, le
 * bandeau disparait mais la page garde les chiffres d'avant la coupure, ou
 * reste vide si elle s'est ouverte sans reseau.
 *
 * Le rappel est lu dans une reference, donc l'appelant n'a pas besoin de
 * useCallback : une simple `async function charger()` de l'ecran convient, et
 * elle voit toujours les derniers filtres choisis (dates, zone, recherche).
 */
export function useRechargerAuRetourDuReseau(rappel: () => void): void {
  const dernierRappel = useRef(rappel);
  dernierRappel.current = rappel;

  useEffect(() => surRetourDuReseau(() => dernierRappel.current()), []);
}

/**
 * Le bandeau lui-meme. `hautInset` est la hauteur de la barre d'etat : le
 * rouge monte jusque sous l'horloge, comme dans Smart509.
 */
export default function BandeauHorsLigne({ hautInset }: { hautInset: number }) {
  useLangue(); // suit la langue choisie sur ce terminal

  return (
    <View
      style={[styles.bandeau, { paddingTop: hautInset + 10 }]}
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
    >
      <Ionicons name="cloud-offline" size={22} color="#fff" />
      <View style={styles.textes}>
        <Text style={styles.titre}>{t('Pas de connexion internet')}</Text>
        <Text style={styles.detail}>
          {t('Connecte-toi au WiFi ou active tes donnees mobiles pour continuer a vendre.')}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bandeau: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#c0392b',
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  textes: {
    flex: 1,
    gap: 2,
  },
  titre: {
    color: '#fff',
    fontWeight: '900',
    fontSize: 15,
  },
  detail: {
    color: '#fff',
    fontSize: 13,
    lineHeight: 18,
  },
});
