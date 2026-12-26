/**
 * Kreyol ayisyen. La cle est la phrase FRANCAISE telle qu'elle est ecrite
 * dans l'ecran : voir i18n.ts.
 *
 * Une phrase absente d'ici reste en francais a l'ecran. On peut donc traduire
 * par morceaux, et completer ce fichier sans toucher au reste du code.
 *
 * Les valeurs qui changent sont des parametres nommes (:nb, :montant...) :
 * l'ordre des mots n'est pas le meme d'une langue a l'autre, donc on traduit
 * la phrase entiere, jamais des morceaux colles bout a bout.
 *
 * Les accents du kreyol sont conserves : ils sont affiches a l'ecran, et pour
 * le papier thermique Bluetooth ils passent par SANS_ACCENT (voir
 * pilotes/escpos.ts) ; les imprimantes integrees (Sunmi, SENRAISE, iPos)
 * rendent l'Unicode elles-memes.
 */
export const KREYOL: Record<string, string> = {
  // --- Barre du bas et navigation ---------------------------------------
  Fiche: 'Fich',
  Rapport: 'Rapò',
  Scanner: 'Eskane',
  Parametre: 'Reglaj',

  // --- Accueil et menus --------------------------------------------------
  'Bonjour': 'Bonjou',
  'Total fiches': 'Total fich',
  "Aujourd'hui": 'Jodi a',
  // « Solde » est traduit plus bas, avec les libelles du compte.
  'Clients gagnants': 'Kliyan ki genyen',
  'Deja payes': 'Deja peye',
  'Pas encore payes': 'Poko peye',
  // « Fiches » est traduit plus bas, avec les libelles de la liste.
  'Fiches\nSupprimees': 'Fich\nEfase',
  'Fiches\nGagnantes': 'Fich\nKi Genyen',
  'Creer Fiche': 'Kreye Fich',
  'Liste Fiches': 'Lis Fich',
  'Liste Fiches\nSupprimees': 'Lis Fich\nEfase',
  'Liste Fiches\nGagnantes': 'Lis Fich\nKi Genyen',
  'Liste Fiches Supprimees': 'Lis Fich Efase',
  'Liste Fiches Gagnantes': 'Lis Fich ki Genyen',
  'Compte $': 'Kont $',
  'Tirage Disponible': 'Tiraj ki disponib',
  'Tirage disponible': 'Tiraj ki disponib',
  'Numero Gagnant': 'Nimewo ki genyen',
  'Ma commission': 'Komisyon mwen',
  Imprimante: 'Enprimant',
  Langue: 'Lang',

  // --- Connexion ---------------------------------------------------------
  "Nom d'utilisateur": 'Non itilizatè',
  'Mot de passe': 'Modpas',
  'Se connecter': 'Konekte',
  'Champs manquants': 'Gen bwat ki vid',
  "Entre ton nom d'utilisateur et ton mot de passe.":
    'Antre non itilizatè w ak modpas ou.',
  'Connexion impossible': 'Koneksyon an pa mache',
  'Verifie ta connexion internet et tes identifiants, puis reessaie.':
    'Verifye entènèt ou ak idantifyan w, epi eseye ankò.',
  "Nom d'utilisateur ou mot de passe incorrect. Verifie tes identifiants et reessaie.":
    'Non itilizatè oswa modpas la pa bon. Verifye idantifyan w epi eseye ankò.',
  'Session terminee': 'Sesyon an fini',
  'Ce compte a ete suspendu ou ta session a expire. Reconnecte-toi. Si le probleme persiste, contacte ton administrateur.':
    'Kont sa a sispann oswa sesyon w fini. Konekte ankò. Si pwoblèm nan kontinye, pale ak administratè w.',

  // --- Reseau ------------------------------------------------------------
  'Pas de connexion internet': 'Pa gen entènèt',
  'Impossible de contacter le serveur. Verifie ta connexion et reessaie dans un instant.':
    'Nou pa ka jwenn sèvè a. Verifye koneksyon w epi eseye ankò nan yon ti moman.',
  'La connexion prend trop de temps. Verifie ta connexion et reessaie.':
    'Koneksyon an pran twòp tan. Verifye koneksyon w epi eseye ankò.',
  'La connexion est trop lente. Rapproche-toi du reseau ou reessaie dans un instant.':
    'Koneksyon an twò lan. Pwoche bò rezo a oswa eseye ankò nan yon ti moman.',
  'Pas de connexion. Verifie que ton WiFi ou tes donnees mobiles (4G) sont actifs, puis reessaie.':
    'Pa gen koneksyon. Verifye si WiFi w oswa done mobil (4G) ou aktive, epi eseye ankò.',

  // --- Ecran de vente ----------------------------------------------------
  Boule: 'Boul',
  'Boule 1': 'Boul 1',
  'Boule 2': 'Boul 2',
  Mise: 'Miz',
  'Mise:': 'Miz:',
  Montant: 'Montan',
  Entrer: 'Antre',
  Valider: 'Valide',
  Annuler: 'Anile',
  Confirmer: 'Konfime',
  Enregistrer: 'Anrejistre',
  'Chargement...': 'Y ap chaje...',
  'Total:': 'Total:',
  'Grand Total:': 'Gran Total:',
  'Solde:': 'Balans:',
  'Option :n': 'Opsyon :n',
  '(option :n)': '(opsyon :n)',
  'Selectionne au moins une loterie.': 'Chwazi omwen yon lotri.',
  'Selectionne au moins une loterie avant de jouer.':
    'Chwazi omwen yon lotri anvan ou jwe.',
  'Aucun numero saisi pour cette zone.': 'Pa gen nimewo pou zòn sa a.',
  'Modifier la ligne': 'Chanje liy nan',
  'Nouveau montant pour toute la zone': 'Nouvo montan pou tout zòn nan',
  'Nouveau montant pour les lignes :label': 'Nouvo montan pou liy :label yo',

  // --- Saisie : ce qui ne passe pas --------------------------------------
  'Montant invalide': 'Montan an pa bon',
  'Entre un montant superieur a 0.': 'Antre yon montan ki pi gwo pase 0.',
  'Numero invalide': 'Nimewo a pa bon',
  '2e numero invalide': '2yèm nimewo a pa bon',
  'Ce jeu demande :nb chiffres.': 'Jwèt sa a mande :nb chif.',
  'Ce jeu demande un 2e numero a :nb chiffres.':
    'Jwèt sa a mande yon 2yèm nimewo ak :nb chif.',
  'Aucun jeu ne correspond a :nb chiffres. Jeux disponibles : :tailles chiffres.':
    'Pa gen jwèt ki mache ak :nb chif. Jwèt ki disponib : :tailles chif.',
  'Aucun type de jeu': 'Pa gen tip jwèt',
  "Aucun type de jeu n'est configure dans le systeme.":
    'Pa gen okenn tip jwèt ki regle nan sistèm nan.',
  'Lotto 4 indisponible': 'Lotto 4 pa disponib',
  "Aucun jeu a 4 chiffres n'est configure dans le systeme.":
    'Pa gen jwèt 4 chif ki regle nan sistèm nan.',
  'Avec la case Boule cochee, entre 2 chiffres (reverse) ou 4 chiffres (Lotto 4 + inverse).':
    'Lè bwat Boul la make, antre 2 chif (revès) oswa 4 chif (Lotto 4 + envès).',
  'Boule existe deja!': 'Boul la deja egziste!',
  'La boule :label :numero existe deja. Ajouter :montant au montant existant?':
    'Boul :label :numero deja egziste. Ajoute :montant sou montan ki la a?',

  // --- Zones -------------------------------------------------------------
  'Aucune zone': 'Pa gen zòn',
  'Aucune zone ouverte': 'Pa gen zòn ki ouvè',
  "Aucun tirage n'est ouvert aujourd'hui.": 'Pa gen tiraj ki ouvè jodi a.',
  'Zone fermee': 'Zòn nan fèmen',
  "Une zone de la fiche d'origine n'est plus ouverte : elle a ete retiree. Verifie la fiche avant de valider.":
    'Yon zòn nan fich orijinal la pa ouvè ankò : nou retire l. Verifye fich la anvan ou valide.',
  'Retirer tirage': 'Retire tiraj la',
  'Es-tu sur ? retirer ce tirage ?': 'Ou sèten ? retire tiraj sa a ?',
  'Supprimer la zone': 'Efase zòn nan',
  'Supprimer :zone et ses :nb ligne(s) deja saisie(s) ?':
    'Efase :zone ak :nb liy ou te deja antre ladan l ?',
  'Zone vide': 'Zòn nan vid',
  'Aucune ligne a modifier pour cette zone.':
    'Pa gen liy pou chanje nan zòn sa a.',
  'Supprimer le groupe': 'Efase gwoup la',
  'Supprimer toutes les lignes :label de cette zone ?':
    'Efase tout liy :label nan zòn sa a ?',
  'Vider la fiche': 'Vide fich la',
  'Supprimer toutes les lignes saisies ?': 'Efase tout liy ou te antre yo ?',

  // --- Generation automatique (paires, mariages, reverse) ----------------
  'Montant pour les boules paires': 'Montan pou boul pè yo',
  'Montant pour chaque lotto :chiffres (:nb combinaisons)':
    'Montan pou chak lotto :chiffres (:nb konbinezon)',
  'Montant pour les boules lotto :chiffres auto (:nb lignes)':
    'Montan pou boul lotto :chiffres oto (:nb liy)',
  'Montant pour chaque Marriage (combinaisons automatiques)':
    'Montan pou chak Mariaj (konbinezon otomatik)',
  'Montant pour chaque Reverse (numeros inverses des boules deja jouees)':
    'Montan pou chak Revès (nimewo envès boul ou deja jwe yo)',
  'Montant pour les boules qui terminent par :chiffre':
    'Montan pou boul ki fini ak :chiffre',
  'Montant pour :jeu': 'Montan pou :jeu',
  'Pas assez de numeros': 'Pa gen ase nimewo',
  'Joue au moins 2 boules de :nb chiffres dans une zone avant de generer les Marriage.':
    'Jwe omwen 2 boul :nb chif nan yon zòn anvan ou fè Mariaj yo.',
  'Aucun reverse possible': 'Pa gen revès ki posib',
  'Joue au moins une boule de :nb chiffres non palindrome dans une zone avant de generer les Reverse.':
    'Jwe omwen yon boul :nb chif ki pa li menm jan nan de sans nan yon zòn anvan ou fè Revès yo.',

  // --- Ticket cree -------------------------------------------------------
  Ticket: 'Tikè',
  'Ticket cree': 'Tikè kreye',
  ':nb tickets crees': ':nb tikè kreye',
  'Ticket vide': 'Tikè a vid',
  'Ajoute au moins une ligne avant de valider.':
    'Ajoute omwen yon liy anvan ou valide.',
  "Ajoute au moins une ligne avant d'imprimer.":
    'Ajoute omwen yon liy anvan ou enprime.',
  'Fiche vide': 'Fich la vid',
  "La fiche n'a PAS ete envoyee. Elle est toujours a l'ecran : attends que la connexion revienne et appuie de nouveau sur valider.":
    'Fich la PA pati. Li toujou sou ekran an : tann entènèt la tounen epi peze valide ankò.',
  'La fiche est peut-etre deja enregistree. Va voir dans « Liste Fiches » : si elle y est, ne la refais pas.':
    'Fich la ka deja anrejistre. Al gade nan « Lis Fich » : si li la, pa refè l.',
  // Memes deux avertissements, cote rejeu.
  "Le rejeu n'a PAS ete envoye. Attends que la connexion revienne et appuie de nouveau sur Rejouer.":
    'Rejwe a PA pati. Tann entènèt la tounen epi peze Rejwe ankò.',
  'Le rejeu est peut-etre deja enregistre. Va voir dans « Liste Fiches » : si les fiches y sont, ne les refais pas.':
    'Rejwe a ka deja anrejistre. Al gade nan « Lis Fich » : si fich yo la, pa refè yo.',
  "Impossible de charger les zones. Rien n'a ete envoye : reessaie quand la connexion revient.":
    'Nou pa ka chaje zòn yo. Anyen pa pati : eseye ankò lè entènèt la tounen.',
  // « gratis » s'ecrit pareil dans les deux langues : pas de ligne pour lui.
  'Mariage Gratuit': 'Mariaj Gratis',
  Partager: 'Pataje',
  'Nouveau ticket': 'Nouvo tikè',
  "Retour a l'accueil": 'Retounen nan akèy',
  'Plusieurs fiches': 'Plizyè fich',
  'Le partage ne fonctionne que pour une fiche a la fois : partage de la premiere.':
    'Pataj la mache pou yon sèl fich alafwa : n ap pataje premye a.',

  // --- Suppression / annulation d'une fiche ------------------------------
  Supprimer: 'Efase',
  'Supprimer la fiche': 'Efase fich la',
  'Supprimer la fiche :numero ?': 'Efase fich :numero ?',
  'Supprimer les :nb fiches (:numeros) ?': 'Efase :nb fich yo (:numeros) ?',
  'Impossible de supprimer cette fiche.': 'Nou pa ka efase fich sa a.',
  'Annuler la fiche': 'Anile fich la',
  "Impossible d'annuler cette fiche.": 'Nou pa ka anile fich sa a.',

  // --- Detail d'une fiche ------------------------------------------------
  'Ref Code': 'Kòd Ref',
  'Ref code:': 'Kòd ref:',
  Tirage: 'Tiraj',
  'Tirage:': 'Tiraj:',
  'Tirage :': 'Tiraj :',
  Lotto: 'Lotto',
  Gagne: 'Genyen',
  'Gagne:': 'Genyen:',
  Gain: 'Gany',
  'Gain:': 'Gany:',
  Paye: 'Peye',
  'Paye:': 'Peye:',
  'Date et heure:': 'Dat ak lè:',
  'Impossible de charger la fiche.': 'Nou pa ka chaje fich la.',
  Payer: 'Peye',
  'Payer le gain': 'Peye gany la',
  'Confirmer le paiement de :montant HTG au client ?':
    'Konfime pèman :montant HTG pou kliyan an ?',
  'Impossible de payer cette fiche.': 'Nou pa ka peye fich sa a.',

  // --- Rejeu -------------------------------------------------------------
  Rejouer: 'Rejwe',
  'Rejouer cette fiche': 'Rejwe fich sa a',
  'Selectionne une ou plusieurs zones ou rejouer les memes boules.':
    'Chwazi youn oswa plizyè zòn pou rejwe menm boul yo.',
  ':boules boule(s) × :zones zone(s) =': ':boules boul × :zones zòn =',
  'Modifier avant de rejouer': 'Chanje anvan ou rejwe',
  'Fiche rejouee': 'Fich rejwe',
  ':nb fiches rejouees': ':nb fich rejwe',
  'Nouvelle(s) fiche(s) : :numeros\n\nImprimer maintenant ?':
    'Nouvo fich : :numeros\n\nEnprime kounye a ?',
  'Imprimer les fiches': 'Enprime fich yo',
  Imprimer: 'Enprime',
  'Plus tard': 'Pita',
  'Print fiche': 'Enprime fich',

  // --- Liste des fiches --------------------------------------------------
  Fiches: 'Fich',
  'Fiches Gagnants': 'Fich ki genyen',
  'Fiches Supprimees': 'Fich efase',
  Tout: 'Tout',
  'Choisir un tirage': 'Chwazi yon tiraj',
  Gagnantes: 'Ki genyen',
  Annulees: 'Anile',
  'Rechercher un fiche': 'Chèche yon fich',
  Rechercher: 'Chèche',
  De: 'Depi',
  Ouverture: 'Ouvèti',
  Fermeture: 'Fèmti',
  'Impossible de charger les fiches.': 'Nou pa ka chaje fich yo.',

  // --- Rapports ----------------------------------------------------------
  PARTIEL: 'PASYÈL',
  'FIN TIRAGE': 'FEN TIRAJ',
  'F.GAGNANT': 'F.GENYEN',
  BALANCE: 'BALANS',
  'Rapport Partiel': 'Rapò Pasyèl',
  'Rapport Fin Tirage': 'Rapò Fen Tiraj',
  'Rapport Fiche Gagnant': 'Rapò Fich ki Genyen',
  'Rapport Transaction': 'Rapò Tranzaksyon',
  'Date :': 'Dat :',
  "Date D'impression :": 'Dat enpresyon :',
  'Fiche Vendu :': 'Fich Vann :',
  'Fiche Gagnant :': 'Fich ki Genyen :',
  'Vente :': 'Vant :',
  'Commission :': 'Komisyon :',
  'Gains dus :': 'Gany pou peye :',
  'Deja paye :': 'Deja peye :',
  'Pas encore paye :': 'Poko peye :',
  'Balance :': 'Balans :',
  'Balance (comm.) :': 'Balans (kom.) :',
  'Solde du compte :': 'Balans kont la :',
  'Total Mise :': 'Total Miz :',
  'Total Gain :': 'Total Gany :',
  'Aucun rapport': 'Pa gen rapò',
  "Choisis d'abord un type de rapport (Partiel, Fin Tirage, F.Gagnant).":
    'Chwazi yon tip rapò anvan (Pasyèl, Fen Tiraj, F.Genyen).',
  'Aucun resultat': 'Pa gen rezilta',
  'aucun resultat..!': 'pa gen rezilta..!',
  'Fin de la liste': 'Fen lis la',
  'Voir les :n suivantes': 'Wè :n ki vin apre yo',
  'Aucun resultat pour cette date.': 'Pa gen rezilta pou dat sa a.',
  'Aucun tirage trouve.': 'Nou pa jwenn tiraj.',
  Reessayer: 'Eseye ankò',
  "Lance d'abord une recherche avant d'imprimer.":
    'Fè yon rechèch anvan ou enprime.',
  'Impossible de charger le rapport.': 'Nou pa ka chaje rapò a.',

  // --- Compte et transactions --------------------------------------------
  Transactions: 'Tranzaksyon',
  'Votre solde': 'Balans ou',
  Solde: 'Balans',
  'Sur la periode choisie :': 'Pou peryòd ou chwazi a :',
  'Total Recharge : :montant HTG': 'Total Rechaj : :montant HTG',
  'Total Retrait : :montant HTG': 'Total Retrè : :montant HTG',
  'Total Recharge': 'Total Rechaj',
  'Total Retrait': 'Total Retrè',
  Recharge: 'Rechaj',
  Retrait: 'Retrè',
  Type: 'Tip',
  Date: 'Dat',
  'Aucune transaction.': 'Pa gen tranzaksyon.',
  'Impossible de charger les transactions.': 'Nou pa ka chaje tranzaksyon yo.',

  // --- Commission --------------------------------------------------------
  'Commission gagnee': 'Komisyon ou genyen',
  'Taux : :taux %': 'To : :taux %',
  'Ventes : :montant HTG': 'Vant : :montant HTG',
  'Ta commission = ton taux (:taux %) applique a tes ventes de la periode choisie.':
    'Komisyon w = to w (:taux %) sou vant ou nan peryòd ou chwazi a.',
  'Impossible de charger la commission.': 'Nou pa ka chaje komisyon an.',

  // --- Scanner -----------------------------------------------------------
  'Scanner une fiche': 'Eskane yon fich',
  'Vise le QR code au bas de la fiche': 'Vize kòd QR ki anba fich la',
  'Saisir le numero': 'Antre nimewo a',
  'Numero de la fiche': 'Nimewo fich la',
  'Ex: TCK-0586': 'Egz: TCK-0586',
  'Date imprimee sur la fiche': 'Dat ki enprime sou fich la',
  Ouvrir: 'Louvri',
  'Aucune fiche ne correspond a ce numero.':
    'Pa gen fich ki mache ak nimewo sa a.',
  'Impossible de rechercher la fiche. Verifie ta connexion.':
    'Nou pa ka chèche fich la. Verifye koneksyon w.',
  "Ce QR code n'est pas une fiche valide.": 'Kòd QR sa a pa yon fich valab.',
  'Chargement de la camera...': 'Y ap chaje kamera a...',
  "Autorise l'acces a la camera pour scanner les fiches.":
    'Bay aksè a kamera a pou eskane fich yo.',
  'Autoriser la camera': 'Otorize kamera a',

  // --- Numeros gagnants et tirages ---------------------------------------
  Matin: 'Maten',
  Midi: 'Midi',
  Soir: 'Aswè',
  Nuit: 'Lannwit',
  'Impossible de charger les numeros gagnants.':
    'Nou pa ka chaje nimewo ki genyen yo.',
  'Impossible de charger les tirages disponibles.':
    'Nou pa ka chaje tiraj ki disponib yo.',

  // --- Reglaj ------------------------------------------------------------
  'Nom compagnie:': 'Non konpayi:',
  'Mariage gratuit:': 'Mariaj gratis:',
  'Duree de suppression fiche: :duree minutes':
    'Tan pou efase yon fich: :duree minit',
  'Text fiche:': 'Tèks fich:',
  'Ton logo actuel :': 'Logo w kounye a :',
  'Permission requise': 'Pèmisyon nesesè',
  "Autorise l'acces aux photos pour choisir un logo.":
    'Bay aksè a foto yo pou chwazi yon logo.',
  'Impossible de televerser le logo.': 'Nou pa ka voye logo a.',
  'Bientot disponible': 'L ap vini talè',
  ':fonctionnalite arrive bientot.': ':fonctionnalite ap vini talè.',

  // --- Choix de l'imprimante ---------------------------------------------
  Automatique: 'Otomatik',
  Actualiser: 'Aktyalize',
  'Page de test': 'Paj tès',
  "Choisis l'imprimante qui doit sortir les fiches. Laisse sur Automatique si le terminal a sa propre imprimante.":
    'Chwazi enprimant ki dwe soti fich yo. Kite sou Otomatik si terminal la gen enprimant pa l.',
  "L'imprimante du terminal, si elle existe.":
    'Enprimant terminal la, si li genyen youn.',
  'Aucun appareil appaire': 'Pa gen aparèy ki konekte',
  'Permission Bluetooth refusee': 'Pèmisyon Bluetooth refize',
  "Autorise le Bluetooth pour l'application dans les reglages Android, puis reviens ici.":
    'Otorize Bluetooth pou aplikasyon an nan reglaj Android, epi retounen isit la.',
  "Allume l'imprimante, appaire-la dans les reglages Bluetooth d'Android (code 0000 ou 1234 le plus souvent), puis actualise.":
    'Limen enprimant la, konekte l nan reglaj Bluetooth Android (kòd 0000 oswa 1234 pifò tan), epi aktyalize.',
  'Imprimante Bluetooth': 'Enprimant Bluetooth',
  "L'application a besoin du Bluetooth pour envoyer les fiches a l'imprimante.":
    'Aplikasyon an bezwen Bluetooth pou voye fich yo nan enprimant la.',
  Autoriser: 'Otorize',

  // --- Impression : ce qui rate ------------------------------------------
  'Impression impossible': 'Enpresyon an pa mache',
  "L'imprimante n'a pas repondu.": 'Enprimant la pa reponn.',
  "L'imprimante du terminal n'est pas disponible.":
    'Enprimant terminal la pa disponib.',
  "L'imprimante du terminal n'a pas repondu : :raison\n\nAucune imprimante systeme n'est disponible non plus. La fiche est bien enregistree : tu peux la reimprimer depuis « Fiches vendues ».":
    'Enprimant terminal la pa reponn : :raison\n\nPa gen lòt enprimant sistèm nonplis. Fich la byen anrejistre : ou ka reenprime l nan « Fiches vendues ».',
  'cause inconnue': 'rezon enkoni',
  'Test envoye': 'Tès la pati',
  "Si rien ne sort, verifie que l'imprimante est allumee et a du papier.":
    'Si anyen pa soti, verifye si enprimant la limen epi li gen papye.',
  'TEST IMPRESSION': 'TÈS ENPRESYON',
  'Pilote : :nom': 'Pilòt : :nom',
  'Date : :date': 'Dat : :date',
  'Si tu lis ceci, l imprimante est prete.': 'Si w li sa a, enprimant la pare.',

  // --- Papier (fiche imprimee) -------------------------------------------
  '***Fiche Original***': '***Fich Orijinal***',
  '#ticket:': '#tikè:',
  'POS:': 'POS:',
  'Vendeur:': 'Vandè:',
  'Addresse :': 'Adrès :',
  'Central:': 'Santral:',
  'Tel:': 'Tel:',
  'Date:': 'Dat:',
  'Impression:': 'Enprime:',
  'Total =>': 'Total =>',
  'Grand Total =>': 'Gran Total =>',

  // --- Reponses courantes ------------------------------------------------
  Attention: 'Atansyon',
  Oui: 'Wi',
  Non: 'Non',
  OK: 'OK',
  'Connecte-toi au WiFi ou active tes donnees mobiles pour continuer a vendre.': 'Konekte w sou WiFi oswa aktive done mobil ou pou w ka kontinye vann.',
};
