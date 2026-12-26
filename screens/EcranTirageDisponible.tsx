import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { alerteSimple } from '../alerte';
import { appelApi } from '../api';
import { Loterie } from '../types';
import { TOUCHE_RETOUR, usePaddingEntete } from './enteteEcran';
import { t as tr, useLangue } from '../i18n';
import { useRechargerAuRetourDuReseau } from '../composants/BandeauHorsLigne';

interface Props {
  onRetour: () => void;
}

export default function EcranTirageDisponible({ onRetour }: Props) {
  useLangue(); // redessine l'ecran quand la langue change
  const paddingEntete = usePaddingEntete();
  const [loteries, setLoteries] = useState<Loterie[]>([]);
  const [chargement, setChargement] = useState(true);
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
      const reponse = await appelApi('/loteries');
      const data: Loterie[] = await reponse.json();
      setLoteries(data);
    } catch (e) {
      alerteSimple('Attention', 'Impossible de charger les tirages disponibles.');
    } finally {
      setChargement(false);
    }
  }

  const loteriesFiltrees = loteries.filter((l) => l.nom.toLowerCase().includes(recherche.toLowerCase()));

  return (
    <View style={styles.conteneur}>
      <View style={[styles.entete, paddingEntete]}>
        <TouchableOpacity hitSlop={TOUCHE_RETOUR} onPress={onRetour} style={styles.iconeRetour}>
          <Ionicons name="arrow-back" size={22} color="#333" />
        </TouchableOpacity>
        <Text style={styles.titre}>{tr('Tirage disponible')}</Text>
        <View style={{ width: 22 }} />
      </View>

      <View style={styles.zoneRecherche}>
        <TextInput
          style={styles.recherche}
          placeholder={tr('Rechercher')}
          placeholderTextColor="rgba(255,255,255,0.85)"
          value={recherche}
          onChangeText={setRecherche}
        />
      </View>

      <View style={styles.ligneEntete}>
        <Text style={[styles.celluleEntete, { flex: 1.2 }]}>{tr('Tirage')}</Text>
        <Text style={[styles.celluleEntete, { flex: 1 }]}>{tr('Ouverture')}</Text>
        <Text style={[styles.celluleEntete, { flex: 1 }]}>{tr('Fermeture')}</Text>
      </View>

      {chargement ? (
        <ActivityIndicator size="large" style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
          {loteriesFiltrees.length === 0 ? (
            <Text style={styles.vide}>{tr('Aucun tirage trouve.')}</Text>
          ) : (
            loteriesFiltrees.map((l) => (
              <View key={l.id} style={styles.ligne}>
                <Text style={[styles.celluleTirage, { flex: 1.2 }]}>{l.nom}</Text>
                <Text style={[styles.cellule, { flex: 1 }]}>{l.heure_ouverture}</Text>
                <Text style={[styles.cellule, { flex: 1 }]}>{l.heure_fermeture}</Text>
              </View>
            ))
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
  zoneRecherche: {
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  recherche: {
    backgroundColor: '#e67e22',
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    color: '#fff',
    textAlign: 'center',
    fontWeight: '600',
  },
  ligneEntete: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 8,
  },
  celluleEntete: {
    fontWeight: '700',
    color: '#333',
  },
  ligne: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  celluleTirage: {
    color: '#2563eb',
    fontWeight: '600',
  },
  cellule: {
    color: '#555',
  },
  vide: {
    textAlign: 'center',
    color: '#999',
    marginTop: 40,
  },
});
