<?php

namespace App\Domain\Alerts;

use App\Domain\Risk\HeatIndex;
use App\Domain\Risk\Settings;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/** Récupère la météo Open-Meteo et en tire l'indice de chaleur maximal par zone et par jour. */
final class WeatherService
{
    public function refresh(object $zone): bool
    {
        try {
            $hourly = Http::timeout(15)->retry(3, 1000)->get(config('agrisafe.weather_url'), [
                'latitude' => $zone->lat, 'longitude' => $zone->lng,
                'hourly' => 'temperature_2m,relative_humidity_2m',
                'timezone' => config('app.timezone'),
                // Les 7 jours passés servent aux déclarations synchronisées en retard.
                'past_days' => 7, 'forecast_days' => 4,
            ])->throw()->json('hourly');
            $days = self::dailyMax($hourly, Settings::get('alert_rules')['value']);
            if (! $days) {
                throw new \RuntimeException('réponse météo vide');
            }
        } catch (\Throwable $e) {
            Log::warning('Météo indisponible', ['zone' => $zone->id, 'erreur' => $e->getMessage()]);
            $this->fallback($zone->id);

            return false;
        }

        foreach ($days as $day => $values) {
            DB::table('heat_days')->upsert([
                'zone_id' => $zone->id, 'day' => $day, 'stale' => false, 'fetched_at' => now(), ...$values,
            ], ['zone_id', 'day']);
        }

        return true;
    }

    /** @return array<string, array{max_heat_index: float, max_temperature: float, avoid_from: ?int, avoid_to: ?int}> */
    public static function dailyMax(array $hourly, array $rules): array
    {
        $days = $hours = [];
        foreach ($hourly['time'] as $i => $time) {
            $temperature = $hourly['temperature_2m'][$i] ?? null;
            $humidity = $hourly['relative_humidity_2m'][$i] ?? null;
            $hour = (int) substr($time, 11, 2);
            if ($temperature === null || $humidity === null || $hour < $rules['work_start'] || $hour > $rules['work_end']) {
                continue;
            }
            $day = substr($time, 0, 10);
            $index = round(HeatIndex::celsius($temperature, $humidity), 1);
            $hours[$day][$hour] = $index;
            $days[$day]['max_heat_index'] = max($days[$day]['max_heat_index'] ?? -99, $index);
            $days[$day]['max_temperature'] = max($days[$day]['max_temperature'] ?? -99, $temperature);
        }
        foreach ($hours as $day => $values) {
            [$days[$day]['avoid_from'], $days[$day]['avoid_to']] = AlertPlanner::hoursToAvoid($values, $rules);
        }

        return $days;
    }

    /** Repli prudent : la dernière valeur connue est gardée pour aujourd'hui et demain, marquée « ancienne ». */
    private function fallback(int $zoneId): void
    {
        $today = CarbonImmutable::today();
        // Au-delà de 6 h sans réponse, les prévisions déjà reçues sont elles aussi signalées comme anciennes.
        DB::table('heat_days')->where('zone_id', $zoneId)->where('day', '>=', $today->toDateString())
            ->where('fetched_at', '<', now()->subHours(6))->update(['stale' => true]);
        $last = DB::table('heat_days')->where('zone_id', $zoneId)
            ->where('day', '>=', $today->subDays(7)->toDateString())->orderByDesc('day')->first();
        if (! $last) {
            return;
        }
        foreach ([$today, $today->addDay()] as $day) {
            DB::table('heat_days')->insertOrIgnore([
                'zone_id' => $zoneId, 'day' => $day->toDateString(), 'max_heat_index' => $last->max_heat_index,
                'max_temperature' => $last->max_temperature,
                'avoid_from' => $last->avoid_from, 'avoid_to' => $last->avoid_to, 'stale' => true, 'fetched_at' => $last->fetched_at,
            ]);
        }
    }
}
