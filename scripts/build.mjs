// Rebuild without relying on any pre-existing main.js, styles.css or dist/.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const read = path => readFileSync(path, 'utf8').replace(/\r\n/g, '\n')
const license = '/*!\n' + read('LICENSE').trimEnd() + '\n*/\n'
const js = license + read('src/pencil-marks.cjs')
const css = ['toolbar', 'marks', 'dialogs'].map(name => read('src/' + name + '.css')).join('')
const metadata = read('manifest.json')
if (process.argv.includes('--verify')) {
  const manifest = JSON.parse(metadata)
  const pkg = JSON.parse(read('package.json'))
  const lock = JSON.parse(read('package-lock.json'))
  const versions = JSON.parse(read('versions.json'))
  assert.equal(manifest.id, 'pencil-marks')
  assert.equal(manifest.isDesktopOnly, false)
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/)
  assert.equal(pkg.name, manifest.id)
  for (const item of [pkg, lock, lock.packages['']]) {
    assert.equal(item.version, manifest.version, 'Release versions must agree')
  }
  assert.equal(versions[manifest.version], manifest.minAppVersion, 'Check versions.json')
}
const assets = { 'main.js': js, 'styles.css': css, 'manifest.json': metadata }
mkdirSync('dist', { recursive: true })
for (const [name, source] of Object.entries(assets)) {
  assert.ok(source.length, name + ' is empty')
  if (name !== 'manifest.json') writeFileSync(name, source)
  const path = 'dist/' + name
  writeFileSync(path, source)
  const output = readFileSync(path)
  assert.equal(output.toString('utf8'), source)
  console.log(createHash('sha256').update(output).digest('hex'), path)
}
