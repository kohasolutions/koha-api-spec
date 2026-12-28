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
