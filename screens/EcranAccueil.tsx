import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { appelApi } from '../api';
import { Utilisateur } from '../auth';
import { useRechargerAuRetourDuReseau } from '../composants/BandeauHorsLigne';
import { t as tr, useLangue } from '../i18n';

export type Destination = 'creer' | 'liste-toutes' | 'liste-annulees' | 'liste-gagnantes';

interface Props {
  utilisateur: Utilisateur;
  onNaviguer: (destination: Destination) => void;
  onDeconnecter: () => void;
}

/** Les compteurs et montants du jour, tels que l'API les rend. */
interface ResumeDuJour {
  toutes: number;
  gagnantes: number;
  supprimees: number;
  /** Clients gagnants deja venus encaisser. */
  nb_paye: number;
  /** Clients gagnants qui peuvent encore se presenter. */
  nb_non_paye: number;
}

/**
 * Le bleu des cartes de l'ecran Parametre (« Tirage Disponible »).
 *
 * Une seule valeur pour les deux ecrans : deux bleus proches mais differents
 * se remarquent quand on passe de l'un a l'autre, et donnent l'impression de
 * deux applications collees ensemble.
 */
const BLEU = '#2563eb';
const BLEU_FONCE = '#1e40af';

type CleCompteur = 'toutes' | 'gagnantes' | 'supprimees';

const CARTES: {
  destination: Destination;
  label: string;
  icone: keyof typeof Ionicons.glyphMap;
  couleur: string;
  reserveVente?: boolean;
  /** Compteur affiche en pastille. « creer » n'en a pas : ce n'est pas une liste. */
  compteur?: CleCompteur;
}[] = [
  // Libelles sans le mot « Liste » : la carte dit de quoi elle parle, pas de
  // quelle forme d'ecran elle ouvre. Les TITRES des ecrans de liste, eux, le
  // gardent (App.tsx) -- c'est la qu'il renseigne.
  { destination: 'creer', label: 'Creer Fiche', icone: 'create-outline', couleur: '#6c5ce7', reserveVente: true },
  { destination: 'liste-toutes', label: 'Fiches', icone: 'reader-outline', couleur: '#e84393', compteur: 'toutes' },
  { destination: 'liste-annulees', label: 'Fiches\nSupprimees', icone: 'trash-outline', couleur: '#00b894', compteur: 'supprimees' },
  { destination: 'liste-gagnantes', label: 'Fiches\nGagnantes', icone: 'trophy-outline', couleur: '#e67e22', compteur: 'gagnantes' },
];

export default function EcranAccueil({ utilisateur, onNaviguer, onDeconnecter }: Props) {
  useLangue(); // redessine l'ecran quand la langue change

  const [resume, setResume] = useState<ResumeDuJour | null>(null);
  const [chargement, setChargement] = useState(true);
  const [rafraichit, setRafraichit] = useState(false);

  // Un agent principal supervise ses sous-agents mais ne vend pas de fiches
  // lui-meme : seul un sous-agent (ou l'admin) voit la carte "Creer Fiche".
  const peutVendre = utilisateur.role !== 'agent';
  const cartesVisibles = CARTES.filter((carte) => !carte.reserveVente || peutVendre);

  const charger = useCallback(async () => {
    try {
      const reponse = await appelApi('/tickets/resume-du-jour');
      if (reponse.ok) {
        setResume(await reponse.json());
      }
      // Un echec laisse le compteur precedent a l'ecran plutot qu'un zero :
      // afficher 0 ferait croire au vendeur qu'il n'a rien vendu aujourd'hui.
    } catch {
      // Hors reseau : meme raison, on ne touche pas a ce qui est affiche.
    } finally {
      setChargement(false);
      setRafraichit(false);
    }
  }, []);

  // L'accueil est demonte quand on ouvre une liste, et remonte au retour :
  // les compteurs sont donc a jour chaque fois que le vendeur revient ici,
  // sans qu'il ait a tirer vers le bas.
  useEffect(() => {
    charger();
  }, [charger]);

  // Pendant la coupure, les compteurs affiches sont ceux d'avant : des que le
  // reseau revient, on les reprend au serveur sans que le vendeur ait a tirer
  // la page vers le bas.
  useRechargerAuRetourDuReseau(charger);

  const nombre = (cle?: CleCompteur) => (cle && resume ? resume[cle] : null);

  // Un tiret tant que le serveur n'a pas repondu. Afficher « 0 » ferait croire
  // au vendeur qu'il n'a plus personne a payer, alors qu'on n'en sait rien.
  const personnes = (valeur?: number) =>
    valeur === undefined || valeur === null ? '—' : String(valeur);

  return (
    <ScrollView
      style={styles.conteneur}
      contentContainerStyle={styles.contenu}
      refreshControl={
        <RefreshControl
          refreshing={rafraichit}
          onRefresh={() => {
            setRafraichit(true);
            charger();
          }}
          colors={[BLEU]}
          tintColor={BLEU}
        />
      }
    >
      <View style={styles.entete}>
        {utilisateur.logo_url ? (
          <Image source={{ uri: utilisateur.logo_url }} style={styles.logo} resizeMode="contain" />
        ) : (
          <View style={styles.logoPlaceholder}>
            <Ionicons name="storefront-outline" size={22} color="#bbb" />
          </View>
        )}

        <View style={styles.salutation}>
          <Text style={styles.bonjour}>{tr('Bonjour')} 👋</Text>
          <Text style={styles.nomUtilisateur} numberOfLines={1}>
            {utilisateur.name}
          </Text>
        </View>

        <TouchableOpacity onPress={onDeconnecter} style={styles.boutonDeconnexion}>
          <Ionicons name="power-outline" size={24} color="#dc2626" />
        </TouchableOpacity>
      </View>

      {/* Carte principale : ce que le vendeur veut savoir en ouvrant l'app. */}
      <View style={styles.carteTotal}>
        <View style={styles.bulleDecor} />

        <View style={styles.carteTotalHaut}>
          <View style={styles.carteTotalTextes}>
            <Text style={styles.carteTotalLibelle}>{tr('Total fiches')}</Text>
            {chargement ? (
              <ActivityIndicator color="#fff" style={styles.chargementTotal} />
            ) : (
              <Text style={styles.carteTotalNombre}>{resume?.toutes ?? '—'}</Text>
            )}
            <Text style={styles.carteTotalJour}>{tr("Aujourd'hui")}</Text>
          </View>

          <View style={styles.carteTotalIcone}>
            <Ionicons name="documents-outline" size={28} color="#fff" />
          </View>
        </View>

        <View style={styles.separateur} />

        <View style={styles.carteTotalBas}>
          <Text style={styles.carteTotalBasLibelle}>{tr('Solde')}</Text>
          <Text style={styles.carteTotalBasValeur}>{Number(utilisateur.balance).toFixed(2)}</Text>
        </View>
      </View>

      <View style={styles.grille}>
        {cartesVisibles.map((carte) => {
          const valeur = nombre(carte.compteur);
          return (
            <TouchableOpacity
              key={carte.destination}
              style={styles.carte}
              onPress={() => onNaviguer(carte.destination)}
            >
              <View style={styles.carteHaut}>
                <View style={[styles.iconeCercle, { backgroundColor: carte.couleur }]}>
                  <Ionicons name={carte.icone} size={24} color="#fff" />
                </View>

                {/* La pastille n'apparait qu'une fois le nombre connu : un
                    « 0 » affiche pendant le chargement serait un mensonge. */}
                {valeur !== null && (
                  <View style={[styles.pastille, { backgroundColor: carte.couleur }]}>
                    <Text style={styles.pastilleTexte}>{valeur}</Text>
                  </View>
                )}
              </View>

              <Text style={styles.carteTexte}>{tr(carte.label)}</Text>
              {carte.compteur && <Text style={styles.carteSousTexte}>{tr("Aujourd'hui")}</Text>}
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Combien de CLIENTS gagnants sont deja venus encaisser, et combien
          peuvent encore se presenter. Des personnes, pas des gourdes : c'est
          ce que le vendeur doit anticiper avant de fermer. */}
      <Text style={styles.titreSection}>{tr('Clients gagnants')}</Text>

      <View style={styles.ligneMontants}>
        <View style={[styles.carteMontant, { borderLeftColor: '#00b894' }]}>
          <View style={styles.carteMontantEntete}>
            <Ionicons name="checkmark-circle-outline" size={17} color="#00b894" />
            <Text style={styles.carteMontantLibelle}>{tr('Deja payes')}</Text>
          </View>
          <Text style={[styles.carteMontantValeur, { color: '#00866c' }]}>
            {personnes(resume?.nb_paye)}
          </Text>
        </View>

        <View style={[styles.carteMontant, { borderLeftColor: '#e67e22' }]}>
          <View style={styles.carteMontantEntete}>
            <Ionicons name="time-outline" size={17} color="#e67e22" />
            <Text style={styles.carteMontantLibelle}>{tr('Pas encore payes')}</Text>
          </View>
          <Text style={[styles.carteMontantValeur, { color: '#b8600f' }]}>
            {personnes(resume?.nb_non_paye)}
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  conteneur: {
    flex: 1,
    backgroundColor: '#f4f5fa',
  },
  contenu: {
    padding: 20,
    paddingTop: 54,
    // De quoi faire passer les dernieres cartes au-dessus du bouton « + »,
    // qui flotte a cheval sur la barre de navigation.
    paddingBottom: 62,
  },

  entete: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  logo: {
    width: 46,
    height: 46,
    borderRadius: 12,
  },
  logoPlaceholder: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e5e5e5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  salutation: {
    flex: 1,
  },
  bonjour: {
    fontSize: 13,
    color: '#8a8fa3',
    fontWeight: '600',
  },
  nomUtilisateur: {
    fontSize: 19,
    fontWeight: '800',
    color: '#1b1d29',
    marginTop: 1,
  },
  // Pastille blanche avec la meme ombre que les cartes : l'icone seule se
  // perdait dans le coin de l'ecran.
  boutonDeconnexion: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },

  carteTotal: {
    marginTop: 22,
    backgroundColor: BLEU,
    borderRadius: 22,
    padding: 20,
    overflow: 'hidden',
    shadowColor: BLEU_FONCE,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  // Cercle clair en haut a droite : donne du relief sans degrade, donc sans
  // dependance supplementaire a installer.
  bulleDecor: {
    position: 'absolute',
    top: -46,
    right: -36,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  carteTotalHaut: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  carteTotalTextes: {
    flex: 1,
  },
  carteTotalLibelle: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  carteTotalNombre: {
    color: '#fff',
    fontSize: 46,
    fontWeight: '800',
    lineHeight: 52,
    marginTop: 2,
  },
  chargementTotal: {
    alignSelf: 'flex-start',
    marginVertical: 14,
  },
  carteTotalJour: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 12,
    fontWeight: '600',
  },
  carteTotalIcone: {
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  separateur: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.16)',
    marginTop: 16,
    marginBottom: 12,
  },
  carteTotalBas: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  carteTotalBasLibelle: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 13,
    fontWeight: '600',
  },
  carteTotalBasValeur: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '800',
  },

  grille: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginTop: 22,
    rowGap: 14,
  },
  carte: {
    width: '48%',
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 16,
    minHeight: 132,
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  carteHaut: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconeCercle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pastille: {
    minWidth: 32,
    height: 26,
    borderRadius: 13,
    paddingHorizontal: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pastilleTexte: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '800',
  },
  carteTexte: {
    color: '#1b1d29',
    fontWeight: '700',
    fontSize: 14,
    marginTop: 12,
  },
  carteSousTexte: {
    color: '#9397a8',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },

  titreSection: {
    marginTop: 24,
    marginBottom: 10,
    fontSize: 14,
    fontWeight: '800',
    color: '#1b1d29',
  },
  ligneMontants: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  // Filet de couleur a gauche plutot qu'une grosse pastille : la valeur doit
  // rester la chose la plus visible de la carte.
  carteMontant: {
    width: '48%',
    backgroundColor: '#fff',
    borderRadius: 14,
    borderLeftWidth: 4,
    padding: 14,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  carteMontantEntete: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  carteMontantLibelle: {
    flex: 1,
    color: '#6f7384',
    fontSize: 12,
    fontWeight: '700',
  },
  carteMontantValeur: {
    fontSize: 19,
    fontWeight: '800',
    marginTop: 8,
  },
});
