// The "My library" box of a student portal: loans and holds.  node my-library.mjs 23529000318858
// The portal must know who is signed in and pass that person's own card number, never one typed into a form.
import { Koha } from 'koha-api-client'

const { KOHA_URL, KOHA_CLIENT_ID, KOHA_CLIENT_SECRET } = process.env
const koha = new Koha(KOHA_URL, { clientId: KOHA_CLIENT_ID, clientSecret: KOHA_CLIENT_SECRET })

const patron = await koha.patrons.find({ cardnumber: process.argv[2] })
if (!patron) {
  console.error('No patron has this card number.')
  process.exit(1)
}
const { patron_id } = patron

console.log('On loan')
for await (const loan of koha.checkouts.list({ patron_id }, { orderBy: '+due_date', embed: 'item.biblio' })) {
  console.log(`- ${loan.item.biblio.title} (due ${loan.due_date.slice(0, 10)})`)
}

console.log('On hold')
for await (const hold of koha.holds.list({ patron_id }, { embed: 'biblio,pickup_library' })) {
  const state = hold.status === 'W' ? 'ready to collect' : `number ${hold.priority} in the queue`
  console.log(`- ${hold.biblio.title} (${state}, ${hold.pickup_library.name})`)
}
