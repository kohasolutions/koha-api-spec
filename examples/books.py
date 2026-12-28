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
