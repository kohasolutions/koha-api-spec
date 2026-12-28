# koha-api-spec

What every Koha Solutions client for Koha's REST API must do, whatever its language. The clients copy these files and test against them:
[Python](https://github.com/kohasolutions/koha-api-client), [TypeScript](https://github.com/kohasolutions/koha-api-client-js) and [PHP](https://github.com/kohasolutions/koha-api-client-php).

Looking for an SDK to use? **[Compare the three](COMPARE.md)**, or see **[what you can show with them](WHAT-YOU-CAN-SHOW.md)**: a book search
for your website, the free copies of a book, a patron's own loans, each as a ready example.

| File | What it is |
|---|---|
| `cases.json` | calls, the requests each one must send, Koha's answers, and what the caller must get. The answers were captured from Koha 26.11 |
| `schemas.json` | the fields and types of every record in the API, from Koha's own API description, without its texts |
| `live/server.pl` | prepares a test Koha for a live test and puts it back |
| `examples/`, `COMPARE.md`, `WHAT-YOU-CAN-SHOW.md` | the same programs in each language, and the pages that show them; `tools/compare.mjs` runs them |
| `live/biblio.json` | the fields of a bibliographic record, which Koha's description leaves out |

## How to read a case

- `do`: `call` with a `path`, or `on` a collection (`patrons`) with `call` `get`, `list` or `find`. In `filters`, `{"contains": "x"}` matches a part of
  the value.
- `signIn`: `key` (the default: ID `id`, secret `s3cret`), `basic` (`user`, `päss`) or `none`.
- `server`: the requests in order. Each must fit `expect`; then `answer` is sent. In a `query`, `{"json": ...}` is compared as JSON. A `path` is
  compared as it was sent, still encoded. The content type is `application/json;charset=UTF-8` unless the answer says otherwise.
- `POST /oauth/token` is not listed. The test server answers `token1`, `token2` and so on, or what `token` says. `signIns` is how often it must be asked:
  once when it is not given.
- `gives` is the result, or `fails` with texts the `reason` and the `fix` must hold, and the `status`.
- `{"rows": [1, 3]}` stands for three records with `patron_id` 1, 2 and 3.

A client waits between repeated reads; tests set that wait to zero.

MIT. Not affiliated with or endorsed by the Koha Community; Koha is free software at <https://koha-community.org>.
