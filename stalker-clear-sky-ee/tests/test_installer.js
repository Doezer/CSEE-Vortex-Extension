// Run with: node tests/test_installer.js
const assert = require('assert')
const Module = require('module')
const path = require('path')
const fs = require('fs')
const os = require('os')

const load = Module._load
Module._load = (name, ...rest) => name === 'vortex-api' ? { fs: {}, util: {} } : load(name, ...rest)

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'csee-'))
function write (rel, text) {
  const file = path.join(tmp, rel)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, text)
}

let test, install
const extension = require('..')
extension.default({
  api: { getState: () => ({ settings: { gameMode: { discovered: { stalkerclearskyenhancededition: { path: path.join(tmp, 'game') } } } } }) },
  once () {},
  registerGame () {},
  registerInstaller (id, priority, t, i) { test = t; install = i }
})

const p = s => s.split('/').join(path.sep)
const ID = 'stalkerclearskyenhancededition'

async function check (files, expected) {
  const { supported } = await test(files.map(p), ID)
  assert.strictEqual(supported, expected !== null, files.join())
  if (!supported) return
  const { instructions } = await install(files.map(p), path.join(tmp, 'archive'))
  assert.deepStrictEqual(instructions.map(i => i.destination), expected.map(p), files.join())
}

async function run () {
  // wrapper folder is stripped, extensionless files are kept
  await check(['Mod/', 'Mod/fsgame_cs.ltx', 'Mod/gamedata/', 'Mod/gamedata/configs/a.ltx', 'Mod/gamedata/LICENSE'],
    ['fsgame_cs.ltx', 'gamedata/configs/a.ltx', 'gamedata/LICENSE'])
  await check(['README.md', 'gamedata/scripts/a.script'], ['README.md', 'gamedata/scripts/a.script'])
  await check(['Mod/configs/a.ltx'], ['gamedata/configs/a.ltx'])
  await check(['bin/dxgi.dll'], ['bin/dxgi.dll'])
  // unknown layout, variants and FOMOD go to Vortex's own installers
  await check(['readme.txt'], null)
  await check(['A/gamedata/a.ltx', 'B/gamedata/a.ltx'], null)
  await check(['fomod/ModuleConfig.xml', 'gamedata/a.ltx'], null)
  // packed archives
  await check(['Mod/a.db0'], ['patches/a.db0'])
  await check(['Mod/patches/a.xdb', 'Mod/readme.txt'], ['patches/a.xdb'])
  await check(['resources/a.db'], ['resources/a.db'])
  await check(['Thumbs.db'], null)

  // fsgame_cs.ltx is skipped only when it matches the game's apart from whitespace
  write('game/fsgame_cs.ltx', 'a = true|\t  true\r\n')
  write('archive/fsgame_cs.ltx', 'a = true|true\n')
  await check(['fsgame_cs.ltx', 'gamedata/a.ltx'], ['gamedata/a.ltx'])
  write('archive/fsgame_cs.ltx', 'a = false|true\n')
  await check(['fsgame_cs.ltx', 'gamedata/a.ltx'], ['fsgame_cs.ltx', 'gamedata/a.ltx'])
  // the backup Vortex keeps is the original, not the deployed copy
  write('game/fsgame_cs.ltx.vortex_backup', 'a = true|true')
  await check(['fsgame_cs.ltx', 'gamedata/a.ltx'], ['fsgame_cs.ltx', 'gamedata/a.ltx'])

  // only files that really differ are reported
  write('one/gamedata/system.ltx', 'x = 1')
  write('two/gamedata/System.ltx', 'x = 2')
  write('one/gamedata/same.script', 'a = 1')
  write('two/gamedata/same.script', 'a=1')
  assert.deepStrictEqual(
    await extension.findClashes([{ name: 'one', dir: path.join(tmp, 'one') }, { name: 'two', dir: path.join(tmp, 'two') }]),
    [{ file: p('gamedata/system.ltx'), mods: ['one', 'two'] }])
  fs.rmSync(tmp, { recursive: true })
  console.log('ok')
}

run().catch(err => { console.error(err); process.exit(1) })
