<?php

namespace App\Domain\Alerts;

/** Décide quelles alertes créer pour une zone (cahier technique, section 10). Classe pure. */
final class AlertPlanner
{
    /** Seuils de départ (°C d'indice de chaleur), à valider avec un spécialiste puis à calibrer. */
    public static function defaults(): array
    {
        return [
            'orange' => 32, 'red' => 39,
            'work_start' => 6, 'work_end' => 18,
            // Heures d'envoi : le rouge du jour part tôt le matin, l'annonce du lendemain en fin d'après-midi.
            'red_from' => 5, 'red_until' => 17,
            'tomorrow_from' => 16, 'tomorrow_until' => 20,
            'daily_max' => 2, 'sms_delay_minutes' => 15,
        ];
    }

    /** @return list<array{level: string, day: 'today'|'tomorrow'}> */
    public static function plan(?float $today, ?float $tomorrow, int $hour, array $rules): array
    {
        $alerts = [];
        if ($today !== null && $today >= $rules['red'] && $hour >= $rules['red_from'] && $hour <= $rules['red_until']) {
            $alerts[] = ['level' => 'red', 'day' => 'today'];
        }
        if ($tomorrow !== null && $tomorrow >= $rules['orange']
            && $hour >= $rules['tomorrow_from'] && $hour <= $rules['tomorrow_until']) {
            $alerts[] = ['level' => 'orange', 'day' => 'tomorrow'];
        }

        return $alerts;
    }
}
