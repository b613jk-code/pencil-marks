// The handwritten CommonJS and CSS are the exact files Obsidian loads.
// Keep the release free of transformations, timestamps and development files.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const readJson = path => JSON.parse(readFileSync(path, 'utf8'))
const manifest = readJson('manifest.json')
const pkg = readJson('package.json')
const lock = readJson('package-lock.json')
const versions = readJson('versions.json')
assert.equal(manifest.id, 'pencil-marks')
assert.equal(manifest.isDesktopOnly, false)
assert.match(manifest.version, /^\d+\.\d+\.\d+$/)
assert.equal(pkg.name, manifest.id)
for (const metadata of [pkg, lock, lock.packages['']]) {
  assert.equal(metadata.version, manifest.version, 'Release versions must agree')
}
assert.equal(versions[manifest.version], manifest.minAppVersion, 'Check versions.json')
const assets = ['main.js', 'styles.css', 'manifest.json']
mkdirSync('dist', { recursive: true })
for (const name of assets) {
  const source = readFileSync(name)
  assert.ok(source.length, name + ' is empty')
  const path = 'dist/' + name
  writeFileSync(path, source)
  const output = readFileSync(path)
  assert.deepEqual(output, source)
  console.log(createHash('sha256').update(output).digest('hex'), path)
}
