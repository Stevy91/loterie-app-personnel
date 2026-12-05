import { t } from './i18n';

export interface BoutonPopup {
  texte: string;
  style?: 'annuler' | 'confirmer';
  onPress?: () => void;
}

export interface EtatPopup {
  titre: string;
  message?: string;
  boutons: BoutonPopup[];
}

type Ecouteur = (etat: EtatPopup | null) => void;

let ecouteur: Ecouteur | null = null;

export function definirEcouteurPopup(fn: Ecouteur | null) {
  ecouteur = fn;
}

/**
 * La traduction se fait ICI, pas chez les quarante appelants : un titre ou un
 * message ecrit en francais ressort en kreyol sans que l'ecran ait a y penser.
 *
 * Une phrase qui vient du serveur traverse t() sans correspondance et ressort
 * telle quelle : c'est voulu, mieux vaut le message du serveur qu'un vide.
 */
export function alerteSimple(titre: string, message?: string) {
  ecouteur?.({
    titre: t(titre),
    message: message === undefined ? undefined : t(message),
    boutons: [{ texte: 'OK' }],
  });
}

export function alerteConfirmation(
  titre: string,
  message: string,
  onConfirmer: () => void,
  libelleConfirmer = 'Confirmer',
  libelleAnnuler = 'Annuler'
) {
  ecouteur?.({
    titre: t(titre),
    message: t(message),
    boutons: [
      { texte: t(libelleAnnuler), style: 'annuler' },
      { texte: t(libelleConfirmer), style: 'confirmer', onPress: onConfirmer },
    ],
  });
}
