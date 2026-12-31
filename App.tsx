import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Image, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { StatusBar } from 'expo-status-bar';

import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { alerteSimple } from './alerte';
import { appelApi, definirGestionnaireSuspension } from './api';
import BandeauHorsLigne, { useHorsLigne } from './composants/BandeauHorsLigne';
import { useNotificationsResultats } from './notifications';
import { connecter, deconnecter, mettreAJourUtilisateurStocke, recupererSession, Utilisateur } from './auth';
import { API_URL } from './config';
import { fetchAvecTimeout } from './fetchAvecTimeout';
import BarreNavigation, { Onglet } from './screens/BarreNavigation';
import EcranAccueil, { Destination } from './screens/EcranAccueil';
import EcranCreerFiche from './screens/EcranCreerFiche';
import EcranListeFiches from './screens/EcranListeFiches';
import EcranParametre from './screens/EcranParametre';
import EcranRapport from './screens/EcranRapport';
import EcranScanner from './screens/EcranScanner';
import PopupGlobal from './screens/PopupGlobal';
import { chargerLangue, t as tr, useLangue } from './i18n';

export default function App() {
  const [verificationSession, setVerificationSession] = useState(true);
  const [utilisateur, setUtilisateur] = useState<Utilisateur | null>(null);
  const [onglet, setOnglet] = useState<Onglet>('fiche');
  const [ecran, setEcran] = useState<'accueil' | Destination>('accueil');

  // Fait sonner le telephone quand un resultat tombe, quel que soit l'ecran
  // affiche : branche ici, et pas dans un ecran, pour survivre a la
  // navigation. S'arrete tout seul a la deconnexion.
  //
  // L'utilisateur entier et non « utilisateur !== null » : l'heure du
  // dernier resultat annonce est gardee par compte, pour que le rattrapage
  // a l'ouverture ne melange pas deux vendeurs sur la meme tablette.
  useNotificationsResultats(utilisateur);

  // Pile de navigation : permet au bouton retour du POS de revenir a l'ecran
  // precedent au lieu de fermer l'application. Un ref (et non un state) pour que
  // le gestionnaire du bouton lise toujours la pile a jour.
  const historique = useRef<{ onglet: Onglet; ecran: 'accueil' | Destination }[]>([]);

  /** Empile la position courante puis navigue vers la nouvelle. */
  function naviguer(suivant: { onglet?: Onglet; ecran?: 'accueil' | Destination }) {
    historique.current.push({ onglet, ecran });
    if (suivant.onglet !== undefined) setOnglet(suivant.onglet);
    if (suivant.ecran !== undefined) setEcran(suivant.ecran);
  }

  /** Revient a l'ecran precedent. Retourne false si la pile est vide. */
  function retourArriere(): boolean {
    const precedent = historique.current.pop();
    if (!precedent) return false;

    setOnglet(precedent.onglet);
    setEcran(precedent.ecran);
    return true;
  }

  /** Fleche retour d'un ecran : recule d'un cran, ou retombe sur l'accueil. */
  function retournerOuAccueil() {
    if (retourArriere()) return;

    setOnglet('fiche');
    setEcran('accueil');
  }

  // Bouton retour materiel / barre de navigation Android.
  useEffect(() => {
    const abonnement = BackHandler.addEventListener('hardwareBackPress', () => {
      // Sur l'ecran de connexion, on laisse Android fermer l'app.
      if (!utilisateur) return false;

      // true = evenement consomme (on reste dans l'app) ;
      // false = pile vide, on est a la racine -> Android ferme l'app.
      return retourArriere();
    });

    return () => abonnement.remove();
  }, [utilisateur]);

  useEffect(() => {
    // La langue choisie est relue AVANT la session : l'ecran de connexion
    // doit deja sortir dans la bonne langue, pas basculer apres coup.
    chargerLangue()
      .catch(() => {})
      .then(() => recupererSession())
      .then((session) => setUtilisateur(session?.user ?? null))
      .finally(() => setVerificationSession(false));
  }, []);

  // Session invalidee : compte suspendu (403) OU token revoque/expire (401,
  // typiquement quand le proprietaire/agent est suspendu et que les tokens du
  // reseau sont supprimes). Dans les deux cas on vide la session et on renvoie
  // a l'ecran de connexion au lieu de laisser l'app planter.
  useEffect(() => {
    definirGestionnaireSuspension(() => {
      deconnecter().catch(() => {});
      setUtilisateur(null);
      setOnglet('fiche');
      setEcran('accueil');
      alerteSimple(
        'Session terminee',
        "Ce compte a ete suspendu ou ta session a expire. Reconnecte-toi. Si le probleme persiste, contacte ton administrateur."
      );
    });
    return () => definirGestionnaireSuspension(null);
  }, []);

  // Le solde affiche (utilisateur.balance) est capture au login et ne bouge plus
  // tout seul : chaque vente/paiement le modifie cote serveur, donc on le
  // rafraichit a chaque changement d'ecran pour ne jamais montrer une valeur perimee.
  useEffect(() => {
    if (!utilisateur) return;

    appelApi('/me')
      .then((reponse) => (reponse.ok ? reponse.json() : null))
      .then((donnees) => {
        if (!donnees) return;
        setUtilisateur((precedent) => (precedent ? { ...precedent, ...donnees } : precedent));
        mettreAJourUtilisateurStocke(donnees).catch(() => {});
      })
      .catch(() => {});
  }, [ecran, onglet, Boolean(utilisateur)]);

  async function seDeconnecter() {
    await deconnecter();
    setUtilisateur(null);
    setOnglet('fiche');
    setEcran('accueil');
    historique.current = [];
  }

  function changerOnglet(nouvelOnglet: Onglet) {
    if (nouvelOnglet === onglet) return;

    naviguer(nouvelOnglet === 'fiche' ? { onglet: 'fiche', ecran: 'accueil' } : { onglet: nouvelOnglet });
  }

  // Les titres restent ecrits en francais : c'est la cle de traduction, pas
  // le texte affiche (voir tr() au point d'affichage).
  const titresParDestination: Record<Exclude<Destination, 'creer'>, string> = {
    'liste-toutes': 'Liste Fiches',
    'liste-annulees': 'Liste Fiches Supprimees',
    'liste-gagnantes': 'Liste Fiches Gagnantes',
  };

  const filtreParDestination: Record<Exclude<Destination, 'creer'>, 'toutes' | 'annulees' | 'gagnantes'> = {
    'liste-toutes': 'toutes',
    'liste-annulees': 'annulees',
    'liste-gagnantes': 'gagnantes',
  };

  let contenu;
  let afficherNav = false;

  if (verificationSession) {
    contenu = (
      <View style={styles.centre}>
        <ActivityIndicator size="large" />
      </View>
    );
  } else if (!utilisateur) {
    contenu = <EcranConnexion onConnecte={setUtilisateur} />;
  } else if (onglet === 'rapport') {
    contenu = <EcranRapport utilisateur={utilisateur} onRetour={retournerOuAccueil} />;
    afficherNav = true;
  } else if (onglet === 'scanner') {
    contenu = <EcranScanner utilisateur={utilisateur} />;
    afficherNav = true;
  } else if (onglet === 'parametre') {
    contenu = <EcranParametre utilisateur={utilisateur} onDeconnecter={seDeconnecter} />;
    afficherNav = true;
  } else if (ecran === 'accueil') {
    contenu = (
      <EcranAccueil
        utilisateur={utilisateur}
        onNaviguer={(destination) => naviguer({ ecran: destination })}
        onDeconnecter={seDeconnecter}
      />
    );
    afficherNav = true;
  } else if (ecran === 'creer') {
    contenu = <EcranCreerFiche utilisateur={utilisateur} onRetour={retournerOuAccueil} />;
  } else {
    contenu = (
      <EcranListeFiches
        titre={tr(titresParDestination[ecran])}
        filtre={filtreParDestination[ecran]}
        utilisateur={utilisateur}
        onRetour={retournerOuAccueil}
      />
    );
  }

  return (
    <SafeAreaProvider>
      <Racine
        contenu={contenu}
        afficherNav={afficherNav}
        onglet={onglet}
        onChangerOnglet={changerOnglet}
        onCreer={() => naviguer({ onglet: 'fiche', ecran: 'creer' })}
        // Meme regle que la carte « Creer Fiche » de l'accueil : un agent
        // principal supervise mais ne vend pas.
        afficherCreer={Boolean(utilisateur) && utilisateur?.role !== 'agent'}
        connecte={Boolean(utilisateur)}
      />
    </SafeAreaProvider>
  );
}

/**
 * Coque de l'application.
 *
 * L'app dessine sous la barre d'etat (edge-to-edge). La camera du scanner y
 * peint du noir, et ce noir restait visible apres avoir quitte l'onglet. On
 * recouvre donc systematiquement cette bande d'un aplat blanc place au-dessus
 * de tout : les ecrans reservent deja 50-60px de marge haute, rien n'est
 * masque. L'ecran de connexion garde son fond plein ecran (bande non peinte).
 */
function Racine({
  contenu,
  afficherNav,
  onglet,
  onChangerOnglet,
  onCreer,
  afficherCreer,
  connecte,
}: {
  contenu: React.ReactNode;
  afficherNav: boolean;
  onglet: Onglet;
  onChangerOnglet: (o: Onglet) => void;
  onCreer: () => void;
  afficherCreer: boolean;
  connecte: boolean;
}) {
  const insets = useSafeAreaInsets();
  // Hauteur reelle de la barre, mesuree : elle depend de l'encoche du bas,
  // qui varie d'un appareil a l'autre. C'est elle qui place le bouton « + »
  // a cheval sur le bord superieur de la barre.
  const [hauteurBarre, definirHauteurBarre] = useState(0);
  const horsLigne = useHorsLigne();

  return (
    <View style={styles.racine}>
      {/* Sous le bandeau rouge, l'heure et la batterie passent en blanc. */}
      <StatusBar style={horsLigne ? 'light' : 'dark'} />
      {horsLigne && <BandeauHorsLigne hautInset={insets.top} />}
      <View style={styles.zoneContenu}>{contenu}</View>
      {afficherNav && (
        <View onLayout={(e) => definirHauteurBarre(e.nativeEvent.layout.height)}>
          <BarreNavigation
            onglet={onglet}
            onChanger={onChangerOnglet}
            creuxCentral={afficherCreer}
          />
        </View>
      )}

      {/* Le bouton est pose ICI, par-dessus toute la page, et non dans la
          barre : s'il vivait dans la barre, il faudrait reserver de la
          hauteur au-dessus d'elle, et cette reserve se voyait comme un
          bandeau blanc de chaque cote du bouton. */}
      {afficherNav && afficherCreer && hauteurBarre > 0 && (
        <View
          pointerEvents="box-none"
          style={[styles.zoneBoutonCreer, { bottom: hauteurBarre - TAILLE_BOUTON / 2 }]}
        >
          <TouchableOpacity style={styles.boutonCreer} onPress={onCreer}>
            <Ionicons name="add" size={32} color="#fff" />
          </TouchableOpacity>
        </View>
      )}
      {/* Pas d'aplat blanc quand le bandeau est la : il repeindrait en blanc
          la bande rouge qui remonte sous l'horloge. */}
      {connecte && !horsLigne && insets.top > 0 && (
        <View pointerEvents="none" style={[styles.bandeStatut, { height: insets.top }]} />
      )}
      <PopupGlobal />
    </View>
  );
}

function EcranConnexion({ onConnecte }: { onConnecte: (u: Utilisateur) => void }) {
  useLangue(); // l'ecran de connexion suit la langue choisie sur ce terminal
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [motDePasseVisible, setMotDePasseVisible] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [nomCompagnie, setNomCompagnie] = useState<string | null>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  // Le serveur peut annoncer un logo que l'appareil n'arrive pas a charger :
  // fichier encore inaccessible, reseau coupe au mauvais moment. Sans ce
  // temoin, l'ecran garde un disque blanc vide -- vu sur le terminal du
  // client. On retombe alors sur l'avatar, qui a au moins du sens.
  const [logoIllisible, setLogoIllisible] = useState(false);

  useEffect(() => {
    fetchAvecTimeout(`${API_URL}/configuration?_=${Date.now()}`, {
      headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
    })
      .then((reponse) => reponse.json())
      .then((data) => {
        setNomCompagnie(data.app_name ?? null);
        setLogoUrl(data.logo_url ?? null);
        // Nouvelle adresse : on redonne sa chance a l'image.
        setLogoIllisible(false);
      })
      .catch(() => {});
  }, []);

  async function seConnecter() {
    if (!username || !password) {
      alerteSimple('Champs manquants', "Entre ton nom d'utilisateur et ton mot de passe.");
      return;
    }

    try {
      setEnCours(true);
      const utilisateur = await connecter(username.trim(), password);
      onConnecte(utilisateur);
    } catch (e: any) {
      alerteSimple('Connexion impossible', e?.message ?? "Verifie ta connexion internet et tes identifiants, puis reessaie.");
    } finally {
      setEnCours(false);
    }
  }

  return (
    <View style={styles.loginFond}>
      {/* Le fond de cet ecran est bleu profond : une barre d'etat sombre y
          deviendrait illisible. */}
      <StatusBar style="light" />

      {/* Fond aux couleurs de la maison : bleu royal du logo, vagues rouges et
          dorees en bas. Reprendre la palette du client plutot qu'un decor
          generique -- c'est son enseigne que le vendeur voit au demarrage. */}
      <Svg style={StyleSheet.absoluteFill} viewBox="0 0 375 812" preserveAspectRatio="xMidYMid slice">
        <Defs>
          <LinearGradient id="fondLogin" x1="0" y1="0" x2="0.3" y2="1">
            <Stop offset="0" stopColor="#0d2a6b" />
            <Stop offset="0.45" stopColor="#1e46a8" />
            <Stop offset="1" stopColor="#0a1f52" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="375" height="812" fill="url(#fondLogin)" />

        {/* Une seule courbe, a peine plus claire que le fond. Elle donne de la
            profondeur sans ajouter de couleur : l'ecran s'en tient au bleu du
            logo, au blanc des champs, et a l'or du bouton. */}
        <Path fill="#ffffff" opacity={0.05} d="M0,560 C110,512 240,470 375,506 L375,812 L0,812 Z" />
      </Svg>

      <View style={styles.loginContenu}>
        {logoUrl && !logoIllisible ? (
          // Le logo dans un disque blanc, de la meme forme que l'avatar qu'il
          // remplace. Le disque est indispensable : la plupart des logos sont
          // sur fond blanc et seraient illisibles poses directement sur le
          // bleu, avec un coin carre qui jure avec le reste de l'ecran.
          <View style={styles.loginLogoCercle}>
            <Image
              source={{ uri: logoUrl }}
              style={styles.loginLogo}
              resizeMode="contain"
              // Android ne decode pas le JPEG progressif sans cette option, et
              // n'en dit rien : l'image reste blanche et onError ne part
              // jamais. Le serveur reencode desormais les logos a l'arrivee,
              // mais ceux televerses avant cette correction dorment encore sur
              // les serveurs des clients.
              progressiveRenderingEnabled
              onError={() => setLogoIllisible(true)}
            />
          </View>
        ) : (
          <View style={styles.loginAvatar}>
            <Ionicons name="person" size={42} color="#fff" />
          </View>
        )}

        <View style={styles.loginChamp}>
          <TextInput
            style={styles.loginInput}
            autoCapitalize="none"
            autoCorrect={false}
            value={username}
            onChangeText={setUsername}
            placeholder={tr("Nom d'utilisateur")}
            placeholderTextColor="rgba(18,45,80,0.5)"
          />
        </View>

        <View style={[styles.loginChamp, styles.loginChampMotDePasse]}>
          <TextInput
            style={[styles.loginInput, { flex: 1 }]}
            secureTextEntry={!motDePasseVisible}
            value={password}
            onChangeText={setPassword}
            placeholder={tr('Mot de passe')}
            placeholderTextColor="rgba(18,45,80,0.5)"
          />
          <TouchableOpacity onPress={() => setMotDePasseVisible((v) => !v)} hitSlop={10}>
            <Ionicons name={motDePasseVisible ? 'eye-off-outline' : 'eye-outline'} size={20} color="rgba(18,45,80,0.6)" />
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.loginBouton} onPress={seConnecter} disabled={enCours} activeOpacity={0.85}>
          {/* Bleu et non blanc : le bouton est dore, un sablier blanc y
              disparaitrait. */}
          {enCours ? <ActivityIndicator color="#0d2a6b" /> : <Text style={styles.loginBoutonTexte}>{tr('Se connecter')}</Text>}
        </TouchableOpacity>
      </View>
    </View>
  );
}

/** Diametre du bouton rond « + » de la barre de navigation. */
const TAILLE_BOUTON = 58;

const styles = StyleSheet.create({
  zoneBoutonCreer: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  boutonCreer: {
    width: TAILLE_BOUTON,
    height: TAILLE_BOUTON,
    borderRadius: TAILLE_BOUTON / 2,
    backgroundColor: '#6c5ce7',
    alignItems: 'center',
    justifyContent: 'center',
    // Le lisere blanc detache le rond du contenu qui defile derriere lui.
    borderWidth: 4,
    borderColor: '#fff',
    shadowColor: '#6c5ce7',
    shadowOpacity: 0.4,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  racine: {
    flex: 1,
    // Fond blanc force : l'app ne suit PAS le mode sombre du systeme (sinon les
    // ecrans sans fond explicite -- Rapport, Parametre... -- devenaient noirs et
    // le texte illisible sur les appareils en dark mode).
    backgroundColor: '#fff',
  },
  zoneContenu: {
    flex: 1,
  },
  // Aplat blanc sur la zone de la barre d'etat (voir Racine).
  bandeStatut: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: '#fff',
  },
  centre: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loginFond: {
    flex: 1,
    // Meme bleu que le haut du degrade : le temps que le SVG se dessine, on
    // ne voit pas un fond clair clignoter.
    backgroundColor: '#0d2a6b',
    overflow: 'hidden',
  },
  loginContenu: {
    flex: 1,
    alignItems: 'center',
    paddingTop: 150,
    paddingHorizontal: 30,
  },
  loginAvatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    // Blanc, pas rouge : cet avatar ne s'affiche que tant qu'aucun logo n'a
    // ete televerse, et une couleur de plus chargerait l'ecran pour rien.
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 44,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  loginLogoCercle: {
    width: 124,
    height: 124,
    borderRadius: 62,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    // Pas d'overflow: 'hidden'. Combine a borderRadius, Android decoupe
    // l'enfant par un trace arrondi -- et sur Android 7 (le Sunmi V2s du
    // client) l'image n'etait alors plus dessinee du tout : un disque blanc
    // vide, sans la moindre erreur. L'accueil, qui pose son Image sans
    // emballage, l'a toujours affichee ; cet ecran, jamais.
    //
    // Le decoupage ne servait a rien : l'image fait 96 px au centre d'un
    // disque de 124, elle ne touche jamais le bord arrondi.
    marginBottom: 40,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    // Pas d'elevation ici. Combinee a overflow: 'hidden', Android dessine
    // l'ombre d'apres le rectangle de la vue et non d'apres le cercle : il
    // apparaissait un carre plus clair derriere le disque, visible sur le
    // terminal du client. L'ombre iOS ci-dessus suffit.
  },
  loginLogo: {
    // Plus petit que le disque : un logo large doit respirer a l'interieur
    // plutot que toucher le bord arrondi.
    width: 96,
    height: 96,
  },
  loginChamp: {
    width: '100%',
    height: 52,
    borderRadius: 14,
    // Champs presque opaques : sur un fond sombre, un champ translucide rend
    // le texte saisi illisible en plein soleil, et un vendeur tape son mot de
    // passe dehors.
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.75)',
    paddingHorizontal: 18,
    justifyContent: 'center',
    marginBottom: 16,
  },
  loginChampMotDePasse: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  loginInput: {
    fontSize: 15,
    color: '#123a5a',
    paddingVertical: 0,
  },
  loginBouton: {
    width: '100%',
    height: 54,
    borderRadius: 28,
    // L'or du ruban du logo. Sur le bleu profond, il ressort plus que le
    // rouge, qui sert deja aux vagues du bas.
    backgroundColor: '#f5b301',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 5,
  },
  loginBoutonTexte: {
    // Bleu du logo sur l'or du bouton : du blanc sur ce jaune serait illisible.
    color: '#0d2a6b',
    fontWeight: '700',
    fontSize: 16,
  },
});
