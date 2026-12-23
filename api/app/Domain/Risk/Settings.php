<?php

namespace App\Domain\Risk;

use App\Domain\Alerts\AlertPlanner;
use Illuminate\Support\Facades\DB;

/** Règles modifiables par l'administrateur sans mise à jour de l'application. */
final class Settings
{
    public static function defaults(string $key): array
    {
        return match ($key) {
            'risk_rules' => RiskScorer::defaults(),
            'alert_rules' => AlertPlanner::defaults(),
        };
    }

    /** @return array{value: array, version: int} */
    public static function get(string $key): array
    {
        $row = DB::table('score_settings')->where('key', $key)->first();

        // Une règle ajoutée depuis le dernier enregistrement prend sa valeur de départ.
        return $row
            ? ['value' => array_replace(self::defaults($key), json_decode($row->value, true)), 'version' => $row->version]
            : ['value' => self::defaults($key), 'version' => 1];
    }

    public static function put(string $key, array $value, ?int $userId): void
    {
        $version = self::get($key)['version'] + 1;
        DB::table('score_settings')->updateOrInsert(['key' => $key], [
            'value' => json_encode($value), 'version' => $version, 'updated_by' => $userId, 'updated_at' => now(),
        ]);
    }

    /** Vérifie que les nouvelles règles ont exactement la même forme que les règles de départ. */
    public static function sameShape(mixed $reference, mixed $value): bool
    {
        if (! is_array($reference)) {
            return is_numeric($value) && $value >= 0 && $value <= 1000;
        }
        if (! is_array($value) || array_diff_key($reference, $value) || array_diff_key($value, $reference)) {
            return false;
        }
        foreach ($reference as $key => $item) {
            if (! self::sameShape($item, $value[$key])) {
                return false;
            }
        }

        return true;
    }
}
