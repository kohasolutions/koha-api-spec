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
