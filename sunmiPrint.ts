import { Platform } from 'react-native';
import { obtenirPilote, Pilote } from './pilotes/pilote';
import * as Application from 'expo-application';
import * as ImageManipulator from 'expo-image-manipulator';

import { t } from './i18n';
import { TicketResponse } from './types';

const LARGEUR_PAPIER_PIXELS = 384; // papier 58mm
const LARGEUR_LOGO_PIXELS = 180; // logo imprime plus petit que la pleine largeur
const SEPARATEUR = '********************************\n';

/**
 * Colonnes utilisables sur une ligne : le papier 58 mm en tient 32 a la police
 * 32, mais a 32 pile le dernier caractere passe sur une ligne a part. Meme
 * valeur que CARACTERES_PAR_LIGNE cote ESC/POS, ou les largeurs servent de
 * poids : une somme de 31 y tombe donc juste elle aussi.
 */
const COLONNES_LIGNE = 31;

export interface EnteteRecu {
  nomCompagnie: string;
  // "Addresse" : l'adresse propre du vendeur (agent/sous-agent).
  adresseAgent?: string | null;
  // "Central" : l'adresse du proprietaire (client) auquel appartient le vendeur.
  adresseProprietaire?: string | null;
  // Telephones imprimes sur la fiche : celui du vendeur et celui du proprietaire.
  telephoneAgent?: string | null;
  telephoneProprietaire?: string | null;
  posId: string;
  vendeurNom: string;
  logoUrl?: string | null;
  // Texte configure par le proprietaire, imprime en bas de chaque fiche.
  texteFiche?: string | null;
  // Reglage du proprietaire (« Parametres » du backoffice). Non renseigne, le
  // QR s'imprime : les terminaux deja en service ne changent pas de
  // comportement a la mise a jour.
  afficherQr?: boolean;
}

export interface LigneRapport {
  label: string;
  valeur: string;
}

// "L3 Auto".."L7 Auto" -> "Lo3".."Lo7", "MA Auto" -> "MA" (Marriage), tout
// le reste (BPaire, Reverse, P0-P9 Auto, Lo, 3 Chif...) -> "BO".
export function abregerTypeJeu(nomTypeJeu: string): string {
  const nom = nomTypeJeu.trim();

  const correspondanceL = nom.match(/^L(\d)\s*Auto$/i);
  if (correspondanceL) {
    return `Lo${correspondanceL[1]}`;
  }

  if (/^MA\s*Auto$/i.test(nom)) {
    return 'MA';
  }

  return 'BO';
}

// Abreviation ROBUSTE d'une mise, basee sur les ATTRIBUTS du type (pas son nom,
// qui a pu etre renomme dans le backoffice) : MA (mariage/combinaison),
// Lo3..Lo7 (loto), BO (boule simple : BPaire, Reverse, P0-P9...).
export function abregerMise(mise: {
  numero_2?: string | null;
  type_jeu: { est_combinaison?: boolean; nombre_chiffres?: number };
}): string {
  const type = mise.type_jeu;

  if (mise.numero_2 || type.est_combinaison) {
    return 'MA';
  }

  const chiffres = type.nombre_chiffres ?? 2;
  if (chiffres >= 3 && chiffres <= 7) {
    return `Lo${chiffres}`;
  }

  return 'BO';
}

function formaterDate(date: Date): string {
  return date.toLocaleString('fr-FR');
}

// Affiche un telephone au format +509 XXXXXXXX (prefixe ajoute s'il manque).
function formaterTelephone(tel?: string | null): string {
  if (!tel) return '';
  const t = String(tel).trim();
  if (!t) return '';
  return t.startsWith('+') ? t : `+509 ${t}`;
}

/**
 * Dernier logo telecharge, garde en memoire pour la duree de la session.
 *
 * logoEnDataUri() recoit une URL distante : chaque appel RETELECHARGEAIT
 * l'image complete depuis le serveur. Comme il est appele a chaque
 * impression, un point de vente qui sort cent fiches dans la journee
 * telechargeait cent fois le meme logo -- parfois plusieurs centaines de Ko
 * a chaque fois, sur une connexion mobile payee au volume.
 *
 * La cle est l'URL : si le proprietaire televerse un nouveau logo, le nom du
 * fichier change et le cache tombe tout seul.
 */
let logoEnCache: { url: string; dataUri: string | null } | null = null;

async function logoEnDataUri(logoUrl: string): Promise<string | null> {
  if (logoEnCache && logoEnCache.url === logoUrl) {
    return logoEnCache.dataUri;
  }

  try {
    // Les logos uploades par les proprietaires peuvent faire plusieurs
    // milliers de pixels de large : on les redimensionne a la largeur du
    // papier avant de les envoyer au SDK d'impression, sinon le decodage
    // d'une trop grande image plante silencieusement sur le Sunmi (peu de RAM).
    const resultat = await ImageManipulator.manipulateAsync(
      logoUrl,
      [{ resize: { width: LARGEUR_LOGO_PIXELS } }],
      { base64: true, format: ImageManipulator.SaveFormat.PNG }
    );
    if (!resultat.base64) return null;

    const dataUri = `data:image/png;base64,${resultat.base64}`;
    logoEnCache = { url: logoUrl, dataUri };
    return dataUri;
  } catch {
    // Une erreur de logo (reseau, format...) ne doit jamais bloquer
    // l'impression. On ne met PAS l'echec en cache : le reseau peut revenir,
    // et la fiche suivante doit pouvoir sortir avec son logo.
    return null;
  }
}

/**
 * Imprimante du terminal courant. Renseignee par verifierImprimante(), que
 * chaque fonction d'impression appelle en premier : toute la mise en page
 * ci-dessous passe par elle sans savoir de quelle marque il s'agit.
 */
let imprimante: Pilote;

async function verifierImprimante(): Promise<void> {
  if (Platform.OS !== 'android') {
    throw new Error("L'impression n'est disponible que sur Android.");
  }

  try {
    imprimante = await obtenirPilote();
    await imprimante.prepare();
    // Ouvre le bloc d'impression, referme par imprimerBloc(). Sur SENRAISE le
    // service accumule puis envoie d'un coup : sans cet encadrement, une fiche
    // longue sort en morceaux separes par des blancs. Sur Sunmi, sans effet.
    await imprimante.debuter();
  } catch (e: any) {
    // On remonte le detail brut de l'erreur native : le message par defaut
    // masquait la vraie cause quand l'erreur native n'a pas de .message.
    throw new Error(`prepare() a echoue: ${e?.message || e?.code || JSON.stringify(e) || 'erreur inconnue'}`);
  }
}

/**
 * Encadre une impression : ouvre le bloc, compose la fiche, puis le referme
 * QUOI QU'IL ARRIVE.
 *
 * La fermeture n'est pas decorative. Sur SENRAISE, iPos et Bluetooth, tout ce
 * qui est imprime entre debuter() et terminer() est accumule : une erreur en
 * cours de fiche laissait le bloc ouvert, et la fiche SUIVANTE sortait collee
 * aux morceaux de celle qui avait echoue. Sur Sunmi, terminer() ne fait rien.
 *
 * Echec et succes se ferment differemment : annuler() jette ce qui est en
 * attente quand le materiel sait le faire, pour qu'une demi-fiche ne sorte pas
 * de l'imprimante avec l'air d'une vraie.
 */
async function imprimerBloc(composer: () => Promise<void>): Promise<void> {
  await verifierImprimante();

  try {
    await composer();
  } catch (e) {
    try {
      await imprimante.annuler();
    } catch {
      // Un echec de fermeture ne doit pas masquer la vraie raison de la panne.
    }
    throw e;
  }

  await imprimante.terminer();
}

// Identifiant de l'appareil, utilise pour verrouiller un compte sous-agent a
// son premier appareil (voir auth.ts) et l'imprimer sur les fiches. Priorite
// au numero de serie de l'imprimante Sunmi integree (terminal officiel) ;
// si indisponible (pas un Sunmi, service imprimante hors service...), repli
// sur l'ANDROID_ID -- ainsi meme un telephone personnel (Samsung...) obtient
// un identifiant stable et le verrouillage s'applique aussi dans ce cas.
// Ne doit jamais bloquer la connexion : renvoie null seulement si aucune des
// deux methodes n'a fonctionne.
export async function obtenirNumeroSeriePos(): Promise<string | null> {
  if (Platform.OS !== 'android') {
    return null;
  }

  try {
    const serie = await (await obtenirPilote()).numeroSerie();
    if (serie) {
      return serie;
    }
  } catch {
    // Pas un Sunmi ou service imprimante indisponible : on tente le repli ci-dessous.
  }

  try {
    return Application.getAndroidId() || null;
  } catch {
    return null;
  }
}

/**
 * Entete commune a toutes les impressions : logo, "***Fiche Original***" (ou
 * le titre fourni), nom de la compagnie, POS, vendeur, adresse et date.
 */
async function imprimerEntete(entete: EnteteRecu, titre: string, dateCreation?: Date): Promise<void> {
  if (entete.logoUrl) {
    const dataUri = await logoEnDataUri(entete.logoUrl);
    if (dataUri) {
      await imprimante.setAlignment('center');
      await imprimante.printImage(dataUri, LARGEUR_LOGO_PIXELS);
      await imprimante.lineWrap(1);
    }
  }

  await imprimante.setAlignment('center');
  await imprimante.setTextStyle('bold', true);
  await imprimante.printText(`${titre}\n`);
  await imprimante.setFontSize(32);
  await imprimante.printText(`${entete.nomCompagnie}\n`);
  await imprimante.setDefaultFontSize();
  await imprimante.setTextStyle('bold', false);
  await imprimante.lineWrap(1);

  await imprimante.setAlignment('center');
  // Un seul appel pour les 5 lignes : des appels printText() separes
  // inserent un espace parasite entre chaque ligne sur le Sunmi.
  const telAgent = formaterTelephone(entete.telephoneAgent);
  const telProprietaire = formaterTelephone(entete.telephoneProprietaire);
  const ligneTel = telAgent || telProprietaire
    ? `${t('Tel:')} ${telAgent || '-'} / ${telProprietaire || '-'}\n`
    : '';

  await imprimante.printText(
    `${t('POS:')} ${entete.posId}\n` +
      `${t('Vendeur:')} ${entete.vendeurNom}\n` +
      `${t('Addresse :')} ${entete.adresseAgent || '-'}\n` +
      `${t('Central:')} ${entete.adresseProprietaire || '-'}\n` +
      ligneTel +
      `${t('Date:')} ${formaterDate(dateCreation ?? new Date())}\n`
  );
  await imprimante.printText(SEPARATEUR);
}

async function imprimerPied(texteFiche?: string | null): Promise<void> {
  if (texteFiche) {
    await imprimante.setAlignment('center');
    await imprimante.printText(`${texteFiche}\n`);
  }
  await imprimante.setAlignment('left');
  await imprimante.printText(`${t('Impression:')} ${formaterDate(new Date())}\n`);
  await imprimante.lineWrap(3);
  try {
    await imprimante.cutPaper();
  } catch {
    // Le Sunmi V2 (portable) n'a pas de massicot -- disponible seulement sur les modeles de bureau.
  }
}

/**
 * Imprime un ou plusieurs tickets a la suite sur l'imprimante thermique Sunmi,
 * dans le meme format que la fiche papier de reference (entete + lignes par
 * ticket + total par ticket + grand total si plusieurs tickets).
 */
export async function imprimerFichesSunmi(tickets: TicketResponse[], entete: EnteteRecu): Promise<void> {
  await imprimerBloc(() => composerFiches(tickets, entete));
}

async function composerFiches(tickets: TicketResponse[], entete: EnteteRecu): Promise<void> {
  // Date d'en-tete = date de CREATION du ticket (pas la date d'impression) :
  // une fiche reimprimee 2 jours apres garde ainsi sa date d'origine. La date
  // d'impression reelle reste affichee en bas (« Impression: ... »).
  const dateCreation = tickets[0]?.created_at ? new Date(tickets[0].created_at) : new Date();
  await imprimerEntete(entete, t('***Fiche Original***'), dateCreation);

  let grandTotal = 0;

  for (const ticket of tickets) {
    const zoneNom = ticket.mises[0]?.tirage.loterie.nom ?? '';
    await imprimante.setAlignment('center');
    // Un seul appel (numero de ticket + zone) pour eviter tout espace
    // parasite entre les deux lignes.
    await imprimante.printText(`${t('#ticket:')} ${ticket.numero_ticket}\n${zoneNom}\n`);

    // On separe les boules jouees des mariages gratuits « bonus » (generes
    // automatiquement) : ces derniers s'affichent en bas de la zone, sous un titre.
    const misesJouees = ticket.mises.filter((m) => !m.mariage_bonus);
    const mariagesBonus = ticket.mises.filter((m) => m.mariage_bonus);

    const imprimerLigneMise = async (mise: TicketResponse['mises'][number]) => {
      const abrev = abregerMise(mise);
      // Lotto 4/5 chiffres : suffixe "-1"/"-2"/"-3" pour identifier l'option
      // de combinaison jouee (voir CalculGainService::evaluerLo4/evaluerLo5).
      const suffixeOption = mise.option_combinaison ? `(${mise.option_combinaison})` : '';
      const numero = mise.numero_2 ? `${mise.numero}*${mise.numero_2}` : `${mise.numero}${suffixeOption}`;
      const montant = Number(mise.montant);
      const montantTexte = montant === 0 ? 'gratis' : `${montant.toFixed(2)} HTG`;

      // Somme des largeurs <= 31 : a 32 pile, le dernier caractere ("G" de
      // "HTG") deborde sur une ligne a part.
      await imprimante.printColumnsText(
        [abrev, numero, `=> ${montantTexte}`],
        [4, 11, 15],
        ['left', 'left', 'right']
      );
    };

    await imprimante.setAlignment('left');
    for (const mise of misesJouees) {
      await imprimerLigneMise(mise);
    }

    if (mariagesBonus.length > 0) {
      await imprimante.setAlignment('center');
      await imprimante.setTextStyle('bold', true);
      await imprimante.printText(`--- ${t('Mariage Gratuit')} ---\n`);
      await imprimante.setTextStyle('bold', false);
      await imprimante.setAlignment('left');
      for (const mise of mariagesBonus) {
        await imprimerLigneMise(mise);
      }
    }

    await imprimante.printText(SEPARATEUR);
    await imprimante.setTextStyle('bold', true);
    await imprimante.printColumnsText(
      [t('Total =>'), `${Number(ticket.montant_total).toFixed(2)} HTG`],
      [14, 13],
      ['left', 'right']
    );
    await imprimante.setTextStyle('bold', false);
    await imprimante.printText(SEPARATEUR);

    grandTotal += Number(ticket.montant_total);
  }

  if (tickets.length > 1) {
    await imprimante.setTextStyle('bold', true);
    await imprimante.printColumnsText(
      [t('Grand Total =>'), `${grandTotal.toFixed(2)} HTG`],
      [14, 13],
      ['left', 'right']
    );
    await imprimante.setTextStyle('bold', false);
    await imprimante.printText(SEPARATEUR);
  }

  // QR code de chaque fiche, en bas, au-dessus du texte configure : scanner
  // ce QR dans l'app ouvre directement le detail de la fiche (voir EcranScanner).
  //
  // Le proprietaire peut le couper depuis « Parametres ». On saute alors tout
  // le bloc, numero compris : ce numero n'est la que pour legender le QR, il
  // figure deja dans le corps de la fiche.
  if (entete.afficherQr !== false) {
    for (const ticket of tickets) {
      await imprimante.setAlignment('center');
      await imprimante.printText(`${ticket.numero_ticket}\n`);
      try {
        // Module 10 : QR plus grand et plus facile a scanner sur papier thermique.
        await imprimante.printQRCode(`FICHE:${ticket.id}`, 10, 'middle');
        await imprimante.lineWrap(1);
      } catch {
        // Certains modeles peuvent ne pas supporter printQRCode : on ignore.
      }
    }
  }

  await imprimerPied(entete.texteFiche);
}

/**
 * Imprime un rapport generique (Partiel, Fin Tirage, Fiche Gagnant...)
 * sous forme de liste label/valeur, avec la meme entete que les fiches.
 */
export async function imprimerRapportSunmi(titre: string, lignes: LigneRapport[], entete: EnteteRecu): Promise<void> {
  await imprimerBloc(() => composerRapport(titre, lignes, entete));
}

/**
 * Imprime une suite de « libelle ........ valeur » sur toute la largeur du
 * papier, la valeur finissant toujours a la colonne 31.
 *
 * Les deux colonnes etaient figees a 16 et 11, soit 27 des 31 colonnes : il
 * restait un blanc a droite alors que « Date D'impression : » (19 signes)
 * sortait coupe en « Date D'impressio », et « Tennessee Matin » en
 * « Tennessee M ».
 *
 * Les largeurs se calculent ligne par ligne, et non une fois pour tout le
 * bloc : un libelle court doit pouvoir laisser passer une valeur longue. Les
 * valeurs restent alignees entre elles, puisque c'est leur bord droit qui est
 * fixe -- c'est ce que veut dire les caler a droite.
 */
async function imprimerLignesLabelValeur(lignes: LigneRapport[]): Promise<void> {
  for (const { label, valeur } of lignes) {
    if (label.length + valeur.length <= COLONNES_LIGNE) {
      await imprimante.printColumnsText(
        [label, valeur],
        [COLONNES_LIGNE - valeur.length, valeur.length],
        ['left', 'right']
      );
    } else if (valeur.length <= COLONNES_LIGNE) {
      // Une plage de dates fait 27 signes a elle seule : aucun libelle ne tient
      // a cote. La valeur descend d'une ligne plutot que d'etre tronquee.
      await imprimante.printColumnsText([label], [COLONNES_LIGNE], ['left']);
      await imprimante.printColumnsText([valeur], [COLONNES_LIGNE], ['right']);
    } else {
      // Plus large que le papier : au pilote de replier, sinon il couperait.
      await imprimante.printColumnsText([label], [COLONNES_LIGNE], ['left']);
      await imprimante.printText(`${valeur}\n`);
    }
  }
}

async function composerRapport(titre: string, lignes: LigneRapport[], entete: EnteteRecu): Promise<void> {
  await imprimerEntete(entete, titre);

  await imprimante.setAlignment('left');
  await imprimerLignesLabelValeur(lignes);
  await imprimante.setAlignment('center');
  await imprimante.printText(SEPARATEUR);

  await imprimerPied(entete.texteFiche);
}

export interface LigneTransaction {
  ref_code: string;
  type: string;
  montant: number;
  dateAffichee: string;
}

/**
 * Imprime le rapport Transaction : solde + totaux, puis chaque transaction
 * (reference/type sur une ligne, date/montant sur la suivante).
 */
export async function imprimerTransactionsSunmi(
  resume: { balance: number; totalRecharge: number; totalRetrait: number },
  transactions: LigneTransaction[],
  entete: EnteteRecu
): Promise<void> {
  await imprimerBloc(() => composerTransactions(resume, transactions, entete));
}

async function composerTransactions(
  resume: { balance: number; totalRecharge: number; totalRetrait: number },
  transactions: LigneTransaction[],
  entete: EnteteRecu
): Promise<void> {
  await imprimerEntete(entete, t('Rapport Transaction'));

  await imprimante.setAlignment('left');
  await imprimerLignesLabelValeur([
    { label: t('Solde'), valeur: `${resume.balance.toFixed(0)} HTG` },
    { label: t('Total Recharge'), valeur: `${resume.totalRecharge.toFixed(0)} HTG` },
    { label: t('Total Retrait'), valeur: `${resume.totalRetrait.toFixed(0)} HTG` },
  ]);
  await imprimante.setAlignment('center');
  await imprimante.printText(SEPARATEUR);

  await imprimante.setAlignment('left');
  for (const t of transactions) {
    // 16 + 15 : meme largeur totale que le reste du papier. A 16 + 11, une
    // reference un peu longue sortait coupee avec du blanc a cote.
    await imprimante.printColumnsText([t.ref_code, t.type], [16, 15], ['left', 'right']);
    await imprimante.printColumnsText([t.dateAffichee, `${t.montant.toFixed(0)} HTG`], [16, 15], ['left', 'right']);
  }
  await imprimante.setAlignment('center');
  await imprimante.printText(SEPARATEUR);

  await imprimerPied(entete.texteFiche);
}
