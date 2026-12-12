import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t, useLangue } from '../i18n';

export type Onglet = 'fiche' | 'rapport' | 'scanner' | 'parametre';

interface Props {
  onglet: Onglet;
  onChanger: (onglet: Onglet) => void;
  /**
   * Laisse un creux au milieu de la barre pour le bouton « + ». Le bouton
   * lui-meme est dessine par Racine (App.tsx), par-dessus toute la page :
   * s'il vivait ici, il faudrait reserver de la hauteur au-dessus de la
   * barre, et cette reserve se voyait comme un bandeau blanc.
   */
  creuxCentral: boolean;
}

const ONGLETS: { cle: Onglet; label: string; icone: keyof typeof Ionicons.glyphMap }[] = [
  { cle: 'fiche', label: 'Fiche', icone: 'document-text-outline' },
  { cle: 'rapport', label: 'Rapport', icone: 'stats-chart-outline' },
  { cle: 'scanner', label: 'Scanner', icone: 'camera-outline' },
  { cle: 'parametre', label: 'Parametre', icone: 'settings-outline' },
];

export default function BarreNavigation({ onglet, onChanger, creuxCentral }: Props) {
  useLangue(); // les onglets changent de langue sans redemarrage
  const insets = useSafeAreaInsets();

  const rendreOnglet = (o: (typeof ONGLETS)[number]) => {
    const actif = o.cle === onglet;
    const couleur = actif ? '#6c5ce7' : '#999';
    return (
      <TouchableOpacity key={o.cle} style={styles.onglet} onPress={() => onChanger(o.cle)}>
        <Ionicons name={o.icone} size={22} color={couleur} />
        <Text style={[styles.label, { color: couleur }]}>{t(o.label)}</Text>
      </TouchableOpacity>
    );
  };

  // Le bouton se glisse au MILIEU des onglets, pas a cote : deux a gauche,
  // deux a droite.
  const gauche = ONGLETS.slice(0, 2);
  const droite = ONGLETS.slice(2);

  return (
    <View style={[styles.barre, { paddingBottom: Math.max(8, insets.bottom) }]}>
      {gauche.map(rendreOnglet)}
      {creuxCentral && <View style={styles.creux} />}
      {droite.map(rendreOnglet)}
    </View>
  );
}

const styles = StyleSheet.create({
  barre: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#eee',
    backgroundColor: '#fff',
    paddingBottom: 8,
    paddingTop: 6,
  },
  onglet: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  // Meme largeur qu'un onglet : les quatre onglets restent repartis
  // regulierement de part et d'autre du bouton.
  creux: {
    flex: 1,
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
  },
});
