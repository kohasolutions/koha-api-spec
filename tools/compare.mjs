#!/usr/bin/env node
// Keeps COMPARE.md true: its code is the files in examples/, and its output is what they printed.
//
//   node tools/compare.mjs            install the three published packages, run the examples on a real Koha (koha-testing-docker),
//                                     and write the page; stops when two languages print something different
//   node tools/compare.mjs --check    exit 1 if the page differs from the files (CI)
//
// Needs Docker, Python and Node. KOHA_CONTAINER, KOHA_INSTANCE and KOHA_STAFF choose another Koha.
import { execFileSync, spawn } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const read = (file) => readFileSync(join(ROOT, file), 'utf8')
const LANGUAGE = { py: 'python', mjs: 'js', php: 'php', txt: 'text' }

/** The page, with each marked block replaced by the file it names. */
function page() {
  return read('COMPARE.md').replace(
    /<!-- (examples\/\S+\.(\w+)) -->\n(?:\n```[\s\S]*?\n```\n)?/g,
    (_, file, type) => `<!-- ${file} -->\n\n\`\`\`${LANGUAGE[type]}\n${read(file).trimEnd()}\n\`\`\`\n`,
  )
}

/** Runs the three examples with a key made for this run, and gives back what each printed. */
async function run() {
  const container = process.env.KOHA_CONTAINER ?? 'koha-koha-1'
  const at = '/tmp/kax-server.pl'
  const work = mkdtempSync(join(tmpdir(), 'koha-compare-'))
  const inWork = (command, args, env = {}) =>
    execFileSync(command, args, { cwd: work, env: { ...process.env, ...env }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
  execFileSync('docker', ['exec', '-i', container, 'sh', '-c', `rm -f ${at}; cat > ${at}`], { input: read('live/server.pl') })
  const koha = spawn(
    'docker',
    ['exec', '-i', container, 'koha-shell', process.env.KOHA_INSTANCE ?? 'kohadev', '-c', `cd /kohadevbox/koha && exec perl -I. -Ilib ${at} KAX`],
    { stdio: ['pipe', 'pipe', 'inherit'], detached: true }, // Ctrl-C stops this script, not the process that puts Koha back
  )
  const lines = createInterface({ input: koha.stdout })[Symbol.asyncIterator]()
  const ask = async (...command) => {
    koha.stdin.write(`${JSON.stringify(command)}\n`)
    for (;;) {
      const { value, done } = await lines.next()
      if (done) throw new Error(`${command[0]}: the Koha process ended`)
      if (!value.startsWith('{')) continue
      const answer = JSON.parse(value)
      if ('error' in answer) throw new Error(`${command[0]}: ${answer.error}`)
      return answer.ok
    }
  }

  try {
    for (const type of ['py', 'mjs', 'php']) copyFileSync(join(ROOT, `examples/books.${type}`), join(work, `books.${type}`))
    const user = `${process.getuid()}:${process.getgid()}`
    const docker = ['run', '--rm', '--network', 'host', '-u', user, '-v', `${work}:/app`, '-w', '/app']
    inWork('python3', ['-m', 'venv', 'venv'])
    inWork('venv/bin/pip', ['install', '-q', 'koha-api-client'])
    writeFileSync(join(work, 'package.json'), '{"private":true}')
    inWork('npm', ['install', '--silent', 'koha-api-client'])
    inWork('docker', [...docker, '-e', 'COMPOSER_CACHE_DIR=/tmp', 'composer:2', 'require', '-q', 'kohasolutions/koha-api-client'])

    const { client_id: id, client_secret: secret } = (await ask('setup')).keys.staff
    const env = { KOHA_URL: process.env.KOHA_STAFF ?? 'http://localhost:8081', KOHA_CLIENT_ID: id, KOHA_CLIENT_SECRET: secret }
    const pass = Object.keys(env).flatMap((name) => ['-e', name])
    return {
      Python: inWork('venv/bin/python', ['books.py'], env),
      JavaScript: inWork('node', ['books.mjs'], env),
      PHP: inWork('docker', [...docker, ...pass, 'php:8.5-cli-alpine', 'php', 'books.php'], env),
    }
  } finally {
    await ask('teardown').catch((error) => console.error(String(error)))
    koha.stdin.end()
    rmSync(work, { recursive: true, force: true })
  }
}

if (process.argv.includes('--check')) {
  if (page() !== read('COMPARE.md')) {
    console.error('COMPARE.md differs from examples/: run node tools/compare.mjs')
    process.exit(1)
  }
  console.log('COMPARE.md shows the files in examples/')
} else {
  const printed = await run()
  for (const [language, text] of Object.entries(printed)) {
    if (text !== printed.Python) throw new Error(`${language} printed something else:\n${text}\nPython printed:\n${printed.Python}`)
  }
  writeFileSync(join(ROOT, 'examples/output.txt'), printed.Python)
  writeFileSync(join(ROOT, 'COMPARE.md'), page())
  console.log(`The three languages printed the same:\n\n${printed.Python}`)
}
