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
