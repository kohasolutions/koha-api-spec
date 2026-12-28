# Show Koha data in your own website or app

Your library's website, a student portal, a mobile app's server or a screen in the hall can show live data from Koha. Install the SDK for
[Python](https://github.com/kohasolutions/koha-api-client), [TypeScript / JavaScript](https://github.com/kohasolutions/koha-api-client-js) or
[PHP](https://github.com/kohasolutions/koha-api-client-php), give it the address and the API key, and call a function.

## What you can show, and where it helps

`koha` is the client. The calls are written as in Python; [the other two](COMPARE.md) have the same functions.

| Show | Where it helps | Call | The key's patron needs |
|---|---|---|---|
| A book search | the search box of your website | `koha.biblios.list(title=contains("perl"))` | `catalogue` |
| Which copies are free, and when the others come back | a book page, an app, a reading list | `koha.pages("/biblios/262/items", embed="_status,checkout")` | `catalogue` |
| New books | the home page, a screen in the hall, a newsletter | `koha.items.list({"acquisition_date": {">=": "2026-12-01"}}, embed="biblio")` | `catalogue` |
| Libraries with address and phone | the contact page | `koha.libraries.list()` | `catalogue` |
| A patron's loans | "My library" in a student portal | `koha.checkouts.list(patron_id=51, embed="item.biblio")` | `circulate`: `circulate_remaining_permissions` |
| A patron's holds | the same, "ready to collect" | `koha.holds.list(patron_id=51, embed="biblio,pickup_library")` | `reserveforothers`: `place_holds` |
| Is this person a member, and until when | a door, a lab, another service | `koha.patrons.find(cardnumber="…")` | `borrowers`: `list_borrowers` |
| What a patron owes | a portal, a clearance form | `koha.get("/patrons/51/account")` | `borrowers`: `edit_borrowers`, and `updatecharges`: `remaining_permissions` |
| Overdue loans | a report for staff | `koha.checkouts.list({"due_date": {"<": "2026-12-28T00:00:00Z"}}, embed="patron,item.biblio")` | `circulate`: `circulate_remaining_permissions` |

It can write too: place a hold (`koha.post("/holds", …)`), add a patron, renew a loan. Every endpoint is on <https://api.koha-community.org>.

## What the SDK does for you

| Without it, you write | With it |
|---|---|
| a request for a token, and another when it ends after an hour | nothing: it signs in by itself |
| a loop over pages, in an order that neither repeats nor misses a row | `for book in koha.biblios.list()` |
| Koha's query language, encoded in the address | `title=contains("perl")` |
| guesses about `{"error":"Authentication failure."}` | a sentence with the reason and what to change in Koha |
| a second try when Koha is away for a moment | done for reading, never for writing |

## Example 1: a book search on your own website

A whole page with a search box and the free copies. Each book found costs one more request, so it stops at ten.

### PHP

<!-- examples/web-page.php -->

```php
<?php

// A book search for your own website, with the free copies.  php -S localhost:8000 web-page.php
// Then open http://localhost:8000/?title=perl

use KohaSolutions\ApiClient\{Contains, Koha, KohaError};

require 'vendor/autoload.php';

$koha = new Koha(getenv('KOHA_URL'), getenv('KOHA_CLIENT_ID'), getenv('KOHA_CLIENT_SECRET'));
$html = static fn (?string $text): string => htmlspecialchars($text ?? '');
$title = is_string($_GET['title'] ?? null) ? trim($_GET['title']) : '';

echo "<!doctype html>\n<meta charset=\"utf-8\">\n<title>Our library</title>\n";
echo '<form><input name="title" aria-label="Title" value="', $html($title), "\"> <button>Search</button></form>\n<ul>\n";
try {
    foreach ($title === '' ? [] : $koha->biblios->list(['title' => new Contains($title)], limit: 10) as $book) {
        $copies = iterator_to_array($koha->pages("/biblios/$book[biblio_id]/items", embed: '_status'), false);
        $free = count(array_filter($copies, static fn (array $copy): bool => in_array('available', $copy['_status'], true)));
        echo "<li><b>{$html($book['title'])}</b> {$html($book['author'])}: $free of ", count($copies), " available</li>\n";
    }
} catch (KohaError $error) {
    error_log("$error->reason $error->fix"); // for you, not for the visitor
    echo "<li>The library cannot be searched just now.</li>\n";
}
echo "</ul>\n";
```

### JavaScript

<!-- examples/web-page.mjs -->

```js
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
```

### Python

<!-- examples/web-page.py -->

```python
"""A book search for your own website, with the free copies.  python web-page.py

Then open http://localhost:8000/?title=perl
"""

import os
import sys
from html import escape
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

from koha_api import Koha, KohaError, contains

koha = Koha(os.environ["KOHA_URL"], os.environ["KOHA_CLIENT_ID"], os.environ["KOHA_CLIENT_SECRET"])


def results(title):
    if not title:
        return
    for book in koha.biblios.list(title=contains(title), limit=10):
        copies = list(koha.pages(f"/biblios/{book['biblio_id']}/items", embed="_status"))
        free = sum("available" in copy["_status"] for copy in copies)
        name, author = escape(book["title"] or ""), escape(book["author"] or "")
        yield f"<li><b>{name}</b> {author}: {free} of {len(copies)} available</li>\n"


class Page(BaseHTTPRequestHandler):
    def do_GET(self):
        title = parse_qs(urlsplit(self.path).query).get("title", [""])[0].strip()
        try:
            found = "".join(results(title))
        except KohaError as error:
            print(error, file=sys.stderr)  # for you, not for the visitor
            found = "<li>The library cannot be searched just now.</li>\n"
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(
            f"""<!doctype html>
<meta charset="utf-8">
<title>Our library</title>
<form><input name="title" aria-label="Title" value="{escape(title)}"> <button>Search</button></form>
<ul>
{found}</ul>
""".encode()
        )


ThreadingHTTPServer(("localhost", 8000), Page).serve_forever()
```

### What each of them gives for "perl"

<!-- examples/web-page.html -->

```html
<!doctype html>
<meta charset="utf-8">
<title>Our library</title>
<form><input name="title" aria-label="Title" value="perl"> <button>Search</button></form>
<ul>
<li><b>Perl best practices /</b> Conway, Damian: 1 of 1 available</li>
<li><b>CGI programming with Perl /</b> Guelich, Scott.: 1 of 1 available</li>
<li><b>Programming the Perl DBI /</b> Descartes, Alligator.: 1 of 1 available</li>
<li><b>Perl Hacks</b> : 3 of 3 available</li>
<li><b>Intermediate Perl /</b> Schwartz, Randal L.: 4 of 4 available</li>
<li><b>Effective Perl programming :</b> Hall, Joseph N.,: 2 of 2 available</li>
<li><b>Higher-order Perl :</b> Dominus, Mark Jason,: 1 of 1 available</li>
<li><b>Perl Better Practices</b> : 1 of 1 available</li>
<li><b>Perl template toolkit /</b> Chamberlain, Darren.: 4 of 4 available</li>
<li><b>Programming Perl /</b> Christiansen, Tom.: 0 of 1 available</li>
</ul>
```

## Example 2: where is this book, and is it free?

### PHP

<!-- examples/copies.php -->

```php
<?php

// Where is this book, and can I have it now?  php copies.php 262

use KohaSolutions\ApiClient\Koha;

require 'vendor/autoload.php';

$koha = new Koha(getenv('KOHA_URL'), getenv('KOHA_CLIENT_ID'), getenv('KOHA_CLIENT_SECRET'));

foreach ($koha->pages('/biblios/' . (int) $argv[1] . '/items', embed: '_status,checkout,home_library') as $copy) {
    $state = str_replace('_', ' ', implode(', ', $copy['_status'])); // available, checked out, in transit, on hold, lost ...
    if ($copy['checkout']) {
        $state .= ', due back ' . substr($copy['checkout']['due_date'], 0, 10);
    }
    echo implode(' | ', [$copy['home_library']['name'], $copy['external_id'], $state]), "\n";
}
```

### JavaScript

<!-- examples/copies.mjs -->

```js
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
```

### Python

<!-- examples/copies.py -->

```python
"""Where is this book, and can I have it now?  python copies.py 262"""

import os
import sys

from koha_api import Koha

koha = Koha(os.environ["KOHA_URL"], os.environ["KOHA_CLIENT_ID"], os.environ["KOHA_CLIENT_SECRET"])

for copy in koha.pages(f"/biblios/{int(sys.argv[1])}/items", embed="_status,checkout,home_library"):
    state = ", ".join(copy["_status"]).replace("_", " ")  # available, checked out, in transit, on hold, lost ...
    if copy["checkout"]:
        state += ", due back " + copy["checkout"]["due_date"][:10]
    print(copy["home_library"]["name"], copy["external_id"], state, sep=" | ")
```

### What each of them prints

<!-- examples/copies.txt -->

```text
Client Test Library | KAXITEM1 | checked out, due back 2027-01-02
Client Test Library | KAXITEM2 | available
Client Test Library | KAXITEM3 | available
```

## Example 3: "My library" in a student portal

### PHP

<!-- examples/my-library.php -->

```php
<?php

// The "My library" box of a student portal: loans and holds.  php my-library.php 23529000318858
// The portal must know who is signed in and pass that person's own card number, never one typed into a form.

use KohaSolutions\ApiClient\Koha;

require 'vendor/autoload.php';

$koha = new Koha(getenv('KOHA_URL'), getenv('KOHA_CLIENT_ID'), getenv('KOHA_CLIENT_SECRET'));

$patron = $koha->patrons->find(['cardnumber' => $argv[1]]);
if (!$patron) {
    exit("No patron has this card number.\n");
}
$mine = ['patron_id' => $patron['patron_id']];

echo "On loan\n";
foreach ($koha->checkouts->list($mine, orderBy: '+due_date', embed: 'item.biblio') as $loan) {
    echo "- {$loan['item']['biblio']['title']} (due ", substr($loan['due_date'], 0, 10), ")\n";
}

echo "On hold\n";
foreach ($koha->holds->list($mine, embed: 'biblio,pickup_library') as $hold) {
    $state = $hold['status'] === 'W' ? 'ready to collect' : "number $hold[priority] in the queue";
    echo "- {$hold['biblio']['title']} ($state, {$hold['pickup_library']['name']})\n";
}
```

### JavaScript

<!-- examples/my-library.mjs -->

```js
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
```

### Python

<!-- examples/my-library.py -->

```python
"""The "My library" box of a student portal: loans and holds.  python my-library.py 23529000318858

The portal must know who is signed in and pass that person's own card number, never one typed into a form.
"""

import os
import sys

from koha_api import Koha

koha = Koha(os.environ["KOHA_URL"], os.environ["KOHA_CLIENT_ID"], os.environ["KOHA_CLIENT_SECRET"])

patron = koha.patrons.find(cardnumber=sys.argv[1])
if not patron:
    sys.exit("No patron has this card number.")

print("On loan")
for loan in koha.checkouts.list(patron_id=patron["patron_id"], order_by="+due_date", embed="item.biblio"):
    print(f"- {loan['item']['biblio']['title']} (due {loan['due_date'][:10]})")

print("On hold")
for hold in koha.holds.list(patron_id=patron["patron_id"], embed="biblio,pickup_library"):
    state = "ready to collect" if hold["status"] == "W" else f"number {hold['priority']} in the queue"
    print(f"- {hold['biblio']['title']} ({state}, {hold['pickup_library']['name']})")
```

### What each of them prints

<!-- examples/my-library.txt -->

```text
On loan
- KAX test book (due 2027-01-02)
On hold
- Perl best practices / (number 1 in the queue, Centerville)
```

## Before you put it on a public website

- **Keep the key on your server.** Never put it in the JavaScript of a page or in a phone app: anyone could take it from there and read what it can read.
- **Give the key only what the page needs.** For a book search that is `catalogue` and nothing about patrons.
- **Show patrons only their own data.** Your portal must know who is signed in, and use that person's card number.
- **Keep the answers for a few minutes** when many people see the same list, such as new books. It is faster, and spares your Koha.

The files are in [`examples/`](examples). [`tools/compare.mjs`](tools/compare.mjs) ran each of them on a real Koha 26.11 with the published packages, and
the three languages gave the same answer. The records are test data.

MIT. Not affiliated with or endorsed by the Koha Community; Koha is free software at <https://koha-community.org>.
