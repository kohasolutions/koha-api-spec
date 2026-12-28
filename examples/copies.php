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
