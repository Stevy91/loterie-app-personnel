import { appelApi } from './api';
import { Loterie } from './types';

/**
 * Les plages horaires que le nom d'une zone peut porter.
 *
 * Liste jumelle de Loterie::MOMENTS cote backoffice et de MOMENTS_TIRAGE dans
 * EcranNumeroGagnant : une nouvelle plage doit etre ajoutee aux trois.
 */
const MOMENTS_TIRAGE = ['matin', 'midi', 'soir', 'nuit'];

/** Le nom sans son moment : « Georgia Matin » -> « georgia ». */
function nomDeBase(nom: string): string {
  const mots = nom.trim().split(/\s+/);
  if (mots.length > 1 && MOMENTS_TIRAGE.includes(mots[mots.length - 1].toLowerCase())) {
    return mots.slice(0, -1).join(' ').toLowerCase();
  }
  return nom.toLowerCase();
}

/**
 * Range les zones comme la journee se deroule : par ville, puis par heure de
 * fermeture.
 *
 * Trier sur le nom seul rangerait « Georgia Nuit » (23h20) entre « Georgia
 * Matin » et « Georgia Soir », par le simple fait que N vient avant S dans
 * l'alphabet. Meme regle que Loterie::cleTriJournee cote backoffice.
 */
export function parOrdreDeJournee(a: Loterie, b: Loterie): number {
  const baseA = nomDeBase(a.nom);
  const baseB = nomDeBase(b.nom);
  if (baseA !== baseB) return baseA < baseB ? -1 : 1;
  return String(a.heure_fermeture).localeCompare(String(b.heure_fermeture));
}

/**
 * Les zones du proprietaire, rangees pour l'affichage.
 *
 * Rend `null` -- et non une liste vide -- quand le serveur n'a pas repondu.
 * L'appelant garde alors les zones qu'il connait deja au lieu de vider son
 * selecteur sur une coupure de reseau. Une liste vide, elle, veut dire que
 * le proprietaire n'a vraiment aucune zone active.
 *
 * L'echec reste silencieux : une alerte ferait du bruit pour un filtre dont
 * le vendeur peut se passer, l'ecran restant utilisable sans lui.
 */
export async function chargerZones(): Promise<Loterie[] | null> {
  try {
    const reponse = await appelApi('/loteries');
    if (!reponse.ok) return null;
    const donnees: Loterie[] = await reponse.json();
    return [...donnees].sort(parOrdreDeJournee);
  } catch (e) {
    return null;
  }
}
