<?php

namespace App\Domain\Privacy;

/** Normalise les numéros et produit l'empreinte qui permet de retrouver un compte sans lire le numéro. */
final class Phone
{
    public static function normalize(string $input): ?string
    {
        $phone = preg_replace('/[\s.\-()]/', '', $input);
        $phone = preg_replace('/^00/', '+', $phone);
        if (preg_match('/^7\d{8}$/', $phone)) {
            $phone = '+221'.$phone; // numéro mobile sénégalais saisi sans indicatif
        }

        return preg_match('/^\+[1-9]\d{7,14}$/', $phone) ? $phone : null;
    }

    public static function hash(string $e164): string
    {
        return hash_hmac('sha256', $e164, config('app.key'));
    }

    public static function mask(string $e164): string
    {
        return substr($e164, 0, 4).'•••••'.substr($e164, -2);
    }
}
