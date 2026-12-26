import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import SelecteurDate from '../composants/SelecteurDate';
import EcranDetailFiche from './EcranDetailFiche';
import { useActionsUniques } from '../actionUnique';
import { alerteConfirmation, alerteSimple } from '../alerte';
import { appelApi } from '../api';
import { Utilisateur } from '../auth';
import { useRechargerAuRetourDuReseau } from '../composants/BandeauHorsLigne';
import { Loterie, TicketResponse } from '../types';
import { chargerZones } from '../zones';
import { TOUCHE_RETOUR, usePaddingEntete } from './enteteEcran';
import { t as tr, useLangue } from '../i18n';

interface Props {
  titre: string;
  filtre: 'toutes' | 'gagnantes' | 'annulees';
  utilisateur: Utilisateur;
  onRetour: () => void;
}

/** Le titre de l'ecran, selon la carte de l'accueil par laquelle on est entre. */
const TITRES: Record<'toutes' | 'gagnantes' | 'annulees', string> = {
  toutes: 'Fiches',
  gagnantes: 'Fiches Gagnants',
  annulees: 'Fiches Supprimees',
};


function versDateApi(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

const MOIS_ABREGES = ['janv.', 'fevr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'aout', 'sept.', 'oct.', 'nov.', 'dec.'];

/** Fiches demandees au serveur a chaque fois. */
const PAR_PAGE = 10;

/**
 * Temps d'arret dans la frappe avant d'interroger le serveur.
 *
 * La recherche se fait desormais cote serveur : filtrer dans l'app ne verrait
 * que les pages deja chargees. Sans cette attente, chaque lettre tapee partirait
 * en appel -- six appels pour « TCK-00 », dont cinq jetes.
 */
const ATTENTE_RECHERCHE_MS = 400;

/** La reponse paginee du serveur (voir TicketController::index). */
interface PageFiches {
  donnees: TicketResponse[];
  page: number;
  pages: number;
  total: number;
}

function formaterDateHeure(iso: string): string {
  const date = new Date(iso);
  const jour = String(date.getDate()).padStart(2, '0');
  const mois = MOIS_ABREGES[date.getMonth()];
  let heures = date.getHours();
  const suffixe = heures >= 12 ? 'pm' : 'am';
  heures = heures % 12 || 12;
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${jour} ${mois} ${String(heures).padStart(2, '0')}:${minutes} ${suffixe}`;
}

export default function EcranListeFiches({ filtre, utilisateur, onRetour }: Props) {
  useLangue(); // redessine l'ecran quand la langue change
  const paddingEntete = usePaddingEntete();
  // Marge basse : evite que la derniere ligne passe sous la barre de navigation.
  const insets = useSafeAreaInsets();
  const [tickets, setTickets] = useState<TicketResponse[]>([]);
  const [chargement, setChargement] = useState(true);
  const [dateDebut, setDateDebut] = useState(new Date());
  const [dateFin, setDateFin] = useState(new Date());
  const [rechercheTexte, setRechercheTexte] = useState('');

  // Filtre par zone. 0 = toutes les zones, l'etat de depart. Le tri des fiches
  // se fait sur le serveur : l'app n'a que dix fiches sous la main, trier ici
  // ne verrait pas celles des pages suivantes.
  const [loteries, setLoteries] = useState<Loterie[]>([]);
  const [loterieId, setLoterieId] = useState(0);
  const [selecteurVisible, setSelecteurVisible] = useState(false);

  // Pagination : on ne demande que dix fiches a la fois, et les suivantes
  // quand le vendeur arrive au bas de la liste. Avant, la page demandait
  // TOUTES les fiches de la periode d'un coup, avec leurs mises : en fin de
  // journee l'appel depassait le delai et la liste restait vide sur un reseau
  // faible.
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [chargementSuite, setChargementSuite] = useState(false);

  // Le numero de la demande en cours. Une reponse qui revient alors qu'une
  // demande plus recente est partie (le vendeur a change de filtre, ou tape une
  // autre lettre) ne doit pas ecraser la liste : sur un reseau lent, les
  // reponses ne reviennent pas dans l'ordre ou elles sont parties.
  const demandeCourante = useRef(0);

  /**
   * Le vendeur a-t-il vraiment fait glisser la liste ?
   *
   * Sans ce verrou, FlatList appelle onEndReached des l'affichage quand les
   * dix premieres lignes ne remplissent pas l'ecran : le bas de la liste est
   * alors deja visible. La page 2 partait donc dans la MEME seconde que la
   * page 1, sans que personne n'ait touche l'ecran -- le journal du serveur
   * le montre ligne apres ligne. Le vendeur recevait vingt fiches d'un coup
   * au lieu de dix.
   */
  const aFaitGlisser = useRef(false);

  // Verrou anti double-appui : voir actionUnique.ts.
  const { enCours, lancer } = useActionsUniques();
  const occupe = !!enCours || chargement;
  const [ticketSelectionne, setTicketSelectionne] = useState<number | null>(null);

  // Le detail d'une fiche s'ouvre PAR-DESSUS la liste : le bouton retour du POS
  // doit d'abord le refermer, sans quitter la liste. Ce gestionnaire est
  // enregistre apres celui de App.tsx, il est donc appele en premier.
  useEffect(() => {
    if (ticketSelectionne === null) return;

    const abonnement = BackHandler.addEventListener('hardwareBackPress', () => {
      setTicketSelectionne(null);
      charger();
      return true;
    });

    return () => abonnement.remove();
  }, [ticketSelectionne]);

  // Premier chargement, puis a chaque changement de zone : on repart de la
  // page 1. Garder les pages deja chargees melangerait les fiches de l'ancienne
  // zone et de la nouvelle. Sans attente, celle-ci : le vendeur vient de
  // choisir dans la liste, il attend une reaction.
  useEffect(() => {
    charger();
  }, [filtre, loterieId]);

  // Les zones du proprietaire, pour la liste deroulante. Une seule fois a
  // l'ouverture : elles ne changent pas pendant que le vendeur consulte sa
  // liste. Un echec reste silencieux -- le selecteur garde « Tout » et la
  // liste fonctionne, ce serait une alerte pour rien.
  useEffect(() => {
    rafraichirZones();
  }, []);

  // Retour du reseau : la page affichee et le selecteur de zones sont repris
  // au serveur. Une liste ouverte pendant la coupure etait vide.
  useRechargerAuRetourDuReseau(() => {
    charger();
    rafraichirZones();
  });

  /**
   * Relit la liste des zones.
   *
   * Appelee aussi a chaque ouverture du selecteur : une zone ajoutee dans le
   * backoffice -- une nouvelle ville, ou un troisieme tirage dans une ville
   * existante -- doit s'y trouver sans qu'on ait a fermer et rouvrir le POS.
   */
  async function rafraichirZones() {
    const zones = await chargerZones();
    // null = le serveur n'a pas repondu : on garde les zones deja connues
    // plutot que de vider le selecteur sur une coupure de reseau.
    if (zones === null) return;
    setLoteries(zones);

    // La zone choisie vient d'etre desactivee : revenir a « Tout », sinon le
    // champ afficherait un nom qui n'est plus dans la liste.
    if (loterieId > 0 && !zones.some((z) => z.id === loterieId)) setLoterieId(0);
  }

  // Recherche : on attend que la frappe s'arrete, puis on repart de la page 1.
  // Le premier rendu est saute, sinon l'ecran chargerait deux fois a
  // l'ouverture -- une fois par l'effet ci-dessus, une fois ici.
  const rechercheInitiale = useRef(true);
  useEffect(() => {
    if (rechercheInitiale.current) {
      rechercheInitiale.current = false;
      return;
    }
    const minuteur = setTimeout(() => charger(), ATTENTE_RECHERCHE_MS);
    return () => clearTimeout(minuteur);
  }, [rechercheTexte]);

  /** Une page de fiches. `suivante` ajoute a la liste, sinon elle la remplace. */
  async function charger(suivante = false) {
    const numeroDemande = ++demandeCourante.current;
    const pageVoulue = suivante ? page + 1 : 1;

    try {
      if (suivante) {
        setChargementSuite(true);
      } else {
        setChargement(true);
        // Nouvelle liste : le glissement precedent ne compte plus, sinon la
        // page 2 repartirait toute seule au changement de zone ou de date.
        aFaitGlisser.current = false;
      }

      const params = new URLSearchParams({
        filtre,
        date_debut: versDateApi(dateDebut),
        date_fin: versDateApi(dateFin),
        page: String(pageVoulue),
        par_page: String(PAR_PAGE),
      });
      if (rechercheTexte.trim() !== '') params.set('recherche', rechercheTexte.trim());
      if (loterieId > 0) params.set('loterie_id', String(loterieId));

      const reponse = await appelApi(`/tickets?${params.toString()}`);
      const resultat: PageFiches = await reponse.json();

      // Une demande plus recente est partie entre-temps : cette reponse est
      // perimee, on la laisse tomber.
      if (numeroDemande !== demandeCourante.current) return;

      setTickets((prev) => (suivante ? [...prev, ...resultat.donnees] : resultat.donnees));
      setPage(resultat.page);
      setPages(resultat.pages);
      setTotal(resultat.total);
    } catch (e) {
      if (numeroDemande !== demandeCourante.current) return;
      alerteSimple('Attention', 'Impossible de charger les fiches.');
    } finally {
      if (numeroDemande === demandeCourante.current) {
        setChargement(false);
        setChargementSuite(false);
      }
    }
  }

  /** Bas de la liste atteint : la page suivante, s'il en reste une. */
  function chargerLaSuite() {
    if (chargement || chargementSuite || page >= pages) return;
    charger(true);
  }

  function auBasDeLaListe() {
    if (!aFaitGlisser.current) return;
    chargerLaSuite();
  }

  /** Le libelle du selecteur : la zone choisie, ou « Tout ». */
  const libelleZone = loteries.find((l) => l.id === loterieId)?.nom ?? tr('Tout');

  function confirmerAnnulation(ticket: TicketResponse) {
    alerteConfirmation('Annuler la fiche', tr('Supprimer la fiche :numero ?', { numero: ticket.numero_ticket }), () => annuler(ticket), 'Oui');
  }

  async function annuler(ticket: TicketResponse) {
    try {
      const reponse = await appelApi(`/tickets/${ticket.id}/annuler`, { method: 'POST' });
      if (!reponse.ok) {
        const erreur = await reponse.json();
        throw new Error(erreur.message);
      }
      setTickets((prev) => prev.filter((t) => t.id !== ticket.id));
      setTotal((n) => Math.max(0, n - 1));
    } catch (e: any) {
      alerteSimple('Attention', e.message ?? "Impossible d'annuler cette fiche.");
    }
  }

  // « Imprimer la liste » a ete retire. Son bouton etait deja commente, et la
  // fonction ne pouvait plus marcher : elle reimprimait chaque fiche avec ses
  // mises, que la liste ne recoit plus (voir TicketController::index). La
  // remettre demanderait son propre appel au serveur, pour aller chercher les
  // mises des fiches a imprimer.

  if (ticketSelectionne !== null) {
    return (
      <EcranDetailFiche
        ticketId={ticketSelectionne}
        utilisateur={utilisateur}
        onRetour={() => {
          setTicketSelectionne(null);
          charger();
        }}
      />
    );
  }

  return (
    <View style={styles.conteneur}>
      <View style={[styles.entete, paddingEntete]}>
        <TouchableOpacity hitSlop={TOUCHE_RETOUR} onPress={onRetour} style={styles.iconeRetour}>
          <Ionicons name="arrow-back" size={22} color="#333" />
        </TouchableOpacity>
        <Text style={styles.titre}>{tr(TITRES[filtre])}</Text>
      </View>

      <View style={styles.filtres}>
        <SelecteurDate date={dateDebut} onChangerDate={setDateDebut} style={styles.champFiltre} texteStyle={styles.libelleFiltre} />
        <SelecteurDate date={dateFin} onChangerDate={setDateFin} style={styles.champFiltre} texteStyle={styles.libelleFiltre} />
        {/* Le choix de la zone. La fleche signale que le champ s'ouvre : sans
            elle, il a l'air d'une simple etiquette, comme la case du total a
            sa droite. */}
        <TouchableOpacity
          style={[styles.champFiltre, styles.champZone]}
          onPress={() => { setSelecteurVisible(true); rafraichirZones(); }}
        >
          <Text style={styles.libelleFiltre} numberOfLines={1}>{libelleZone}</Text>
          <Ionicons name="chevron-down" size={12} color="#666" />
        </TouchableOpacity>
        {/* Le total de la periode, pas le nombre de fiches deja chargees :
            c'est le serveur qui compte, l'app n'en a que dix sous la main. */}
        <View style={styles.champFiltre}>
          <Text style={styles.libelleFiltre}>{total}</Text>
        </View>
      </View>

      {/* La liste des zones. Une modale plutot qu'un menu deroulant maison :
          elle se ferme avec le bouton retour du POS, et la liste defile toute
          seule quand le proprietaire a plus de zones que l'ecran n'en tient. */}
      <Modal
        visible={selecteurVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setSelecteurVisible(false)}
      >
        <TouchableOpacity
          style={styles.fondModal}
          activeOpacity={1}
          onPress={() => setSelecteurVisible(false)}
        >
          <View style={styles.carteModal}>
            <Text style={styles.titreModal}>{tr('Choisir un tirage')}</Text>
            <ScrollView>
              {[{ id: 0, nom: tr('Tout') }, ...loteries].map((zone) => (
                <TouchableOpacity
                  key={zone.id}
                  style={styles.ligneModal}
                  onPress={() => {
                    setSelecteurVisible(false);
                    // Reposer le meme choix ne doit pas relancer l'appel :
                    // l'effet ne part que si la valeur change vraiment.
                    setLoterieId(zone.id);
                  }}
                >
                  <Text
                    style={[styles.texteLigneModal, zone.id === loterieId ? styles.texteLigneModalChoisie : null]}
                  >
                    {zone.nom}
                  </Text>
                  {zone.id === loterieId && <Ionicons name="checkmark" size={16} color="#2563eb" />}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>

      <TouchableOpacity
        style={[styles.boutonRecherche, occupe ? styles.boutonRechercheInactif : null]}
        onPress={lancer('rechercher', charger)}
        disabled={occupe}
      >
        {occupe
          ? <ActivityIndicator size="small" color="#fff" />
          : <Text style={styles.boutonRechercheTexte}>{tr('Rechercher')}</Text>}
      </TouchableOpacity>

      <TextInput
        style={styles.rechercheTexte}
        placeholder={tr('Rechercher un fiche')}
        placeholderTextColor="#999"
        value={rechercheTexte}
        onChangeText={setRechercheTexte}
      />

      <View style={styles.ligneEnteteTableau}>
        <Text style={[styles.celluleEntete, { flex: 1.3 }]}>{tr('Ticket')}</Text>
        <Text style={[styles.celluleEntete, { flex: 1 }]}>{tr('Montant')}</Text>
        {filtre === 'gagnantes' ? (
          <Text style={[styles.celluleEntete, { flex: 1 }]}>{tr('Gain')}</Text>
        ) : (
          <>
            <Text style={[styles.celluleEntete, { flex: 1 }]}>{tr('Gagne')}</Text>
            <Text style={[styles.celluleEntete, { flex: 1.2 }]}>{tr('Paye')}</Text>
          </>
        )}
        <Text style={[styles.celluleEntete, { flex: 1 }]}>{tr('Date')}</Text>
      </View>

      {chargement ? (
        <ActivityIndicator size="large" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={tickets}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{ paddingBottom: 40 + insets.bottom }}
          // Le vendeur arrive pres du bas : la page suivante part avant qu'il
          // touche vraiment la fin, pour qu'il n'attende pas devant du vide.
          // Mais seulement s'il a lui-meme fait glisser la liste.
          onScrollBeginDrag={() => { aFaitGlisser.current = true; }}
          onEndReached={auBasDeLaListe}
          onEndReachedThreshold={0.4}
          // Pas de getItemLayout : la hauteur d'une ligne suit le reglage de
          // police du telephone, une hauteur annoncee en dur serait fausse sur
          // un appareil en grands caracteres et le defilement sauterait.
          ListEmptyComponent={<Text style={styles.vide}>{tr('aucun resultat..!')}</Text>}
          ListFooterComponent={
            chargementSuite ? (
              <ActivityIndicator size="small" style={styles.chargeurBas} />
            ) : page < pages ? (
              // Filet de securite : dix lignes ne remplissent pas l'ecran de
              // tous les POS. Sur ceux-la, la liste ne glisse pas, le bas
              // n'est jamais « atteint », et sans ce bouton le vendeur
              // resterait bloque sur ses dix premieres fiches.
              <TouchableOpacity style={styles.boutonSuite} onPress={chargerLaSuite}>
                <Text style={styles.boutonSuiteTexte}>{tr('Voir les :n suivantes', { n: PAR_PAGE })}</Text>
              </TouchableOpacity>
            ) : tickets.length > 0 ? (
              <Text style={styles.finDeListe}>{tr('Fin de la liste')}</Text>
            ) : null
          }
          renderItem={({ item }) => {
            const estGagnant = ['gagnant', 'partiellement_gagnant'].includes(item.statut) && Number(item.gain_total) > 0;
            return (
              <View style={styles.ligne}>
                <TouchableOpacity
                  style={{ flex: 1.3 }}
                  onPress={() => setTicketSelectionne(item.id)}
                  // Annulation sur appui long : verrouillee elle aussi, pour
                  // qu'on ne la lance pas pendant qu'une recherche tourne.
                  onLongPress={() => {
                    if (!occupe && item.statut === 'en_attente') confirmerAnnulation(item);
                  }}
                >
                  <Text style={styles.celluleTicket}>{item.numero_ticket}</Text>
                </TouchableOpacity>
                <Text style={[styles.cellule, { flex: 1 }]}>{Number(item.montant_total).toFixed(2)}</Text>
                {filtre === 'gagnantes' ? (
                  <Text style={[styles.cellule, { flex: 1 }]}>{Number(item.gain_total).toFixed(2)}</Text>
                ) : (
                  <>
                    <Text style={[styles.celluleBooleenne, { flex: 1, color: estGagnant ? '#16a34a' : '#dc2626' }]}>
                      {estGagnant ? tr('Oui') : tr('Non')}
                    </Text>
                    <Text style={[styles.celluleBooleenne, { flex: 1.2, color: item.paye ? '#16a34a' : '#dc2626' }]}>
                      {item.paye ? tr('Oui') : tr('Non')}
                    </Text>
                  </>
                )}
                <Text style={[styles.cellule, { flex: 1 }]}>{formaterDateHeure(item.created_at)}</Text>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  conteneur: {
    flex: 1,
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
    fontSize: 17,
    fontWeight: '700',
    color: '#333',
  },
  filtres: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  champFiltre: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  libelleFiltre: {
    fontSize: 12,
    color: '#333',
    fontWeight: '600',
  },
  // Le nom d'une zone est plus long que « Tout » : il doit pouvoir se couper
  // sans pousser la case du total hors de l'ecran.
  champZone: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 6,
  },
  fondModal: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  carteModal: {
    backgroundColor: '#fff',
    borderRadius: 14,
    paddingVertical: 14,
    // Jamais plus des trois quarts de l'ecran : au-dela, la liste defile.
    maxHeight: '75%',
  },
  titreModal: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
    paddingHorizontal: 18,
    paddingBottom: 10,
  },
  ligneModal: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    paddingHorizontal: 18,
    borderTopWidth: 1,
    borderTopColor: '#f1f1f1',
  },
  texteLigneModal: {
    fontSize: 14,
    color: '#374151',
  },
  texteLigneModalChoisie: {
    color: '#2563eb',
    fontWeight: '700',
  },
  // Verrou anti double-appui : le bouton doit se voir eteint, sinon le vendeur
  // croit que son appui n'a pas ete pris et insiste.
  boutonRechercheInactif: {
    opacity: 0.5,
  },
  boutonRecherche: {
    backgroundColor: '#e67e22',
    borderRadius: 8,
    marginHorizontal: 16,
    marginTop: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  boutonRechercheTexte: {
    color: '#fff',
    fontWeight: '700',
  },
  rechercheTexte: {
    marginHorizontal: 16,
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    // Couleur explicite : sinon blanche en mode sombre, sur ce fond clair.
    color: '#111827',
  },
  ligneEnteteTableau: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },
  celluleEntete: {
    fontWeight: '700',
    color: '#333',
  },
  vide: {
    textAlign: 'center',
    color: '#999',
    marginTop: 30,
  },
  chargeurBas: {
    marginVertical: 16,
  },
  boutonSuite: {
    marginHorizontal: 16,
    marginVertical: 14,
    paddingVertical: 11,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#d8ddf0',
    backgroundColor: '#f5f7fd',
    alignItems: 'center',
  },
  boutonSuiteTexte: {
    color: '#2563eb',
    fontWeight: '600',
    fontSize: 13,
  },
  finDeListe: {
    textAlign: 'center',
    color: '#bbb',
    fontSize: 12,
    marginVertical: 16,
  },
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  celluleTicket: {
    color: '#2563eb',
    fontWeight: '600',
    fontSize: 12,
  },
  cellule: {
    color: '#555',
    fontSize: 12,
  },
  celluleBooleenne: {
    fontWeight: '700',
    fontSize: 12,
  },
});
