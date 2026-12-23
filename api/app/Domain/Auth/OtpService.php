<?php

namespace App\Domain\Auth;

use App\Domain\Privacy\Phone;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

final class OtpService
{
    public function issue(string $phone): string
    {
        $code = (string) random_int(100000, 999999);
        DB::table('otp_codes')->upsert([
            'phone_hash' => Phone::hash($phone), 'code_hash' => Hash::make($code), 'attempts' => 0,
            'expires_at' => now()->addSeconds(config('agrisafe.otp.ttl')),
        ], ['phone_hash']);

        return $code;
    }

    public function verify(string $phone, string $code): bool
    {
        $hash = Phone::hash($phone);
        // L'essai est compté avant la comparaison, de façon atomique : des requêtes simultanées ne contournent pas la limite.
        $row = DB::selectOne('UPDATE otp_codes SET attempts = attempts + 1
            WHERE phone_hash = ? AND expires_at > ? AND attempts < ? RETURNING code_hash',
            [$hash, now(), config('agrisafe.otp.max_attempts')]);
        if (! $row || ! Hash::check($code, $row->code_hash)) {
            return false;
        }

        // Usage unique : seule la requête qui supprime la ligne ouvre la session.
        return DB::table('otp_codes')->where('phone_hash', $hash)->where('code_hash', $row->code_hash)->delete() === 1;
    }
}
