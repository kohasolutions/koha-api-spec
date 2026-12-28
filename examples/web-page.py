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
