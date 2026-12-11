// Extension Vortex pour S.T.A.L.K.E.R Clear Sky Enhanced Edition
const path = require('path')
const { fs, log, util } = require('vortex-api')
const winapi = require('winapi-bindings')

const GAME_ID = 'stalkerclearskyenhancededition'
const STEAMAPP_ID = '2427420'
const GOGAPP_ID = '1458732286'
const supportedExtensions = ['zip', '7z']
const GAME_PATH = ''
const MOD_FILE_EXT = ''


function notifyConflicts(context, conflicts, onContinue, onCancel) {
  context.api.sendNotification({
    id: 'stalker-mod-conflicts',
    type: 'warning',
    title: 'Conflit(s) de fichiers mod détecté(s)',
    message: `Les fichiers suivants existent déjà et seront écrasés : ${conflicts.join(', ')}`,
    actions: [
      {
        title: 'Continuer',
        action: onContinue
      },
      {
        title: 'Annuler',
        action: onCancel
      }
    ]
  });
}

function installContentgpt (files, context) {
  // Recherche du dossier gamedata dans l'archive
  const gamedataIdx = files.findIndex(file => {
    const parts = file.split(path.sep)
    return parts.includes('gamedata')
  })
  log(info, `Index du dossier gamedata trouvé : ${gamedataIdx}`)

  let instructions = []

  if (gamedataIdx !== -1) {
    // Trouve le chemin complet du dossier gamedata
    const gamedataFullPath = files[gamedataIdx]
    // Retrouve l'index de 'gamedata' dans le chemin
    const gamedataIndex = gamedataFullPath.split(path.sep).indexOf('gamedata')
    // Recompose le chemin jusqu'à 'gamedata'
    const gamedataPath = gamedataFullPath.split(path.sep).slice(0, gamedataIndex + 1).join(path.sep)
    // Extraire tout le contenu de gamedata, peu importe sa profondeur
    instructions = files.filter(file => file.startsWith(gamedataPath + path.sep) && !file.endsWith(path.sep)).map(file => {
      // Chemin relatif à gamedata
      const relPath = file.split(path.sep).slice(gamedataIndex + 1).join(path.sep)
      return {
        type: 'copy',
        source: file,
        destination: relPath
      }
    })
    // Ajouter les fichiers .ltx à la même profondeur que gamedata
    const ltxFiles = files.filter(file => {
      return file.endsWith('.ltx') &&
        !file.endsWith(path.sep) &&
        file.startsWith(gamedataPath + path.sep) === false &&
        file.split(path.sep).length === gamedataPath.split(path.sep).length + 1
    })
    ltxFiles.forEach(file => {
      log.info(`[STALKER] Extraction LTX: source='${file}' destination='${path.basename(file)}'`)
    })
    instructions = instructions.concat(ltxFiles.map(file => {
      return {
        type: 'copy',
        source: file,
        destination: path.basename(file)
      }
    }))
    // Ajouter les autres fichiers à côté de gamedata (ex: readme.txt)
    const gamedataParentDepth = gamedataPath.split(path.sep).length - 1;
    const extraFiles = files.filter(file => {
      return !file.endsWith(path.sep) &&
        !file.startsWith(gamedataPath + path.sep) &&
        !file.endsWith('.ltx') &&
        file.split(path.sep).length === gamedataParentDepth + 2;
    });
    extraFiles.forEach(file => {
      log.info(`[STALKER] Extraction extra: source='${file}' destination='${path.basename(file)}'`)
    });
    instructions = instructions.concat(extraFiles.map(file => {
      return {
        type: 'copy',
        source: file,
        destination: path.basename(file)
      }
    }));
  } else {
    // Si pas de dossier gamedata, tout extraire dans gamedata, sauf les .ltx à la racine
    instructions = files.filter(file => !file.endsWith(path.sep) && !file.endsWith('.ltx')).map(file => {
      return {
        type: 'copy',
        source: file,
        destination: path.join('gamedata', path.basename(file))
      }
    })
    // Les .ltx à la racine vont à la racine du jeu
    const ltxFiles = files.filter(file => file.endsWith('.ltx') && !file.endsWith(path.sep))
    instructions = instructions.concat(ltxFiles.map(file => {
      return {
        type: 'copy',
        source: file,
        destination: path.basename(file)
      }
    }))
  }

  // Gestion des conflits : détecte les fichiers qui seraient écrasés
  const destFiles = instructions.map(i => i.destination.toLowerCase())
  const conflicts = [...new Set(destFiles.filter((item, idx) => destFiles.indexOf(item) !== idx))]
  if (conflicts.length > 0 && context && context.api && context.api.sendNotification) {
    return new Promise((resolve, reject) => {
      notifyConflicts(
        context,
        conflicts,
        () => resolve({ instructions }),
        () => reject(new Error('Installation annulée par l’utilisateur'))
      )
    })
  }

  return Promise.resolve({ instructions })
}


// Fonction principale de l'extension
// Cette fonction est appelée par Vortex pour initialiser l'extension
function main (context) {
  // Enregistre l'extension avec Vortex
  context.registerGame({
    id: GAME_ID,
    name: 'S.T.A.L.K.E.R Clear Sky Enhanced Edition',
    mergeMods: true,
    queryPath: findGame,
    supportedTools: [],
    queryModPath: () => path.join(GAME_PATH),
    logo: 'gameart.jpg',
    executable: () => 'xrEngine.exe',
    requiredFiles: ['fsgame_cs.ltx'],
    setup: prepareForModding,
    environment: {
      SteamAPPId: STEAMAPP_ID
    },
    details: {
      steamAppId: STEAMAPP_ID,
      gogAppId: GOGAPP_ID
    }
  })
  // Ajoutez ici d'autres initialisations si nécessaire

  context.registerInstaller(
    'stalker-clear-sky-ee-mod',
    25,
    testSupportedContent,
    installContent
    // (files) => installContent(files, context)
  )
  return true
}

function prepareForModding(discovery) {
  return fs.ensureDirWritableAsync(path.join(discovery.path, GAME_PATH),
    () => Promise.resolve());
}

module.exports = {
    default: main,
  }

function findGame() {
  try {
    const instPath = winapi.RegGetValue(
      'HKEY_LOCAL_MACHINE',
      'SOFTWARE\\WOW6432Node\\GOG.com\\Games\\' + GOGAPP_ID,
      'PATH');
    if (!instPath) {
      throw new Error('empty registry key');
    }
    return Promise.resolve(instPath.value);
  } catch (err) {
    return util.GameStoreHelper.findByAppId([STEAMAPP_ID, GOGAPP_ID])
      .then(game => game.gamePath);
  }
}


function testSupportedContent(files, gameId) {
  // Make sure we're able to support this mod.
  let supported = (gameId === GAME_ID) &&
    (files.find(file => path.extname(file).toLowerCase() === MOD_FILE_EXT) !== undefined);

  // Test for a mod installer.
  if (supported && files.find(file =>
      (path.basename(file).toLowerCase() === 'moduleconfig.xml')
      && (path.basename(path.dirname(file)).toLowerCase() === 'fomod'))) {
    supported = false;
  }

  return Promise.resolve({
    supported,
    requiredFiles: [],
  });
}


function installContent(files) {
  // Files is expected to always be positioned in the mods directory we're going to disregard anything placed outside the root.
  const modFile = files.find(file => path.extname(file).toLowerCase() === MOD_FILE_EXT);
  const idx = modFile.indexOf(path.basename(modFile));
  const rootPath = path.dirname(modFile);
  
  // Remove directories and anything that isn't in the rootPath.
  const filtered = files.filter(file => 
    ((file.indexOf(rootPath) !== -1) 
    && (!file.endsWith(path.sep))));

  const instructions = filtered.map(file => {
    return {
      type: 'copy',
      source: file,
      destination: path.join(file.substr(idx)),
    };
  });

  return Promise.resolve({ instructions });
}