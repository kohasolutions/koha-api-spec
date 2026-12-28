// Where is this book, and can I have it now?  node copies.mjs 262
import { Koha } from 'koha-api-client'

const { KOHA_URL, KOHA_CLIENT_ID, KOHA_CLIENT_SECRET } = process.env
const koha = new Koha(KOHA_URL, { clientId: KOHA_CLIENT_ID, clientSecret: KOHA_CLIENT_SECRET })

const path = `/biblios/${Number(process.argv[2])}/items`
for await (const copy of koha.pages(path, {}, { embed: '_status,checkout,home_library' })) {
  let state = copy._status.join(', ').replaceAll('_', ' ') // available, checked out, in transit, on hold, lost ...
  if (copy.checkout) state += `, due back ${copy.checkout.due_date.slice(0, 10)}`
  console.log([copy.home_library.name, copy.external_id, state].join(' | '))
}
