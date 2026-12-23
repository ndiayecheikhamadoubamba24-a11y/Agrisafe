<?php

namespace App\Domain\Sync;

/** Opération refusée : le téléphone garde la raison et n'essaie pas de la renvoyer. */
final class Rejected extends \RuntimeException
{
    public function __construct(public readonly string $reason, string $message)
    {
        parent::__construct($message);
    }
}
