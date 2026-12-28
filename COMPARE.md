# Koha's REST API from Python, TypeScript and PHP

Three open source SDKs for the Koha library system, by Koha Solutions. They work the same way, so pick the language your project already uses.

| | Python | TypeScript / JavaScript | PHP |
|---|---|---|---|
| Source and guide | [koha-api-client](https://github.com/kohasolutions/koha-api-client) | [koha-api-client-js](https://github.com/kohasolutions/koha-api-client-js) | [koha-api-client-php](https://github.com/kohasolutions/koha-api-client-php) |
| Package | [PyPI](https://pypi.org/project/koha-api-client/) | [npm](https://www.npmjs.com/package/koha-api-client) | [Packagist](https://packagist.org/packages/kohasolutions/koha-api-client) |
| Install | `pip install koha-api-client` | `npm install koha-api-client` | `composer require kohasolutions/koha-api-client` |
| Needs | Python 3.10 or newer | Node.js 22 or newer | PHP 8.2 or newer with cURL |
| Command line tool | `koha-api`, with tables and CSV | no | no |
| Knows the fields of a record | no: plain dictionaries | yes, as TypeScript types | yes, for editors and PHPStan |
| Why Koha refused | `error.message`, `error.fix` | `error.reason`, `error.fix` | `$error->reason`, `$error->fix` |

You do not write programs? The Python package has a command for you: `koha-api patrons list --all --csv > patrons.csv`.

## The same in all three

- `get`, `find` and `list` on patrons, items, biblios, holds, checkouts and libraries; any other endpoint by its path.
- The sign-in happens by itself, and the token is renewed when it ends.
- `list` fetches the next page when you get there, in a fixed order.
- A read is sent again, twice at most, when Koha is away for a moment. Nothing that writes ever is.
- A redirect is refused, so the key goes only to the address you gave.
- They need no other package at run time.

All three pass the same [test cases](cases.json), and each was run against a real Koha 26.11 before its release.

More examples, such as a book search for your website: **[what you can show](WHAT-YOU-CAN-SHOW.md)**.

## One example, three languages

It lists three books, finds a patron by card number, and asks for a patron who does not exist. `KOHA_URL` is the address of the staff interface; how
to get a key is in each guide.

### Python

<!-- examples/books.py -->

```python
import os

from koha_api import Koha, KohaError, contains

koha = Koha(os.environ["KOHA_URL"], os.environ["KOHA_CLIENT_ID"], os.environ["KOHA_CLIENT_SECRET"])

# Every match, page by page; here the first three
for book in koha.biblios.list(title=contains("perl"), limit=3):
    print(book["biblio_id"], book["title"], book["author"])

# One record, or None
patron = koha.patrons.find(cardnumber="23529000318858")
print(patron["surname"] if patron else "nobody")

# A refusal says why
try:
    koha.patrons.get(99999999)
except KohaError as error:
    print(error.status, error.message)
```

### JavaScript

<!-- examples/books.mjs -->

```js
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
```

### PHP

<!-- examples/books.php -->

```php
<?php

use KohaSolutions\ApiClient\{Contains, Koha, KohaError};

require 'vendor/autoload.php';

$koha = new Koha(getenv('KOHA_URL'), getenv('KOHA_CLIENT_ID'), getenv('KOHA_CLIENT_SECRET'));

// Every match, page by page; here the first three
foreach ($koha->biblios->list(['title' => new Contains('perl')], limit: 3) as $book) {
    echo "$book[biblio_id] $book[title] $book[author]\n";
}

// One record, or null
$patron = $koha->patrons->find(['cardnumber' => '23529000318858']);
echo $patron ? $patron['surname'] : 'nobody', "\n";

// A refusal says why
try {
    $koha->patrons->get(99999999);
} catch (KohaError $error) {
    echo "$error->status $error->reason\n";
}
```

### What each of them prints

<!-- examples/books.txt -->

```text
5 Perl best practices / Conway, Damian
11 CGI programming with Perl / Guelich, Scott.
13 Programming the Perl DBI / Descartes, Alligator.
Bennett
404 Patron not found (/patrons/99999999).
```

These are the sample records of Koha's own test installation. [`tools/compare.mjs`](tools/compare.mjs) installed the three published packages, ran
the files in [`examples/`](examples) and stopped if one answer differed.

MIT. Not affiliated with or endorsed by the Koha Community; Koha is free software at <https://koha-community.org>.
