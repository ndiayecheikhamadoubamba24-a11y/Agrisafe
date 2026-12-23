<?php

namespace App\Domain\Risk;

/** Indice de chaleur (cahier technique, 9.1). Doit rester identique à shared/risk.ts. */
final class HeatIndex
{
    public static function celsius(float $tempC, float $humidity): float
    {
        $t = $tempC * 9 / 5 + 32;
        $r = $humidity;

        // Rothfusz n'est valable qu'à partir de 80 °F ET 40 % d'humidité : le texte de la section 9.1
        // prime sur le pseudo-code, qui oubliait la condition d'humidité.
        if ($t < 80 || $r < 40) {
            $hi = 0.5 * ($t + 61 + ($t - 68) * 1.2 + $r * 0.094);
        } else {
            $hi = -42.379 + 2.04901523 * $t + 10.14333127 * $r - 0.22475541 * $t * $r
                - 0.00683783 * $t * $t - 0.05481717 * $r * $r + 0.00122874 * $t * $t * $r
                + 0.00085282 * $t * $r * $r - 0.00000199 * $t * $t * $r * $r;
        }

        return ($hi - 32) * 5 / 9;
    }
}
