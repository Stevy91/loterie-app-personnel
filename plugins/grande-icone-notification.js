const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod, AndroidConfig } = require('expo/config-plugins');

/**
 * Remet le logo EN COULEURS dans la notification.
 *
 * LE PROBLEME
 *
 * Android affiche deux icones dans une notification, et les traite tres
 * differemment :
 *
 *   - la PETITE (small icon), celle de la barre d'etat : Android n'en garde
 *     que la forme et la repeint en blanc. Un logo en couleurs pleines y
 *     devient un bloc uni -- c'est le carre gris qu'affichait le terminal de
 *     point de vente. Elle doit donc etre une silhouette, et expo-notifications
 *     sait deja la poser (option « icon » du plugin officiel).
 *
 *   - la GRANDE (large icon), le rond a gauche du texte : celle-la garde ses
 *     couleurs. C'est elle qui montrait le logo SHS sur le telephone.
 *
 * Le plugin officiel d'expo-notifications ne pose que la petite. La grande se
 * declare par une autre meta-data du manifeste, que le module Android lit
 * bien (voir ExpoNotificationBuilder.largeIcon) mais que rien n'ecrit.
 *
 * CE QUE FAIT CE PLUGIN
 *
 * Il copie l'icone de l'application dans les ressources Android et declare la
 * meta-data qui va avec. Resultat : le logo en couleurs revient dans la
 * notification, et la silhouette blanche ne sert plus que de petit badge.
 *
 * Pour changer l'image, il suffit de changer le chemin ci-dessous dans
 * app.json : rien d'autre a toucher.
 */

const CLE_META = 'expo.modules.notifications.large_notification_icon';
const NOM_RESSOURCE = 'ic_notification_large';

/** Copie l'image dans res/drawable-xxxhdpi, sous un nom valable pour Android. */
function copierDansLesRessources(config, cheminRelatif) {
  return withDangerousMod(config, [
    'android',
    async (config) => {
      const source = path.resolve(config.modRequest.projectRoot, cheminRelatif);

      if (!fs.existsSync(source)) {
        throw new Error(
          `grande-icone-notification : image introuvable -> ${source}. `
            + 'Corrige le chemin dans app.json.'
        );
      }

      // xxxhdpi : Android ne redimensionnera pas vers le haut, donc pas de
      // flou sur les ecrans denses. Les densites plus basses retombent
      // automatiquement sur celle-ci.
      const dossier = path.join(
        config.modRequest.platformProjectRoot,
        'app/src/main/res/drawable-xxxhdpi'
      );
      fs.mkdirSync(dossier, { recursive: true });
      fs.copyFileSync(source, path.join(dossier, `${NOM_RESSOURCE}.png`));

      return config;
    },
  ]);
}

/** Declare la meta-data que le module Android va lire. */
function declarerDansLeManifeste(config) {
  return withAndroidManifest(config, (config) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(config.modResults);

    AndroidConfig.Manifest.addMetaDataItemToMainApplication(
      application,
      CLE_META,
      `@drawable/${NOM_RESSOURCE}`,
      // « resource » et non « value » : on pointe une image, pas une chaine.
      // Avec « value », Android lirait un entier et n'afficherait rien.
      'resource'
    );

    return config;
  });
}

module.exports = function grandeIconeNotification(config, options = {}) {
  const chemin = options.icon ?? './assets/icone-app.png';

  return declarerDansLeManifeste(copierDansLesRessources(config, chemin));
};
