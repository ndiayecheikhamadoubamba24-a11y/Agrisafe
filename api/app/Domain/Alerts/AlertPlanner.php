<?php

namespace App\Domain\Alerts;

/**
 * Décide quelles alertes créer pour une zone (cahier technique, section 10). Classe pure.
 * Le rouge part chaque jour de danger. L'annonce de la veille ne part que si demain sort de l'ordinaire :
 * à Kolda, l'indice dépasse 32 °C neuf jours sur dix, et une alerte de tous les soirs ne serait plus lue.
 * Sources et mesures : docs/seuils.md.
 */
final class AlertPlanner
{
    /** Seuils de départ (°C d'indice de chaleur), à valider avec un spécialiste SST puis à calibrer. */
    public static function defaults(): array
    {
        return [
            'orange' => 32, 'red' => 39,
            // Écart avec la moyenne des 7 derniers jours à partir duquel la chaleur « monte ».
            'jump' => 3,
            'work_start' => 6, 'work_end' => 18,
            // Heures d'envoi : le rouge du jour part tôt le matin, l'annonce du lendemain en fin d'après-midi.
            'red_from' => 5, 'red_until' => 17,
            'tomorrow_from' => 16, 'tomorrow_until' => 20,
            'daily_max' => 2, 'sms_delay_minutes' => 15,
        ];
    }

    /**
     * @param  list<float>  $week  indices des 7 jours qui précèdent demain (aujourd'hui compris)
     * @return list<array{level: string, day: 'today'|'tomorrow'}>
     */
    public static function plan(?float $today, ?float $tomorrow, array $week, int $hour, array $rules): array
    {
        $alerts = [];
        if ($today !== null && $today >= $rules['red'] && $hour >= $rules['red_from'] && $hour <= $rules['red_until']) {
            $alerts[] = ['level' => 'red', 'day' => 'today'];
        }
        if ($tomorrow !== null && self::isRising($tomorrow, $week, $rules)
            && $hour >= $rules['tomorrow_from'] && $hour <= $rules['tomorrow_until']) {
            $alerts[] = ['level' => 'orange', 'day' => 'tomorrow'];
        }

        return $alerts;
    }

    public static function level(float $index, array $rules): string
    {
        return $index >= $rules['red'] ? 'red' : ($index >= $rules['orange'] ? 'orange' : 'green');
    }

    /**
     * Forte chaleur à laquelle le corps n'est pas encore habitué : nettement plus que la semaine passée,
     * ou premier jour de danger en 7 jours. Avec moins de 3 jours connus, on prévient par prudence.
     *
     * @param  list<float>  $week
     */
    public static function isRising(float $index, array $week, array $rules): bool
    {
        if ($index < $rules['orange']) {
            return false;
        }
        if (count($week) < 3) {
            return true;
        }

        return $index >= array_sum($week) / count($week) + $rules['jump']
            || ($index >= $rules['red'] && max($week) < $rules['red']);
    }

    /**
     * De la première à la dernière heure au-dessus du seuil : celui du danger un jour rouge, sinon celui de la forte chaleur.
     *
     * @param  array<int, float>  $hours  indice de chaleur par heure
     * @return array{0: ?int, 1: ?int}
     */
    public static function hoursToAvoid(array $hours, array $rules): array
    {
        $level = $hours ? self::level(max($hours), $rules) : 'green';
        if ($level === 'green') {
            return [null, null];
        }
        $hot = array_keys(array_filter($hours, fn ($index) => $index >= $rules[$level]));

        return [min($hot), max($hot) + 1];
    }
}
