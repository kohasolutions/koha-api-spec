#!/usr/bin/env node
// Keeps COMPARE.md and WHAT-YOU-CAN-SHOW.md true: their code is the files in examples/, and the output is what they printed.
//
//   node tools/compare.mjs            install the three published packages, run the examples on a real Koha (koha-testing-docker),
//                                     and write the pages; stops when two languages print something different
//   node tools/compare.mjs --check    exit 1 if a page differs from the files (CI)
//
// Needs Docker, Python and Node. KOHA_CONTAINER, KOHA_INSTANCE and KOHA_STAFF choose another Koha.
import { execFileSync, spawn } from 'node:child_process'
import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const read = (file) => readFileSync(join(ROOT, file), 'utf8')
const LANGUAGE = { py: 'python', mjs: 'js', php: 'php', txt: 'text', html: 'html' }
const PAGES = ['COMPARE.md', 'WHAT-YOU-CAN-SHOW.md']

/** A page, with each marked block replaced by the file it names. */
function page(name) {
  return read(name).replace(
    /<!-- (examples\/\S+\.(\w+)) -->\n(?:\n```[\s\S]*?\n```\n)?/g,
    (_, file, type) => `<!-- ${file} -->\n\n\`\`\`${LANGUAGE[type]}\n${read(file).trimEnd()}\n\`\`\`\n`,
  )
}

/** Runs every example in three languages with a key made for this run. Gives back what each printed: { 'books.txt': { Python, … } }. */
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
    for (const file of readdirSync(join(ROOT, 'examples'))) copyFileSync(join(ROOT, 'examples', file), join(work, file))
    const user = `${process.getuid()}:${process.getgid()}`
    const docker = ['run', '--rm', '--network', 'host', '-u', user, '-v', `${work}:/app`, '-w', '/app']
    inWork('python3', ['-m', 'venv', 'venv'])
    inWork('venv/bin/pip', ['install', '-q', 'koha-api-client'])
    writeFileSync(join(work, 'package.json'), '{"private":true}')
    inWork('npm', ['install', '--silent', 'koha-api-client'])
    inWork('docker', [...docker, '-e', 'COMPOSER_CACHE_DIR=/tmp', 'composer:2', 'require', '-q', 'kohasolutions/koha-api-client'])

    const made = await ask('setup')
    const { client_id: id, client_secret: secret } = made.keys.staff
    const url = process.env.KOHA_STAFF ?? 'http://localhost:8081'
    const env = { KOHA_URL: url, KOHA_CLIENT_ID: id, KOHA_CLIENT_SECRET: secret }
    const php = [...docker, ...Object.keys(env).flatMap((name) => ['-e', name])]
    const each = (name, ...args) => ({
      Python: inWork('venv/bin/python', [`${name}.py`, ...args], env),
      JavaScript: inWork('node', [`${name}.mjs`, ...args], env),
      PHP: inWork('docker', [...php, 'php:8.5-cli-alpine', 'php', `${name}.php`, ...args], env),
    })

    // A loan and a hold for the test patron, so that there is something to show. The teardown removes both.
    const answer = await fetch(`${url}/api/v1/oauth/token`, {
      method: 'POST',
      body: new URLSearchParams({ grant_type: 'client_credentials', client_id: id, client_secret: secret }),
    })
    const headers = { Authorization: `Bearer ${(await answer.json()).access_token}`, 'Content-Type': 'application/json' }
    const post = async (path, body) => {
      const reply = await fetch(`${url}/api/v1${path}`, { method: 'POST', headers, body: JSON.stringify(body) })
      if (!reply.ok) throw new Error(`${path}: ${await reply.text()}`)
    }
    await post('/checkouts', { patron_id: made.patrons.reader, item_id: made.items[0] })
    await post('/holds', { patron_id: made.patrons.reader, biblio_id: 5, pickup_library_id: 'CPL' })

    /** The page one language serves on port 8000 for a search. */
    const served = async (command, args) => {
      const server = spawn(command, args, { cwd: work, env: { ...process.env, ...env }, stdio: 'ignore' })
      try {
        for (let tries = 0; ; tries++) {
          const reply = await fetch('http://localhost:8000/?title=perl').catch(() => null)
          if (reply) return await reply.text()
          if (tries > 60) throw new Error(`${args.at(-1)}: no page after 15 seconds`)
          await new Promise((done) => setTimeout(done, 250))
        }
      } finally {
        server.kill()
        await new Promise((done) => server.once('exit', done))
      }
    }
    return {
      'books.txt': each('books'),
      'copies.txt': each('copies', String(made.biblio_id)),
      'my-library.txt': each('my-library', 'KAXCARD3'),
      'web-page.html': {
        Python: await served('venv/bin/python', ['web-page.py']),
        JavaScript: await served('node', ['web-page.mjs']),
        PHP: await served('docker', [...php, '--init', 'php:8.5-cli-alpine', 'php', '-S', 'localhost:8000', 'web-page.php']),
      },
    }
  } finally {
    await ask('teardown').catch((error) => console.error(String(error)))
    koha.stdin.end()
    rmSync(work, { recursive: true, force: true })
  }
}

if (process.argv.includes('--check')) {
  const wrong = PAGES.filter((name) => page(name) !== read(name))
  if (wrong.length) {
    console.error(`${wrong.join(' and ')} differs from examples/: run node tools/compare.mjs`)
    process.exit(1)
  }
  console.log(`${PAGES.join(' and ')} show the files in examples/`)
} else {
  for (const [file, printed] of Object.entries(await run())) {
    for (const [language, text] of Object.entries(printed)) {
      if (text !== printed.Python) throw new Error(`${file}: ${language} gave something else:\n${text}\nPython gave:\n${printed.Python}`)
    }
    writeFileSync(join(ROOT, 'examples', file), printed.Python)
    console.log(`${file}: the same in three languages\n\n${printed.Python}`)
  }
  for (const name of PAGES) writeFileSync(join(ROOT, name), page(name))
}
