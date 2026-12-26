import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useActionsUniques } from '../actionUnique';
import { alerteConfirmation, alerteSimple } from '../alerte';
import { appelApi, ErreurServeur, estErreurServeur, serveurJoignable } from '../api';
import { obtenirNumeroSeriePosStocke, Utilisateur } from '../auth';
import { obtenirConfiguration } from '../configuration';
import { abregerMise, imprimerFichesSunmi } from '../sunmiPrint';
import { Tirage, TicketResponse } from '../types';
import EcranCreerFiche, { FicheDeDepart } from './EcranCreerFiche';
import { TOUCHE_RETOUR, usePaddingEntete } from './enteteEcran';
import { t as tr, useLangue } from '../i18n';
import { useRechargerAuRetourDuReseau } from '../composants/BandeauHorsLigne';

interface Props {
  ticketId: number;
  utilisateur: Utilisateur;
  onRetour: () => void;
}

export default function EcranDetailFiche({ ticketId, utilisateur, onRetour }: Props) {
  useLangue(); // redessine l'ecran quand la langue change
  const paddingEntete = usePaddingEntete();
  // Marge basse : evite que le dernier bouton passe sous la barre de navigation.
  const insets = useSafeAreaInsets();
  const [ticket, setTicket] = useState<TicketResponse | null>(null);
  const [chargement, setChargement] = useState(true);
  const [enCours, setEnCours] = useState(false);
  const [dureeSuppressionMinutes, setDureeSuppressionMinutes] = useState(10);

  // Verrou anti double-appui (voir actionUnique.ts). Il complete le drapeau
  // enCours ci-dessus, qui ne couvrait ni l'impression ni le bouton Rejouer de
  // la fenetre de confirmation, et qui n'affichait rien a l'ecran.
  const { enCours: actionEnCours, lancer } = useActionsUniques();
  const occupe = enCours || !!actionEnCours;

  // Rejeu : le client peut vouloir rejouer les memes boules sur d'AUTRES zones,
  // on lui propose donc la liste des zones encore ouvertes aujourd'hui.
  const [modalRejeu, setModalRejeu] = useState(false);
  const [tiragesOuverts, setTiragesOuverts] = useState<Tirage[]>([]);
  const [zonesChoisies, setZonesChoisies] = useState<number[]>([]);

  // « Rejouer et modifier » : on repasse par l'ecran de vente, pre-rempli avec
  // la fiche. Plutot que de bricoler un second editeur dans cette fenetre :
  // l'ecran de vente sait deja ajouter, retirer, changer un montant, generer
  // des mariages, et il applique les limites de mise. Un editeur de secours
  // serait forcement moins complet, et il faudrait le maintenir en double.
  const [ficheDeDepart, setFicheDeDepart] = useState<FicheDeDepart | null>(null);

  /**
   * Cle anti-doublon du rejeu en cours.
   *
   * Gardee entre deux tentatives : si le vendeur reappuie apres un echec
   * reseau, la MEME cle repart et le serveur rend la fiche qu'il a deja
   * creee au lieu d'en faire une seconde. Remise a zero une fois le rejeu
   * abouti, sinon rejouer deux fois de suite renverrait la premiere fiche.
   */
  const cleRejeu = useRef<string | null>(null);

  useEffect(() => {
    charger();

  // Retour du reseau : l'ecran se remplit tout seul, sans que le vendeur
  // ait a ressortir puis revenir.
  useRechargerAuRetourDuReseau(charger);
    appelApi('/configuration')
      .then((reponse) => reponse.json())
      .then((config) => {
        const valeur = parseInt(config.duree_suppression_fiche, 10);
        if (valeur) setDureeSuppressionMinutes(valeur);
      })
      .catch(() => {});
  }, [ticketId]);

  async function charger() {
    try {
      setChargement(true);
      const reponse = await appelApi(`/tickets/${ticketId}`);
      const data: TicketResponse = await reponse.json();
      setTicket(data);
    } catch (e) {
      alerteSimple('Attention', 'Impossible de charger la fiche.');
    } finally {
      setChargement(false);
    }
  }

  function confirmerPaiement() {
    if (!ticket) return;
    alerteConfirmation(
      'Payer le gain',
      tr('Confirmer le paiement de :montant HTG au client ?', { montant: Number(ticket.gain_total).toFixed(2) }),
      payer,
      'Oui'
    );
  }

  async function payer() {
    if (!ticket) return;
    try {
      setEnCours(true);
      const reponse = await appelApi(`/tickets/${ticket.id}/payer`, { method: 'POST' });
      if (!reponse.ok) {
        const erreur = await reponse.json();
        throw new Error(erreur.message);
      }
      const miseAJour: TicketResponse = await reponse.json();
      setTicket(miseAJour);
    } catch (e: any) {
      alerteSimple('Attention', e.message ?? 'Impossible de payer cette fiche.');
    } finally {
      setEnCours(false);
    }
  }

  /**
   * Les boules a rejouer : on retire les mariages gratuits (generes par le
   * serveur, ils ne se rejouent pas) et on dedoublonne, car la meme boule peut
   * apparaitre sur plusieurs zones de la fiche d'origine.
   */
  function modeleDeMises() {
    if (!ticket) return [];

    const vues = new Set<string>();

    return ticket.mises
      .filter((m) => !m.mariage_bonus)
      .filter((m) => {
        // L'option fait partie de l'identite de la mise : « Lo4 1234 (1) » et
        // « Lo4 1234 (2) » sont deux paris differents, au meme montant. Sans
        // elle dans la cle, le dedoublonnage en supprimait un.
        const cle = [
          m.type_jeu.id,
          m.numero,
          m.numero_2 ?? '',
          m.option_combinaison ?? '',
          m.montant,
        ].join('|');
        if (vues.has(cle)) return false;
        vues.add(cle);
        return true;
      })
      .map((m) => ({
        type_jeu_id: m.type_jeu.id,
        numero: m.numero,
        numero_2: m.numero_2,
        // Oubliee ici, l'option disparaissait de la fiche rejouee : l'original
        // imprimait « Lo4 1234(1) », le rejeu « Lo4 1234 ». Le client payait
        // le meme prix pour un autre pari.
        option_combinaison: m.option_combinaison,
        montant: Number(m.montant),
      }));
  }

  /** Ouvre le selecteur de zones, en pre-cochant celles de la fiche d'origine. */
  async function confirmerRejeu() {
    if (!ticket) return;
    try {
      setEnCours(true);
      const reponse = await appelApi('/tirages/du-jour');
      const tiragesDuJour: Tirage[] = await reponse.json();

      if (tiragesDuJour.length === 0) {
        alerteSimple('Aucune zone ouverte', "Aucun tirage n'est ouvert aujourd'hui.");
        return;
      }

      const nomsOrigine = new Set(ticket.mises.map((m) => m.tirage.loterie.nom));
      const preCochees = tiragesDuJour.filter((t) => nomsOrigine.has(t.loterie.nom)).map((t) => t.id);

      setTiragesOuverts(tiragesDuJour);
      setZonesChoisies(preCochees);
      setModalRejeu(true);
    } catch {
      // appelApi ne leve pas sur une reponse d'erreur : s'il leve ici, c'est
      // le reseau. Rien n'a ete cree, donc reessayer est sans danger -- on le
      // dit, plutot que d'afficher le « Network request failed » brut que
      // voyait le vendeur.
      alerteSimple(
        'Pas de connexion internet',
        'Impossible de charger les zones. Rien n\'a ete envoye : reessaie quand la connexion revient.',
      );
    } finally {
      setEnCours(false);
    }
  }

  /**
   * Ouvre l'ecran de vente avec la fiche dedans, au lieu de la creer
   * directement. Le vendeur ajuste ce qu'il veut, puis valide la-bas.
   */
  function modifierAvantDeRejouer() {
    if (zonesChoisies.length === 0) return;

    setModalRejeu(false);
    setFicheDeDepart({ tirageIds: zonesChoisies, mises: modeleDeMises() });
  }

  function basculerZone(id: number) {
    setZonesChoisies((actuel) =>
      actuel.includes(id) ? actuel.filter((z) => z !== id) : [...actuel, id]
    );
  }

  async function rejouer() {
    if (!ticket || zonesChoisies.length === 0) return;

    try {
      setEnCours(true);
      setModalRejeu(false);

      // Pas de reseau : on n'envoie rien. Comme a la vente -- sans envoi, rien
      // ne peut etre enregistre, donc le vendeur n'a aucun doute a lever. Il
      // rouvrira la fiche et rejouera quand la connexion reviendra.
      if (!(await serveurJoignable())) {
        alerteSimple(
          'Pas de connexion internet',
          "Le rejeu n'a PAS ete envoye. Attends que la connexion revienne et appuie de nouveau sur Rejouer.",
        );
        return;
      }

      // UNE FICHE PAR ZONE, comme a la vente (voir EcranCreerFiche). Tout le
      // reste du systeme compte une fiche pour une zone : l'impression, les
      // rapports, l'exposition au risque. Un envoi unique portant les trois
      // zones creait UNE seule fiche, rattachee a la premiere, et les deux
      // autres zones disparaissaient alors que la fenetre les avait facturees.
      const modele = modeleDeMises();
      const crees: TicketResponse[] = [];

      // Cle anti-doublon, comme a la vente. Le rejeu n'en avait pas : un appel
      // trop long etait abandonne cote POS, le vendeur reappuyait, et le
      // serveur -- qui avait bien enregistre la premiere -- en creait une
      // seconde. C'est ce qui produisait deux fiches identiques a deux minutes
      // d'intervalle.
      if (cleRejeu.current === null) {
        cleRejeu.current = `rejeu-${ticket.id}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      }

      for (const tirageId of zonesChoisies) {
        const reponse = await appelApi('/tickets', {
          method: 'POST',
          body: JSON.stringify({
            // Une cle par ZONE : chaque zone donne sa propre fiche.
            cle_idempotence: `${cleRejeu.current}-${tirageId}`,
            mises: modele.map((m) => ({ ...m, tirage_id: tirageId })),
          }),
          // Meme delai qu'a la vente : une fiche de plusieurs dizaines de
          // mises depasse les 15 secondes par defaut, et c'est precisement
          // cet abandon qui faisait reessayer le vendeur.
        }, 60000);

        if (!reponse.ok) {
          const erreur = await reponse.json();

          // Une zone refusee (plafond atteint, zone fermee) annule celles deja
          // parties : sinon le vendeur paie des fiches qu'il n'a pas voulues,
          // pour un rejeu qu'il croit avoir echoue.
          const annulations = await Promise.all(
            crees.map((t) =>
              appelApi(`/tickets/${t.id}/annuler`, { method: 'POST' })
                .then((r) => r.ok)
                .catch(() => false)
            )
          );

          // Ces fiches-la n'existent plus : la cle ne doit plus servir. Le
          // serveur reconnait une cle deja vue et rend la fiche correspondante
          // SANS regarder son statut -- en la gardant, le vendeur qui choisit
          // d'autres zones et rejoue recevrait les fiches ANNULEES au lieu de
          // neuves.
          //
          // Sauf si une annulation a echoue : la fiche est alors toujours la,
          // et c'est justement la cle qui empeche d'en creer une seconde.
          if (annulations.every(Boolean)) {
            cleRejeu.current = null;
          }

          // Le serveur a repondu et a refuse : son message dit pourquoi, il
          // doit arriver tel quel au vendeur.
          throw new ErreurServeur(erreur.message ?? 'Erreur inconnue');
        }

        crees.push(await reponse.json());
      }

      // Imprimer tout de suite : le client attend sa fiche au comptoir, et
      // sans cette proposition il fallait sortir de l'ecran, retrouver la
      // nouvelle fiche dans la liste, l'ouvrir, puis l'imprimer -- une par
      // zone. On imprime les fiches REJOUEES, pas celle d'origine.
      // Rejeu abouti : la cle a fait son office. Sans cette remise a zero,
      // rejouer une seconde fois la meme fiche renverrait la premiere.
      cleRejeu.current = null;

      const numeros = crees.map((t) => t.numero_ticket).join(', ');
      alerteConfirmation(
        crees.length > 1 ? tr(':nb fiches rejouees', { nb: crees.length }) : tr('Fiche rejouee'),
        tr('Nouvelle(s) fiche(s) : :numeros\n\nImprimer maintenant ?', { numeros }),
        () => {
          void imprimerFiches(crees);
        },
        crees.length > 1 ? 'Imprimer les fiches' : 'Imprimer',
        'Plus tard'
      );
    } catch (e: any) {
      if (estErreurServeur(e)) {
        alerteSimple('Attention', e.message);
        return;
      }

      // Le reseau a lache APRES le depart de la requete. Le serveur l'a
      // peut-etre recue et enregistre la fiche : l'app ne peut pas le savoir.
      // On ne dit donc pas « reessaie » -- on envoie verifier d'abord, comme a
      // la vente. Tant que cet ecran reste ouvert, reappuyer est sans danger
      // (la meme cle repart et le serveur rend la fiche deja creee).
      alerteSimple(
        'Pas de connexion internet',
        "Le rejeu est peut-etre deja enregistre. Va voir dans « Liste Fiches » : si les fiches y sont, ne les refais pas.",
      );
    } finally {
      setEnCours(false);
    }
  }

  /**
   * Imprime une ou plusieurs fiches. Prend une liste plutot que la fiche
   * affichee, pour servir aussi le rejeu : celui-ci cree une fiche par zone,
   * et c'est celles-la qu'il faut sortir, pas celle qu'on regarde.
   */
  async function imprimerFiches(fiches: TicketResponse[]) {
    if (fiches.length === 0) return;

    // L'entete (vendeur, adresses) est la meme pour toutes : un rejeu part
    // toujours du meme vendeur, sur le meme terminal.
    const premiere = fiches[0];

    try {
      const config = await obtenirConfiguration();
      const parent = premiere.agent?.parent?.name;
      const vendeurNom = parent ? `${parent} ${premiere.agent?.name}` : (premiere.agent?.name ?? '');
      // Le numero de serie de CET appareil (celui qui reimprime maintenant),
      // pas celui du createur d'origine de la fiche.
      const numeroSeriePos = (await obtenirNumeroSeriePosStocke()) ?? String(premiere.agent?.id ?? '');

      await imprimerFichesSunmi(fiches, {
        nomCompagnie: config.app_name ?? 'Lotterie',
        adresseAgent: premiere.agent?.adresse,
        adresseProprietaire: premiere.agent?.proprietaire_adresse,
        telephoneAgent: utilisateur.telephone,
        telephoneProprietaire: utilisateur.proprietaire_telephone,
        posId: numeroSeriePos,
        vendeurNom,
        logoUrl: utilisateur.logo_url ?? config.logo_url,
        texteFiche: config.text_fiche,
        afficherQr: config.qr_fiche !== 'Non',
      });
    } catch (e: any) {
      alerteSimple('Impression impossible', e.message ?? "L'imprimante du terminal n'est pas disponible.");
    }
  }

  function confirmerSuppression() {
    if (!ticket) return;
    alerteConfirmation('Supprimer la fiche', `Supprimer la fiche ${ticket.numero_ticket} ?`, supprimer, 'Oui');
  }

  async function supprimer() {
    if (!ticket) return;
    try {
      setEnCours(true);
      const reponse = await appelApi(`/tickets/${ticket.id}/annuler`, { method: 'POST' });
      if (!reponse.ok) {
        const erreur = await reponse.json();
        throw new Error(erreur.message);
      }
      onRetour();
    } catch (e: any) {
      alerteSimple('Attention', e.message ?? 'Impossible de supprimer cette fiche.');
    } finally {
      setEnCours(false);
    }
  }

  // L'ecran de vente prend toute la place tant qu'on modifie la fiche. Le
  // retour ramene ici, sur la fiche d'origine, qui n'a pas bouge.
  if (ficheDeDepart) {
    return (
      <EcranCreerFiche
        utilisateur={utilisateur}
        depart={ficheDeDepart}
        onRetour={() => setFicheDeDepart(null)}
      />
    );
  }

  if (chargement || !ticket) {
    return (
      <View style={styles.centre}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  const gagne = ticket.statut === 'gagnant' || ticket.statut === 'partiellement_gagnant';
  const loterieNom = ticket.mises[0]?.tirage.loterie.nom ?? '-';
  const minutesEcoulees = (Date.now() - new Date(ticket.created_at).getTime()) / 60000;
  // Le delai ne borne que le vendeur. Un proprietaire ou un superviseur peut
  // encore supprimer apres coup : c'est a eux que le point de vente s'adresse
  // quand le delai est passe. Le serveur applique la meme regle.
  const estResponsable = utilisateur.role === 'proprietaire' || utilisateur.role === 'agent';
  const peutSupprimer =
    ticket.statut === 'en_attente' && (estResponsable || minutesEcoulees <= dureeSuppressionMinutes);

  // Total du rejeu : les memes boules sont jouees sur chaque zone cochee.
  const totalRejeu = modeleDeMises().reduce((s, m) => s + m.montant, 0) * zonesChoisies.length;

  return (
    <View style={styles.conteneur}>
      <View style={[styles.entete, paddingEntete]}>
        <TouchableOpacity hitSlop={TOUCHE_RETOUR} onPress={onRetour} style={styles.iconeRetour}>
          <Ionicons name="arrow-back" size={22} color="#333" />
        </TouchableOpacity>
        <Text style={styles.titre}>{ticket.numero_ticket}</Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 + insets.bottom }}>
        <View style={styles.infos}>
          <View style={styles.ligneInfo}>
            <Text style={styles.labelInfo}>{tr('Ref code:')}</Text>
            <Text style={styles.valeurInfo}>{ticket.numero_ticket}</Text>
          </View>
          <View style={styles.ligneInfo}>
            <Text style={styles.labelInfo}>{tr('Tirage:')}</Text>
            <Text style={styles.valeurInfo}>{loterieNom}</Text>
          </View>
          <View style={styles.ligneInfo}>
            <Text style={styles.labelInfo}>{tr('Mise:')}</Text>
            <Text style={styles.valeurInfo}>{Number(ticket.montant_total).toFixed(2)}HTG</Text>
          </View>
          <View style={styles.ligneInfo}>
            <Text style={styles.labelInfo}>{tr('Gain:')}</Text>
            <Text style={styles.valeurInfo}>{Number(ticket.gain_total).toFixed(2)}HTG</Text>
          </View>
          <View style={styles.ligneInfo}>
            <Text style={styles.labelInfo}>{tr('Gagne:')}</Text>
            <Text style={[styles.valeurBadge, { color: gagne ? '#16a34a' : '#dc2626' }]}>{gagne ? tr('Oui') : tr('Non')}</Text>
          </View>
          <View style={styles.ligneInfo}>
            <Text style={styles.labelInfo}>{tr('Paye:')}</Text>
            <Text style={[styles.valeurBadge, { color: ticket.paye ? '#16a34a' : '#dc2626' }]}>
              {ticket.paye ? tr('Oui') : tr('Non')}
            </Text>
          </View>
          <View style={styles.ligneInfo}>
            <Text style={styles.labelInfo}>{tr('Date et heure:')}</Text>
            <Text style={styles.valeurInfo}>{new Date(ticket.created_at).toLocaleString()}</Text>
          </View>
        </View>

        <View style={styles.ligneEnteteTableau}>
          <Text style={[styles.celluleEntete, { flex: 0.9 }]}>{tr('Lotto')}</Text>
          <Text style={[styles.celluleEntete, { flex: 1 }]}>{tr('Boule')}</Text>
          <Text style={[styles.celluleEntete, { flex: 1 }]}>{tr('Montant')}</Text>
          <Text style={[styles.celluleEntete, { flex: 0.8 }]}>{tr('Gagne')}</Text>
          <Text style={[styles.celluleEntete, { flex: 1 }]}>{tr('Gain')}</Text>
        </View>

        {ticket.mises.map((mise) => {
          const misesGagnee = mise.statut === 'gagnant';
          return (
            <View key={mise.id} style={styles.ligneTableau}>
              <Text style={[styles.cellule, { flex: 0.9 }]}>{abregerMise(mise)}</Text>
              <View style={{ flex: 1 }}>
                {mise.option_combinaison && (
                  <View style={styles.badgeOption}>
                    <Text style={styles.badgeOptionTexte}>{mise.option_combinaison}</Text>
                  </View>
                )}
                <View style={styles.badgeBoule}>
                  <Text style={styles.badgeBouleTexte}>
                    {mise.numero_2 ? `${mise.numero}x${mise.numero_2}` : mise.numero}
                  </Text>
                </View>
              </View>
              <Text style={[styles.cellule, { flex: 1 }]}>{Number(mise.montant).toFixed(2)} HTG</Text>
              <Text style={[styles.cellule, { flex: 0.8, color: misesGagnee ? '#16a34a' : '#dc2626' }]}>
                {misesGagnee ? tr('Oui') : tr('Non')}
              </Text>
              <Text style={[styles.cellule, { flex: 1 }]}>{Number(mise.gain_reel).toFixed(2)} HTG</Text>
            </View>
          );
        })}

        {/* Actions, dans le meme style de carte que la page Parametre. */}
        <View style={styles.boutons}>
          {([
            ...(gagne && !ticket.paye ? [['Payer', 'cash', '#16a34a', confirmerPaiement] as const] : []),
            ['Rejouer', 'refresh', '#2563eb', confirmerRejeu] as const,
            ['Print fiche', 'print', '#e67e22', () => imprimerFiches([ticket])] as const,
            ...(peutSupprimer ? [['Supprimer', 'trash', '#dc2626', confirmerSuppression] as const] : []),
          ]).map(([libelle, icone, couleur, action]) => (
            <TouchableOpacity
              key={libelle}
              style={[styles.carteAction, { backgroundColor: couleur }, occupe ? styles.carteActionInactive : null]}
              onPress={lancer(libelle, action)}
              disabled={occupe}
              activeOpacity={0.85}
            >
              <View style={styles.carteActionIcone}>
                {actionEnCours === libelle
                  ? <ActivityIndicator size="small" color="#fff" />
                  : <Ionicons name={icone as any} size={20} color="#fff" />}
              </View>
              <Text style={styles.carteActionTexte}>{tr(libelle)}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {/* Selecteur de zones pour le rejeu : le client peut rejouer les memes
          boules sur d'autres zones que celles de la fiche d'origine. */}
      <Modal visible={modalRejeu} transparent animationType="fade" onRequestClose={() => setModalRejeu(false)}>
        <View style={styles.fondModal}>
          <View style={styles.boiteModal}>
            <Text style={styles.titreModal}>{tr('Rejouer cette fiche')}</Text>
            <Text style={styles.sousTitreModal}>{tr('Selectionne une ou plusieurs zones ou rejouer les memes boules.')}</Text>

            {/* Zones en puces sur la meme ligne (retour a la ligne automatique). */}
            <ScrollView style={styles.listeZones}>
              <View style={styles.grilleZones}>
                {tiragesOuverts.map((t) => {
                  const choisi = zonesChoisies.includes(t.id);
                  return (
                    <TouchableOpacity
                      key={t.id}
                      style={[styles.puceZone, choisi && styles.puceZoneChoisie]}
                      onPress={() => basculerZone(t.id)}
                    >
                      <Text style={[styles.puceZoneTexte, choisi && styles.puceZoneTexteChoisi]}>
                        {t.loterie.nom}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>

            <Text style={styles.resumeModal}>
              {tr(':boules boule(s) × :zones zone(s) =', {
                boules: modeleDeMises().length,
                zones: zonesChoisies.length,
              })}{' '}
              <Text style={styles.resumeTotal}>{totalRejeu.toFixed(2)} HTG</Text>
            </Text>

            {/* Modifier avant de rejouer : meme fiche, mais ouverte dans
                l'ecran de vente pour ajouter une boule, en retirer une ou
                changer un montant. Sur sa propre ligne, et en second plan
                visuel : « Rejouer » reste le geste courant. */}
            <TouchableOpacity
              style={[styles.boutonModifier, zonesChoisies.length === 0 && styles.boutonDesactive]}
              onPress={modifierAvantDeRejouer}
              disabled={zonesChoisies.length === 0}
            >
              <Ionicons name="create-outline" size={18} color="#2563eb" />
              <Text style={styles.boutonModifierTexte}>{tr('Modifier avant de rejouer')}</Text>
            </TouchableOpacity>

            <View style={styles.actionsModal}>
              <TouchableOpacity style={styles.boutonAnnuler} onPress={() => setModalRejeu(false)}>
                <Text style={styles.boutonAnnulerTexte}>{tr('Annuler')}</Text>
              </TouchableOpacity>
              {/* Ce bouton engage de l'argent : il n'etait protege que contre
                  une liste de zones vide, pas contre un second appui. Sur un
                  reseau lent, le vendeur reappuyait et la mise partait deux
                  fois. */}
              <TouchableOpacity
                style={[styles.boutonValider, (occupe || zonesChoisies.length === 0) && styles.boutonDesactive]}
                onPress={lancer('rejouer', rejouer)}
                disabled={occupe || zonesChoisies.length === 0}
              >
                {actionEnCours === 'rejouer'
                  ? <ActivityIndicator size="small" color="#fff" />
                  : <Text style={styles.boutonTexte}>{tr('Rejouer')}</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  // Cartes d'action : meme langage visuel que les boutons de Parametre.
  // Verrou anti double-appui : le bouton doit se voir eteint, sinon le vendeur
  // croit que son appui n'a pas ete pris et insiste.
  carteActionInactive: {
    opacity: 0.5,
  },
  carteAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginTop: 12,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  carteActionIcone: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  carteActionTexte: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 15,
  },
  fondModal: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  boiteModal: {
    width: '100%',
    maxHeight: '80%',
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
  },
  titreModal: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
  },
  sousTitreModal: {
    marginTop: 4,
    fontSize: 13,
    color: '#64748b',
  },
  listeZones: {
    marginTop: 14,
  },
  grilleZones: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  puceZone: {
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
  },
  puceZoneChoisie: {
    borderColor: '#2563eb',
    backgroundColor: '#2563eb',
  },
  puceZoneTexte: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
  },
  puceZoneTexteChoisi: {
    color: '#fff',
  },
  resumeModal: {
    marginTop: 14,
    fontSize: 13,
    color: '#64748b',
  },
  resumeTotal: {
    fontWeight: 'bold',
    color: '#0f172a',
  },
  boutonModifier: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 14,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#2563eb',
  },
  boutonModifierTexte: {
    color: '#2563eb',
    fontWeight: '700',
    fontSize: 14,
  },
  actionsModal: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 16,
  },
  boutonAnnuler: {
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 10,
  },
  boutonAnnulerTexte: {
    color: '#64748b',
    fontWeight: 'bold',
  },
  boutonValider: {
    backgroundColor: '#2563eb',
    paddingVertical: 12,
    paddingHorizontal: 22,
    borderRadius: 10,
  },
  boutonDesactive: {
    opacity: 0.4,
  },
  conteneur: {
    flex: 1,
  },
  centre: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  entete: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  iconeRetour: {
    width: 22,
  },
  titre: {
    fontSize: 16,
    fontWeight: '700',
    color: '#333',
  },
  infos: {
    marginBottom: 16,
  },
  ligneInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  labelInfo: {
    color: '#333',
    fontWeight: '600',
  },
  valeurInfo: {
    color: '#333',
  },
  valeurBadge: {
    fontWeight: '700',
  },
  ligneEnteteTableau: {
    flexDirection: 'row',
    paddingTop: 16,
    paddingBottom: 8,
  },
  celluleEntete: {
    fontWeight: '700',
    color: '#333',
    fontSize: 12,
  },
  ligneTableau: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  cellule: {
    color: '#555',
    fontSize: 12,
  },
  badgeOption: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#6c5ce7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 3,
  },
  badgeOptionTexte: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
  },
  badgeBoule: {
    backgroundColor: '#2563eb',
    borderRadius: 12,
    paddingVertical: 4,
    paddingHorizontal: 8,
    alignSelf: 'flex-start',
  },
  badgeBouleTexte: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 12,
  },
  boutons: {
    gap: 10,
    marginTop: 20,
  },
  bouton: {
    borderRadius: 10,
    paddingVertical: 16,
    alignItems: 'center',
  },
  boutonTexte: {
    color: '#fff',
    fontWeight: 'bold',
  },
});
