// Vortex extension for S.T.A.L.K.E.R. Clear Sky Enhanced Edition
const path = require('path')
const { readFile, readdir } = require('fs').promises
const { fs, log, selectors, util } = require('vortex-api')

const GAME_ID = 'stalkerclearskyenhancededition'
const STEAMAPP_ID = '2427420'
const GOGAPP_ID = '1709591792'
// Folders that sit directly in the game directory
const ROOT_DIRS = ['gamedata', 'bin']
// Folders that sit inside gamedata, for archives packed without it
const GAMEDATA_DIRS = ['anims', 'configs', 'meshes', 'scripts', 'shaders', 'sounds', 'spawns', 'textures']
// Packed archives (.db, .db0, .xdb) and the folders fsgame_cs.ltx reads them from
const DB_FILE = /\.x?db[0-9a-z]?$/i
const DB_DIRS = ['patches', 'resources', 'levels', 'localization', 'mp']
const FSGAME = 'fsgame_cs.ltx'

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
  context.registerInstaller('stalker-clear-sky-ee-mod', 25, testSupportedContent,
    (files, destinationPath) => installContent(context.api, files, destinationPath))
  context.once(() => context.api.onAsync('did-deploy', profileId =>
    reportClashes(context.api, profileId)
      .catch(err => log('warn', 'Clear Sky clash check failed', err.message))))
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
  return findDbLayout(files)
}

// Archives holding only packed files; loose ones go to patches
function findDbLayout (files) {
  const entries = []
  for (const file of files) {
    if (!DB_FILE.test(file) || path.basename(file).toLowerCase() === 'thumbs.db') continue
    const parts = file.split(path.sep)
    const idx = parts.slice(0, -1).findIndex(part => DB_DIRS.includes(part.toLowerCase()))
    const depth = idx === -1 ? parts.length - 1 : idx
    entries.push({
      prefix: parts.slice(0, depth).map(part => part + path.sep).join(''),
      target: idx === -1 ? 'patches' : '',
      dbOnly: true
    })
  }
  const unique = new Set(entries.map(e => e.prefix + '|' + e.target))
  return unique.size === 1 ? entries[0] : null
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

// X-Ray text files that differ only in whitespace behave the same
async function readNormalized (file) {
  return (await readFile(file, 'latin1')).replace(/\s+/g, '')
}

// True when the mod's fsgame_cs.ltx changes nothing compared to the game's own
async function isStockFsgame (api, file) {
  try {
    const game = api.getState().settings.gameMode.discovered[GAME_ID].path
    const stock = path.join(game, FSGAME)
    // Vortex keeps the original aside once a mod has replaced it
    const original = await readNormalized(stock + '.vortex_backup').catch(() => readNormalized(stock))
    return original === await readNormalized(file)
  } catch (err) {
    return false
  }
}

async function installContent (api, files, destinationPath) {
  const { prefix, target, dbOnly } = findLayout(files)
  const kept = []
  for (const file of files) {
    if (file.endsWith(path.sep) || !file.startsWith(prefix)) continue
    if (dbOnly && !DB_FILE.test(file)) continue
    if (path.basename(file).toLowerCase() === FSGAME &&
      await isStockFsgame(api, path.join(destinationPath, file))) continue
    kept.push(file)
  }
  const instructions = kept.map(file => ({
      type: 'copy',
      source: file,
      destination: path.join(target, file.slice(prefix.length))
    }))
  return { instructions }
}

async function walk (root, dir = '') {
  const found = []
  for (const entry of await readdir(path.join(root, dir), { withFileTypes: true })) {
    const rel = path.join(dir, entry.name)
    if (entry.isDirectory()) found.push(...await walk(root, rel))
    else found.push(rel)
  }
  return found
}

// mods: [{ name, dir }]. Returns the .ltx and .script files that mods disagree on.
async function findClashes (mods) {
  const byFile = new Map()
  for (const mod of mods) {
    for (const file of await walk(mod.dir)) {
      if (!/\.(ltx|script)$/i.test(file)) continue
      const key = file.toLowerCase()
      if (!byFile.has(key)) byFile.set(key, [])
      byFile.get(key).push({ name: mod.name, full: path.join(mod.dir, file) })
    }
  }
  const clashes = []
  for (const [file, owners] of byFile) {
    if (owners.length < 2) continue
    const contents = new Set(await Promise.all(owners.map(o => readNormalized(o.full))))
    if (contents.size > 1) clashes.push({ file, mods: owners.map(o => o.name) })
  }
  return clashes
}

async function reportClashes (api, profileId) {
  const state = api.getState()
  const profile = state.persistent.profiles[profileId]
  if (!profile || profile.gameId !== GAME_ID) return
  const staging = selectors.installPathForGame(state, GAME_ID)
  const mods = Object.values(state.persistent.mods[GAME_ID] || {})
    .filter(mod => profile.modState?.[mod.id]?.enabled && mod.installationPath)
    .map(mod => ({
      name: mod.attributes?.customFileName || mod.attributes?.name || mod.id,
      dir: path.join(staging, mod.installationPath)
    }))
  const clashes = await findClashes(mods)
  const id = 'stalker-cs-text-clashes'
  if (clashes.length === 0) return api.dismissNotification(id)
  const text = 'Only one version of each file below is used, so the other mods\' changes to it are lost. ' +
    'Compare them in a diff tool such as WinMerge if you need both.\n\n' +
    clashes.map(c => `${c.file}\n    ${c.mods.join(', ')}`).join('\n')
  api.sendNotification({
    id,
    type: 'warning',
    message: `${clashes.length} config or script file(s) edited by several mods`,
    actions: [{
      title: 'Details',
      action: () => api.showDialog('info', 'Mods editing the same files', { text }, [{ label: 'Close' }])
    }]
  })
}

module.exports = {
  default: main,
  findClashes
}
