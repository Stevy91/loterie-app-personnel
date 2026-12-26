import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import SelecteurDate from '../composants/SelecteurDate';
import { alerteSimple } from '../alerte';
import { appelApi } from '../api';
import { Tirage } from '../types';
import { TOUCHE_RETOUR, usePaddingEntete } from './enteteEcran';
import { t as tr, useLangue } from '../i18n';
import { useRechargerAuRetourDuReseau } from '../composants/BandeauHorsLigne';

interface Props {
  onRetour: () => void;
}

const COULEURS_BOULES = ['#2563eb', '#e67e22', '#2563eb'];
const COULEURS_BADGE = ['#7c3aed', '#16a34a', '#e67e22', '#2563eb', '#dc2626', '#0d9488'];

// Logo affiche pour chaque loterie (require statique obligatoire en RN).
// La cle est cherchee dans le nom de base de la loterie (insensible a la casse).
const LOGOS_LOTERIE: { motcle: string; source: ReturnType<typeof require> }[] = [
  { motcle: 'florida', source: require('../assets/FL.png') },
  { motcle: 'georgia', source: require('../assets/GG.png') },
  { motcle: 'new york', source: require('../assets/NY.png') },
  { motcle: 'newyork', source: require('../assets/NY.png') },
  { motcle: 'tennessee', source: require('../assets/TNS.png') },
  { motcle: 'texas', source: require('../assets/TX.png') },
];


function versDateApi(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

// Moments de tirage reconnus. La liste existe pour ne pas amputer un nom qui
// n'en porte pas : sans elle, « New York » deviendrait la zone « New » du
// moment « York ». Une nouvelle plage horaire cote backoffice doit donc etre
// ajoutee ICI aussi -- « Nuit » manquait, et « Georgia Nuit » s'affichait avec
// ses numeros mais sans libelle.
const MOMENTS_TIRAGE = ['matin', 'midi', 'soir', 'nuit'];

// Le nom de la loterie embarque le moment du tirage (ex: "Georgia Matin", "Florida Soir").
// On separe le nom de base (pour regrouper) du moment affiche.
function separerNomEtMoment(nom: string): { base: string; moment: string } {
  const mots = nom.trim().split(/\s+/);
  const dernier = mots[mots.length - 1];
  // Comparaison insensible a la casse : une zone saisie « georgia SOIR »
  // garde son libelle.
  if (MOMENTS_TIRAGE.includes(dernier.toLowerCase())) {
    return { base: mots.slice(0, -1).join(' '), moment: dernier };
  }
  return { base: nom, moment: '' };
}

export default function EcranNumeroGagnant({ onRetour }: Props) {
  useLangue(); // redessine l'ecran quand la langue change
  const paddingEntete = usePaddingEntete();
  const [tirages, setTirages] = useState<Tirage[]>([]);
  const [chargement, setChargement] = useState(true);
  const [date, setDate] = useState(new Date());
  const [recherche, setRecherche] = useState('');

  useEffect(() => {
    charger();
  }, []);

  // Retour du reseau : l'ecran se remplit tout seul, sans que le vendeur
  // ait a ressortir puis revenir.
  useRechargerAuRetourDuReseau(charger);

  async function charger() {
    try {
      setChargement(true);
      const reponse = await appelApi(`/tirages/resultats?date=${versDateApi(date)}`);
      const data: Tirage[] = await reponse.json();
      setTirages(data);
    } catch (e) {
      alerteSimple('Attention', 'Impossible de charger les numeros gagnants.');
    } finally {
      setChargement(false);
    }
  }

  // Regroupement par MARQUE (mot-cle du logo, insensible a la casse) : ainsi
  // "Texas Matin" et "TEXAS Soir" tombent dans la meme carte, meme si la casse
  // ou le libelle exact different. Sinon on regroupe par nom de base normalise.
  const groupes = (() => {
    type Source = ReturnType<typeof require> | { uri: string };
    const map = new Map<string, { cle: string; logo: Source | null; base: string; tirages: Tirage[] }>();

    for (const tirage of tirages) {
      const { base } = separerNomEtMoment(tirage.loterie.nom);
      const marque = LOGOS_LOTERIE.find((l) => base.toLowerCase().includes(l.motcle));
      const cle = marque?.motcle ?? base.toLowerCase();

      // L'image EMBARQUEE d'abord quand la zone en a une : elle s'affiche sans
      // reseau, ce qui compte sur un POS en bord de route. Le serveur ne sert
      // que ce que l'app ne peut pas connaitre -- une image televersee depuis
      // le backoffice, ou une zone creee apres la publication de l'app.
      //
      // L'ordre inverse couterait les logos hors ligne : le serveur renvoie
      // une adresse meme pour les logos livres, et l'app irait la chercher sur
      // le reseau au lieu d'utiliser le fichier qu'elle a sous la main.
      const distant = tirage.loterie.logo_url;
      const prefererDistant = tirage.loterie.logo_personnalise || !marque;
      const logo: Source | null = (prefererDistant && distant)
        ? { uri: distant }
        : (marque?.source ?? (distant ? { uri: distant } : null));

      if (!map.has(cle)) {
        map.set(cle, { cle, logo, base, tirages: [] });
      } else if (!map.get(cle)!.logo && logo) {
        // Une zone du groupe a un logo, les autres non : on prend celui-la.
        map.get(cle)!.logo = logo;
      }

      map.get(cle)!.tirages.push(tirage);
    }
    return Array.from(map.values());
  })();

  const recherM = recherche.toLowerCase();
  const groupesFiltres = groupes.filter((g) => g.base.toLowerCase().includes(recherM) || g.cle.includes(recherM));

  return (
    <View style={styles.conteneur}>
      <View style={[styles.entete, paddingEntete]}>
        <TouchableOpacity hitSlop={TOUCHE_RETOUR} onPress={onRetour} style={styles.iconeRetour}>
          <Ionicons name="arrow-back" size={22} color="#333" />
        </TouchableOpacity>
        <Text style={styles.titre}>{tr('Tirage')}</Text>
        <View style={{ width: 22 }} />
      </View>

      <View style={styles.filtres}>
        <SelecteurDate date={date} onChangerDate={setDate} style={styles.champFiltre} texteStyle={styles.libelleFiltre} />
        <View style={styles.champFiltre}>
          <TextInput
            style={styles.champRecherche}
            placeholder={tr('Tout')}
            placeholderTextColor="#999"
            value={recherche}
            onChangeText={setRecherche}
          />
        </View>
      </View>

      <TouchableOpacity style={styles.boutonRecherche} onPress={charger}>
        <Text style={styles.boutonRechercheTexte}>{tr('Rechercher')}</Text>
      </TouchableOpacity>

      {chargement ? (
        <ActivityIndicator size="large" style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
          {groupesFiltres.length === 0 ? (
            <Text style={styles.vide}>{tr('Aucun resultat pour cette date.')}</Text>
          ) : (
            groupesFiltres.map((groupe, index) => {
              return (
              <View key={groupe.cle} style={styles.carte}>
                {groupe.logo ? (
                  <Image source={groupe.logo} style={styles.logoLoterie} resizeMode="contain" />
                ) : (
                  <View style={[styles.badgeLoterie, { backgroundColor: COULEURS_BADGE[index % COULEURS_BADGE.length] }]}>
                    <Text style={styles.badgeLoterieTexte}>{groupe.base}</Text>
                  </View>
                )}

                <View style={styles.zoneResultats}>
                  {groupe.tirages.map((tirage) => {
                    const { moment } = separerNomEtMoment(tirage.loterie.nom);
                    const numeros = [tirage.numero_1, tirage.numero_2, tirage.numero_3].filter(
                      (n): n is string => !!n
                    );
                    return (
                      <View key={tirage.id} style={styles.ligneResultat}>
                        <Text style={styles.momentTexte}>{tr(moment)}</Text>
                        <View style={styles.boules}>
                          {numeros.map((numero, i) => (
                            <View
                              key={i}
                              style={[styles.boule, { backgroundColor: COULEURS_BOULES[i % COULEURS_BOULES.length] }]}
                            >
                              <Text style={styles.bouleTexte}>{numero}</Text>
                            </View>
                          ))}
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>
            );
            })
          )}
        </ScrollView>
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
    paddingVertical: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  libelleFiltre: {
    fontSize: 13,
    color: '#333',
    fontWeight: '600',
    paddingVertical: 8,
  },
  champRecherche: {
    width: '100%',
    textAlign: 'center',
    paddingVertical: 8,
    color: '#333',
    fontWeight: '600',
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
  vide: {
    textAlign: 'center',
    color: '#999',
    marginTop: 30,
  },
  carte: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
    gap: 12,
  },
  logoLoterie: {
    width: 80,
    height: 80,
  },
  badgeLoterie: {
    width: 80,
    height: 80,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  badgeLoterieTexte: {
    color: '#fff',
    fontWeight: '700',
    textAlign: 'center',
    fontSize: 12,
  },
  zoneResultats: {
    flex: 1,
    gap: 8,
  },
  ligneResultat: {
    gap: 4,
  },
  momentTexte: {
    fontWeight: '700',
    color: '#333',
  },
  boules: {
    flexDirection: 'row',
    gap: 6,
  },
  boule: {
    minWidth: 40,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  bouleTexte: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 12,
  },
});
