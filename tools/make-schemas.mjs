#!/usr/bin/env node
// Writes schemas.json: the names and types of the fields of every record in Koha's REST API, from Koha's own API description.
// Koha's explaining texts are left out: they are under the GPL, and these files are used in MIT code.
//   node tools/make-schemas.mjs path/to/koha/api/v1/swagger/swagger_bundle.json 26.11.00
import { readFileSync, writeFileSync } from 'node:fs'
const [file, koha] = process.argv.slice(2)
if (!file || !koha) throw new Error('usage: make-schemas.mjs swagger_bundle.json KOHA_VERSION')
const { definitions } = JSON.parse(readFileSync(file, 'utf8'))
const KEEP = ['type', 'format', 'enum', 'required', 'readOnly', '$ref']
function shape(s) {
  if (typeof s !== 'object' || s === null) return {}
  const out = Object.fromEntries(KEEP.filter((k) => k in s).map((k) => [k, s[k]]))
  if (s.items) out.items = shape(s.items)
  if (s.allOf) out.allOf = s.allOf.map(shape)
  if (s.properties) out.properties = Object.fromEntries(Object.keys(s.properties).sort().map((k) => [k, shape(s.properties[k])]))
  return out
}
const records = Object.fromEntries(Object.keys(definitions).sort().map((k) => [k, shape(definitions[k])]))
// Koha describes no shape for a bibliographic record. These fields were read from its answer (live/biblio.json).
const { fields } = JSON.parse(readFileSync(new URL('../live/biblio.json', import.meta.url), 'utf8'))
records.biblio = { type: 'object', required: ['biblio_id'], properties: Object.fromEntries(Object.entries(fields).map(([f, type]) => [f, { type }])) }
writeFileSync(new URL('../schemas.json', import.meta.url), JSON.stringify({ koha, records }, null, 1) + '\n')
console.log(`${Object.keys(records).length} records from Koha ${koha}`)
