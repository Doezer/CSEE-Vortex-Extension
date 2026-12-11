// Run with: node test.js
const assert = require('assert')
const Module = require('module')
const path = require('path')

const load = Module._load
Module._load = (name, ...rest) => name === 'vortex-api' ? { fs: {}, util: {} } : load(name, ...rest)

let test, install
require('./stalker-clear-sky-ee').default({
  registerGame () {},
  registerInstaller (id, priority, t, i) { test = t; install = i }
})

const p = s => s.split('/').join(path.sep)
const ID = 'stalkerclearskyenhancededition'

async function check (files, expected) {
  const { supported } = await test(files.map(p), ID)
  assert.strictEqual(supported, expected !== null, files.join())
  if (!supported) return
  const { instructions } = await install(files.map(p))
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
  console.log('ok')
}

run().catch(err => { console.error(err); process.exit(1) })
