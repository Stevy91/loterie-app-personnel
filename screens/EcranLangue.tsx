import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { definirLangue, Langue, t, useLangue } from '../i18n';
import { TOUCHE_RETOUR, usePaddingEntete } from './enteteEcran';

interface Props {
  onRetour: () => void;
}

/**
 * Choix de la langue de l'application.
 *
 * Le choix vit sur CE terminal, pas sur le compte : deux vendeurs qui se
 * relaient sur le meme POS ne se changent pas la langue l'un a l'autre.
 *
 * Chaque langue est ecrite DANS cette langue -- « Kreyòl », pas « Creole ».
 * Quelqu'un qui ne lit pas le francais doit pouvoir reconnaitre la sienne.
 */
export default function EcranLangue({ onRetour }: Props) {
  const paddingEntete = usePaddingEntete();
  const langueActive = useLangue();

  const langues: { code: Langue; nom: string; detail: string }[] = [
    { code: 'fr', nom: 'Français', detail: 'Langue par defaut' },
    { code: 'ht', nom: 'Kreyòl ayisyen', detail: 'Lang peyi a' },
  ];

  return (
    <View style={styles.conteneur}>
      <View style={[styles.entete, paddingEntete]}>
        <TouchableOpacity hitSlop={TOUCHE_RETOUR} onPress={onRetour} style={styles.iconeRetour}>
          <Ionicons name="arrow-back" size={22} color="#333" />
        </TouchableOpacity>
        <Text style={styles.titre}>{t('Langue')}</Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 16 }}>
        {langues.map((l) => {
          const actif = langueActive === l.code;

          return (
            <TouchableOpacity
              key={l.code}
              style={[styles.carte, actif && styles.carteActive]}
              onPress={() => definirLangue(l.code)}
              activeOpacity={0.85}
            >
              <Ionicons
                name={actif ? 'radio-button-on' : 'radio-button-off'}
                size={22}
                color={actif ? '#2563eb' : '#9ca3af'}
              />
              <View style={styles.texte}>
                <Text style={styles.nom}>{l.nom}</Text>
                <Text style={styles.detail}>{l.detail}</Text>
              </View>
            </TouchableOpacity>
          );
        })}

        {/* Dit franchement ou en est la traduction : un vendeur qui voit du
            francais apres avoir choisi le kreyol doit savoir que c'est normal
            et non une panne. */}
        <Text style={styles.note}>Tradiksyon kreyòl la ap kontinye. Tèks ki poko tradui ap parèt an franse.</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  conteneur: { flex: 1, backgroundColor: '#f5f6fa' },
  entete: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  iconeRetour: { padding: 8 },
  titre: { fontSize: 17, fontWeight: '700', color: '#111827' },
  carte: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  carteActive: { borderColor: '#2563eb', backgroundColor: '#eff6ff' },
  texte: { flex: 1 },
  nom: { fontSize: 16, fontWeight: '700', color: '#111827' },
  detail: { fontSize: 13, color: '#6b7280', marginTop: 2 },
  note: { marginTop: 14, fontSize: 13, lineHeight: 19, color: '#6b7280' },
});
