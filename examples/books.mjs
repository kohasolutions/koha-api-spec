import { Koha, KohaError, contains } from 'koha-api-client'

const { KOHA_URL, KOHA_CLIENT_ID, KOHA_CLIENT_SECRET } = process.env
const koha = new Koha(KOHA_URL, { clientId: KOHA_CLIENT_ID, clientSecret: KOHA_CLIENT_SECRET })

// Every match, page by page; here the first three
for await (const book of koha.biblios.list({ title: contains('perl') }, { limit: 3 })) {
  console.log(book.biblio_id, book.title, book.author)
}

// One record, or null
const patron = await koha.patrons.find({ cardnumber: '23529000318858' })
console.log(patron ? patron.surname : 'nobody')

// A refusal says why
try {
  await koha.patrons.get(99999999)
} catch (error) {
  if (!(error instanceof KohaError)) throw error
  console.log(error.status, error.reason)
}
