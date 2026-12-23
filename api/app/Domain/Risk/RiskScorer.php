<?php

namespace App\Domain\Risk;

/**
 * Score de risque par règles (cahier technique, section 9).
 * Classe pure, sans dépendance au framework. Le téléphone applique les mêmes règles hors-ligne
 * (shared/risk.ts) ; shared/risk-fixtures.json vérifie que les deux versions donnent le même résultat.
 */
final class RiskScorer
{
    private const EPI = ['gloves', 'mask', 'long_clothes', 'boots'];

    /** Valeurs de départ, à valider par un spécialiste SST ou un médecin du travail. */
    public static function defaults(): array
    {
        return [
            // min : à partir de cette valeur ; above : strictement au-dessus.
            'heat' => ['max' => 40, 'bands' => [
                ['min' => 27, 'points' => 10], ['min' => 32, 'points' => 20],
                ['min' => 39, 'points' => 30], ['above' => 52, 'points' => 40]]],
            'sun' => ['max' => 15, 'bands' => [
                ['above' => 0, 'points' => 5], ['min' => 2, 'points' => 10], ['above' => 4, 'points' => 15]]],
            'pesticides' => ['max' => 30, 'missing_epi' => 2.5, 'reentry_not_respected' => 5,
                // Classe U absente du cahier : traitée comme III, par prudence.
                'classes' => ['Ia' => 20, 'Ib' => 20, 'II' => 12, 'III' => 5, 'U' => 5, 'unknown' => 12]],
            'symptoms' => ['max' => 15, 'severity' => ['1' => 3, '2' => 6, '3' => 10]],
            'levels' => ['orange' => 30, 'red' => 60],
        ];
    }

    public function __construct(private readonly array $rules) {}

    /**
     * @param array{heat_index: float|null, peak_sun_hours: float,
     *   uses: list<array{who_class: string, epi: list<string>, reentry_respected: bool|null}>,
     *   symptom_severities: list<int>} $day
     */
    public function score(array $day): array
    {
        $severe = in_array(3, $day['symptom_severities'], true);
        $factors = [
            $this->heat($day['heat_index']),
            $this->sun($day['peak_sun_hours']),
            $this->pesticides($day['uses']),
            $this->symptoms($day['symptom_severities']),
        ];
        $total = (int) min(100, round(array_sum(array_column($factors, 'points'))));
        $levels = $this->rules['levels'];

        return [
            'total' => $total,
            'level' => $severe || $total >= $levels['red'] ? 'red' : ($total >= $levels['orange'] ? 'orange' : 'green'),
            'severe_symptom' => $severe,
            // Sans météo, le score est partiel : l'écran doit le dire au lieu de rassurer à tort.
            'heat_unknown' => $day['heat_index'] === null,
            'factors' => $factors,
        ];
    }

    private function heat(?float $index): array
    {
        $points = $index === null ? 0 : $this->band($this->rules['heat']['bands'], $index);

        return $this->factor('heat', $points, $points > 0 ? ['heat'] : []);
    }

    private function sun(float $hours): array
    {
        $points = $this->band($this->rules['sun']['bands'], $hours);

        return $this->factor('sun', $points, $points > 0 ? ['peak_sun'] : []);
    }

    private function pesticides(array $uses): array
    {
        $rules = $this->rules['pesticides'];
        $points = 0;
        $reasons = [];
        foreach ($uses as $use) {
            $points += $rules['classes'][$use['who_class']] ?? $rules['classes']['unknown'];
            foreach (self::EPI as $item) {
                if (! in_array($item, $use['epi'], true)) {
                    $points += $rules['missing_epi'];
                    $reasons["no_$item"] = true;
                }
            }
            if ($use['reentry_respected'] === false) {
                $points += $rules['reentry_not_respected'];
                $reasons['reentry'] = true;
            }
        }
        if ($uses && ! $reasons) {
            $reasons['product'] = true;
        }

        return $this->factor('pesticides', $points, array_keys($reasons));
    }

    private function symptoms(array $severities): array
    {
        $points = 0;
        foreach ($severities as $severity) {
            $points += $this->rules['symptoms']['severity'][(string) $severity];
        }

        return $this->factor('symptoms', $points, $severities ? ['symptoms'] : []);
    }

    private function factor(string $key, float|int $points, array $reasons): array
    {
        $max = $this->rules[$key]['max'];

        return ['key' => $key, 'points' => min($max, $points), 'max' => $max, 'reasons' => $reasons];
    }

    private function band(array $bands, float $value): int|float
    {
        $points = 0;
        foreach ($bands as $band) {
            if (isset($band['min']) ? $value >= $band['min'] : $value > $band['above']) {
                $points = max($points, $band['points']);
            }
        }

        return $points;
    }
}
