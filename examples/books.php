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
