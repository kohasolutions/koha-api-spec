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
