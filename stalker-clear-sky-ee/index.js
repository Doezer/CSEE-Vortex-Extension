// Vortex extension for S.T.A.L.K.E.R. Clear Sky Enhanced Edition
const path = require('path')
const { fs, util } = require('vortex-api')

const GAME_ID = 'stalkerclearskyenhancededition'
const STEAMAPP_ID = '2427420'
const GOGAPP_ID = '1709591792'
// Folders that sit directly in the game directory
const ROOT_DIRS = ['gamedata', 'bin']
// Folders that sit inside gamedata, for archives packed without it
const GAMEDATA_DIRS = ['anims', 'configs', 'meshes', 'scripts', 'shaders', 'sounds', 'spawns', 'textures']

function main (context) {
  context.registerGame({
    id: GAME_ID,
    name: 'S.T.A.L.K.E.R Clear Sky Enhanced Edition',
    mergeMods: true,
    queryPath: findGame,
    supportedTools: [],
    queryModPath: () => '.',
    logo: 'gameart.jpg',
    executable: () => 'xrEngine.exe',
    requiredFiles: ['fsgame_cs.ltx'],
    setup: discovery => fs.ensureDirWritableAsync(discovery.path, () => Promise.resolve()),
    environment: {
      SteamAPPId: STEAMAPP_ID
    },
    details: {
      steamAppId: STEAMAPP_ID,
      gogAppId: GOGAPP_ID
    }
  })
  context.registerInstaller('stalker-clear-sky-ee-mod', 25, testSupportedContent, installContent)
  return true
}

function findGame () {
  return util.GameStoreHelper.findByAppId([STEAMAPP_ID, GOGAPP_ID])
    .then(game => game.gamePath)
}

// Finds the shallowest folder in the archive that maps onto the game directory.
// Returns null when the layout is unknown or ambiguous (several variants).
function findLayout (files) {
  for (const [dirs, target] of [[ROOT_DIRS, ''], [GAMEDATA_DIRS, 'gamedata']]) {
    const found = []
    for (const file of files) {
      const parts = file.split(path.sep)
      // the last part is a file name (or empty for a directory entry), not a folder
      const idx = parts.slice(0, -1).findIndex(part => dirs.includes(part.toLowerCase()))
      if (idx !== -1) {
        found.push({ depth: idx, prefix: parts.slice(0, idx).map(part => part + path.sep).join('') })
      }
    }
    if (found.length > 0) {
      const depth = Math.min(...found.map(f => f.depth))
      const prefixes = new Set(found.filter(f => f.depth === depth).map(f => f.prefix))
      return prefixes.size === 1 ? { prefix: [...prefixes][0], target } : null
    }
  }
  return null
}

// Unsupported archives fall through to Vortex's own installers
function testSupportedContent (files, gameId) {
  const isFomod = files.some(file =>
    path.basename(file).toLowerCase() === 'moduleconfig.xml' &&
    path.basename(path.dirname(file)).toLowerCase() === 'fomod')
  return Promise.resolve({
    supported: gameId === GAME_ID && !isFomod && findLayout(files) !== null,
    requiredFiles: []
  })
}

function installContent (files) {
  const { prefix, target } = findLayout(files)
  const instructions = files
    .filter(file => !file.endsWith(path.sep) && file.startsWith(prefix))
    .map(file => ({
      type: 'copy',
      source: file,
      destination: path.join(target, file.slice(prefix.length))
    }))
  return Promise.resolve({ instructions })
}

module.exports = {
  default: main
}
