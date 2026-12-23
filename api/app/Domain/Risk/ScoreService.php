<?php

namespace App\Domain\Risk;

use App\Models\ExposureReport;
use App\Models\RiskScore;
use App\Models\SymptomReport;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/** Rassemble les données d'une journée, calcule le score et l'enregistre. */
final class ScoreService
{
    public function compute(User $user, CarbonImmutable $day): RiskScore
    {
        $rules = Settings::get('risk_rules');
        $consents = $user->activeConsents();
        $reports = in_array('collecte', $consents, true)
            ? ExposureReport::with('uses.product')->where('user_id', $user->id)
                ->whereDate('work_date', $day->toDateString())->get()
            : collect();
        // Fenêtre de 7 jours, journée du score comprise.
        $symptoms = in_array('sante', $consents, true)
            ? SymptomReport::where('user_id', $user->id)
                ->where('reported_at', '>=', $day->subDays(6)->startOfDay())
                ->where('reported_at', '<=', $day->endOfDay())->get()
            : collect();
        $heat = self::heatFor($user->zone_id, $day);

        $result = (new RiskScorer($rules['value']))->score([
            'heat_index' => $heat ? (float) $heat->max_heat_index : null,
            'peak_sun_hours' => min(5, (float) $reports->sum('peak_sun_hours')), // 11 h à 16 h : 5 h au plus
            'uses' => $reports->flatMap->uses->map(fn ($use) => [
                'who_class' => $use->product->who_class ?? 'unknown',
                'epi' => $use->epi(),
                'reentry_respected' => $use->reentry_respected,
            ])->values()->all(),
            'symptom_severities' => $symptoms->map(fn ($s) => (int) $s->severity)->values()->all(),
        ]);

        return RiskScore::updateOrCreate(
            ['user_id' => $user->id, 'score_date' => $day->toDateString()],
            [
                'total' => $result['total'], 'level' => $result['level'],
                'factors' => [
                    'items' => $result['factors'],
                    'severe_symptom' => $result['severe_symptom'],
                    'heat_unknown' => $result['heat_unknown'],
                    'heat_index' => $heat ? (float) $heat->max_heat_index : null,
                    'heat_stale' => (bool) ($heat->stale ?? false),
                ],
                'version' => 'rules-1.'.$rules['version'], 'computed_at' => now(),
            ],
        );
    }

    /** Valeur du jour, sinon dernière valeur connue (7 jours au plus) signalée comme ancienne. */
    public static function heatFor(?int $zoneId, CarbonImmutable $day): ?object
    {
        $row = DB::table('heat_days')->where('zone_id', $zoneId)
            ->where('day', '<=', $day->toDateString())->where('day', '>=', $day->subDays(7)->toDateString())
            ->orderByDesc('day')->first();
        if ($row && $row->day !== $day->toDateString()) {
            $row->stale = true;
        }

        return $row;
    }
}
