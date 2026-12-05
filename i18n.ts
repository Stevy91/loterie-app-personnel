import { useEffect, useState } from 'react';

import { getItem, setItem } from './storage';
import { KREYOL } from './traductions/kreyol';

/**
 * Francais ou kreyol, au choix du vendeur.
 *
 * LE FRANCAIS SERT DE CLE. t('Entrer') rend « Antre » en kreyol, et « Entrer »
 * tel quel si la phrase n'est pas encore traduite. Une traduction oubliee
 * laisse donc du francais a l'ecran, jamais un libelle vide ni une cle
 * technique du genre « ecran.vente.bouton ».
 *
 * C'est ce qui rend la traduction faisable par morceaux : on peut livrer la
 * moitie des ecrans sans casser l'autre moitie.
 *
 * Le choix vit sur LE TERMINAL, pas sur le compte : deux vendeurs qui se
 * relaient sur le meme POS ne se changent pas la langue l'un a l'autre, et un
 * vendeur qui se connecte ailleurs retrouve la langue de ce poste-la.
 */

export type Langue = 'fr' | 'ht';

const CLE_LANGUE = 'langue_interface';

let langueCourante: Langue = 'fr';

/** Composants a reveiller quand la langue change. */
const abonnes = new Set<() => void>();

/**
 * La phrase dans la langue courante, ou le francais si elle manque.
 *
 * Les valeurs qui changent se passent en parametres nommes, comme dans le
 * backoffice : t('Ce jeu demande :nb chiffres.', { nb: 4 }). On ne colle PAS
 * des morceaux de phrase bout a bout : l'ordre des mots n'est pas le meme d'une
 * langue a l'autre, et un traducteur a besoin de la phrase entiere.
 */
export function t(francais: string, parametres?: Record<string, string | number>): string {
  const phrase = langueCourante === 'fr' ? francais : KREYOL[francais] ?? francais;

  if (!parametres) return phrase;

  return phrase.replace(/:([a-zA-Z_]\w*)/g, (brut, nom) =>
    nom in parametres ? String(parametres[nom]) : brut
  );
}

export function langue(): Langue {
  return langueCourante;
}

/** Lue au demarrage, avant le premier rendu. */
export async function chargerLangue(): Promise<Langue> {
  try {
    const stockee = await getItem(CLE_LANGUE);
    if (stockee === 'fr' || stockee === 'ht') {
      langueCourante = stockee;
    }
  } catch {
    // Stockage securise indisponible : on reste en francais.
  }

  return langueCourante;
}

export async function definirLangue(nouvelle: Langue): Promise<void> {
  langueCourante = nouvelle;

  // On previent AVANT d'ecrire : l'ecran doit changer tout de suite, meme si
  // l'enregistrement sur le disque tarde ou echoue.
  abonnes.forEach((reveiller) => reveiller());

  try {
    await setItem(CLE_LANGUE, nouvelle);
  } catch {
    // Non enregistree : la langue tiendra jusqu'au prochain demarrage.
  }
}

/**
 * A appeler dans tout composant qui affiche du texte traduit : il se redessine
 * quand la langue change, sans avoir a redemarrer l'application.
 */
export function useLangue(): Langue {
  const [, forcerRendu] = useState(0);

  useEffect(() => {
    const reveiller = () => forcerRendu((n) => n + 1);
    abonnes.add(reveiller);

    return () => {
      abonnes.delete(reveiller);
    };
  }, []);

  return langueCourante;
}
