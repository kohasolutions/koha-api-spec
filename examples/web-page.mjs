// A book search for your own website, with the free copies.  node web-page.mjs
// Then open http://localhost:8000/?title=perl
import { createServer } from 'node:http'
import { Koha, KohaError, contains } from 'koha-api-client'

const { KOHA_URL, KOHA_CLIENT_ID, KOHA_CLIENT_SECRET } = process.env
const koha = new Koha(KOHA_URL, { clientId: KOHA_CLIENT_ID, clientSecret: KOHA_CLIENT_SECRET })
const html = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

async function results(title) {
  let list = ''
  if (!title) return list
  for await (const book of koha.biblios.list({ title: contains(title) }, { limit: 10 })) {
    let free = 0
    let all = 0
    for await (const copy of koha.pages(`/biblios/${book.biblio_id}/items`, {}, { embed: '_status' })) {
      all++
      if (copy._status.includes('available')) free++
    }
    list += `<li><b>${html(book.title)}</b> ${html(book.author)}: ${free} of ${all} available</li>\n`
  }
  return list
}

createServer(async (request, response) => {
  const title = (new URL(request.url, 'http://localhost').searchParams.get('title') ?? '').trim()
  const list = await results(title).catch((error) => {
    console.error(error instanceof KohaError ? `${error.reason} ${error.fix}` : error) // for you, not for the visitor
    return '<li>The library cannot be searched just now.</li>\n'
  })
  response.setHeader('Content-Type', 'text/html; charset=utf-8')
  response.end(`<!doctype html>
<meta charset="utf-8">
<title>Our library</title>
<form><input name="title" aria-label="Title" value="${html(title)}"> <button>Search</button></form>
<ul>
${list}</ul>
`)
}).listen(8000, 'localhost')
