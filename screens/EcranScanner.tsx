import { useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { StatusBar } from 'expo-status-bar';
import Ionicons from '@expo/vector-icons/Ionicons';

import { appelApi } from '../api';
import { Utilisateur } from '../auth';
import SelecteurDate from '../composants/SelecteurDate';
import { TicketResponse } from '../types';
import EcranDetailFiche from './EcranDetailFiche';
import { t as tr, useLangue } from '../i18n';

/** La date au format attendu par l'API (AAAA-MM-JJ), au fuseau du terminal. */
function versDateApi(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

interface Props {
  utilisateur: Utilisateur;
}

export default function EcranScanner({ utilisateur }: Props) {
  useLangue(); // redessine l'ecran quand la langue change
  const [permission, requestPermission] = useCameraPermissions();
  const [ticketId, setTicketId] = useState<number | null>(null);
  const [scanEnCours, setScanEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  // Saisie manuelle du numero de fiche (secours quand le QR imprime est trop pale).
  const [saisieVisible, setSaisieVisible] = useState(false);
  const [numeroSaisi, setNumeroSaisi] = useState('');
  const [rechercheEnCours, setRechercheEnCours] = useState(false);
  // Le numero repart de TCK-0001 chaque matin : il ne designe une fiche qu'avec
  // sa journee. Par defaut aujourd'hui -- le vendeur verifie presque toujours
  // une fiche qu'il vient de vendre -- et la date imprimee sur la fiche permet
  // de remonter plus loin.
  const [dateFiche, setDateFiche] = useState(new Date());

  // Le detail d'une fiche scannee s'ouvre par-dessus la camera : le bouton
  // retour du POS revient au scanner plutot que de quitter l'onglet.
  useEffect(() => {
    if (ticketId === null) return;

    const abonnement = BackHandler.addEventListener('hardwareBackPress', () => {
      setTicketId(null);
      setScanEnCours(false);
      setErreur(null);
      return true;
    });

    return () => abonnement.remove();
  }, [ticketId]);

  async function ouvrirParNumero() {
    const numero = numeroSaisi.trim();
    if (!numero) return;
    try {
      setRechercheEnCours(true);
      const reponse = await appelApi(
        `/tickets/numero/${encodeURIComponent(numero)}?date=${versDateApi(dateFiche)}`
      );
      if (!reponse.ok) {
        setErreur(tr('Aucune fiche ne correspond a ce numero.'));
        return;
      }
      const ticket: TicketResponse = await reponse.json();
      setSaisieVisible(false);
      setNumeroSaisi('');
      setDateFiche(new Date());
      setErreur(null);
      setTicketId(ticket.id);
    } catch {
      setErreur(tr('Impossible de rechercher la fiche. Verifie ta connexion.'));
    } finally {
      setRechercheEnCours(false);
    }
  }

  // Une fiche a ete scannee : on ouvre directement son detail.
  if (ticketId !== null) {
    return (
      <EcranDetailFiche
        ticketId={ticketId}
        utilisateur={utilisateur}
        onRetour={() => {
          setTicketId(null);
          setScanEnCours(false);
          setErreur(null);
        }}
      />
    );
  }

  function surScan(resultat: { data: string }) {
    if (scanEnCours) return;
    setScanEnCours(true);

    // Le QR imprime contient "FICHE:{id}" ; on tolere aussi un simple nombre.
    const correspondance = resultat.data.match(/(\d+)/);
    if (!correspondance) {
      setErreur(tr("Ce QR code n'est pas une fiche valide."));
      setScanEnCours(false);
      return;
    }
    setTicketId(parseInt(correspondance[1], 10));
  }

  if (!permission) {
    return (
      <View style={styles.centre}>
        <Text style={styles.texte}>{tr('Chargement de la camera...')}</Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.centre}>
        <Ionicons name="camera-outline" size={48} color="#ccc" />
        <Text style={styles.texte}>{tr("Autorise l'acces a la camera pour scanner les fiches.")}</Text>
        <TouchableOpacity style={styles.bouton} onPress={requestPermission}>
          <Text style={styles.boutonTexte}>{tr('Autoriser la camera')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.conteneur}>
      {/* Icones claires sur le fond noir de la camera. En quittant l'ecran, ce
          composant est demonte et expo-status-bar restaure le style de l'app. */}
      <StatusBar style="light" />
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        autofocus="on"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={scanEnCours ? undefined : surScan}
      />

      {/* Cadre de visee + consignes. box-none : le calque ne bloque pas les
          touches, mais ses enfants (le bouton) restent cliquables. */}
      <View style={styles.calque} pointerEvents="box-none">
        <Text style={styles.titre}>{tr('Scanner une fiche')}</Text>
        <View style={styles.cadre} />
        <Text style={styles.consigne}>{tr('Vise le QR code au bas de la fiche')}</Text>

        {/* Secours : saisir le numero de fiche a la main (centre, sous le texte) */}
        <TouchableOpacity style={styles.boutonManuel} onPress={() => setSaisieVisible(true)}>
          <Ionicons name="keypad-outline" size={18} color="#fff" />
          <Text style={styles.boutonManuelTexte}>{tr('Saisir le numero')}</Text>
        </TouchableOpacity>
      </View>

      {saisieVisible && (
        <View style={styles.fondSaisie}>
          <View style={styles.carteSaisie}>
            <Text style={styles.titreSaisie}>{tr('Numero de la fiche')}</Text>
            <TextInput
              style={styles.champSaisie}
              placeholder={tr('Ex: TCK-0586')}
              placeholderTextColor="#999"
              autoCapitalize="characters"
              autoFocus
              value={numeroSaisi}
              onChangeText={setNumeroSaisi}
            />

            {/* Le meme numero existe une fois par jour : la date imprimee sur
                la fiche dit de laquelle il s'agit. */}
            <Text style={styles.labelDate}>{tr('Date imprimee sur la fiche')}</Text>
            <SelecteurDate
              date={dateFiche}
              onChangerDate={setDateFiche}
              style={styles.champDate}
              texteStyle={styles.texteDate}
            />

            <View style={styles.boutonsSaisie}>
              <TouchableOpacity
                style={[styles.boutonSaisie, styles.boutonSaisieSecondaire]}
                onPress={() => {
                  setSaisieVisible(false);
                  setNumeroSaisi('');
                  setDateFiche(new Date());
                }}
              >
                <Text style={styles.boutonSaisieTexte}>{tr('Annuler')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.boutonSaisie} onPress={ouvrirParNumero} disabled={rechercheEnCours}>
                {rechercheEnCours ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.boutonSaisieTexte}>{tr('Ouvrir')}</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      {erreur && (
        <View style={styles.barreErreur}>
          <Text style={styles.barreErreurTexte}>{erreur}</Text>
          <TouchableOpacity
            onPress={() => {
              setErreur(null);
              setScanEnCours(false);
            }}
          >
            <Text style={styles.barreErreurAction}>{tr('Reessayer')}</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  conteneur: {
    flex: 1,
    backgroundColor: '#000',
  },
  centre: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    padding: 24,
  },
  texte: {
    color: '#666',
    textAlign: 'center',
  },
  calque: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 60,
  },
  titre: {
    position: 'absolute',
    top: 60,
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
  },
  cadre: {
    width: 240,
    height: 240,
    borderWidth: 3,
    borderColor: '#fff',
    borderRadius: 20,
    backgroundColor: 'transparent',
  },
  consigne: {
    marginTop: 20,
    color: '#fff',
    fontSize: 14,
  },
  bouton: {
    backgroundColor: '#6c5ce7',
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 20,
  },
  boutonTexte: {
    color: '#fff',
    fontWeight: '700',
  },
  barreErreur: {
    position: 'absolute',
    bottom: 30,
    left: 20,
    right: 20,
    backgroundColor: 'rgba(220,38,38,0.95)',
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  barreErreurTexte: {
    color: '#fff',
    flex: 1,
  },
  barreErreurAction: {
    color: '#fff',
    fontWeight: '700',
    marginLeft: 12,
  },
  boutonManuel: {
    marginTop: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(108,92,231,0.95)',
    borderRadius: 22,
    paddingVertical: 11,
    paddingHorizontal: 18,
  },
  boutonManuelTexte: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 14,
  },
  fondSaisie: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  carteSaisie: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
  },
  titreSaisie: {
    fontSize: 16,
    fontWeight: '700',
    color: '#333',
    marginBottom: 12,
  },
  champSaisie: {
    borderWidth: 1.5,
    borderColor: '#e5e7eb',
    backgroundColor: '#f9fafb',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    fontSize: 15,
    // Couleur explicite : sinon blanche en mode sombre, sur ce fond clair.
    color: '#111827',
  },
  labelDate: {
    marginTop: 14,
    marginBottom: 6,
    fontSize: 12,
    fontWeight: '600',
    color: '#6b7280',
  },
  champDate: {
    borderWidth: 1.5,
    borderColor: '#e5e7eb',
    backgroundColor: '#f9fafb',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  texteDate: {
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
  },
  boutonsSaisie: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  boutonSaisie: {
    flex: 1,
    backgroundColor: '#6c5ce7',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  boutonSaisieSecondaire: {
    backgroundColor: '#6b7280',
  },
  boutonSaisieTexte: {
    color: '#fff',
    fontWeight: '700',
  },
});
