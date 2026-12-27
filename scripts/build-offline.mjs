// Precache the build output only. Receipts and scans never go through a fetch handler.
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join, sep } from 'node:path'
const version = createHash('sha256')
const files = []
for (const file of await readdir('dist', { recursive: true, withFileTypes: true })) {
  if (!file.isFile() || file.name === 'sw.js') continue
  const path = join(file.parentPath, file.name)
  version.update(await readFile(path))
  files.push(path.split(sep).slice(1).join('/'))
}
const source = await readFile('scripts/worker.js', 'utf8')
version.update(source)
await writeFile(
  'dist/sw.js',
  'const version = ' +
    JSON.stringify(version.digest('hex').slice(0, 20)) +
    '\nconst files = ' +
    JSON.stringify(files) +
    '\n' +
    source,
)
