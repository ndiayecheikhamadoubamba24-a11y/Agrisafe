<?php

namespace App\Domain\Alerts;

use App\Domain\Risk\Settings;
use App\Jobs\SendAlertPush;
use App\Models\Alert;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

final class AlertService
{
    /** @return int nombre d'alertes créées */
    public function planFor(int $zoneId, CarbonImmutable $now): int
    {
        $rules = Settings::get('alert_rules')['value'];
        $today = $now->startOfDay();
        $heat = DB::table('heat_days')->where('zone_id', $zoneId)
            ->whereIn('day', [$today->toDateString(), $today->addDay()->toDateString()])->get()->keyBy('day');
        $value = fn (CarbonImmutable $day) => ($row = $heat->get($day->toDateString())) ? (float) $row->max_heat_index : null;

        $created = 0;
        foreach (AlertPlanner::plan($value($today), $value($today->addDay()), $now->hour, $rules) as $plan) {
            $day = $plan['day'] === 'today' ? $today : $today->addDay();
            $row = $heat->get($day->toDateString());
            $alert = $this->create($zoneId, $plan['level'], $day, (float) $row->max_heat_index, $row->stale);
            $created += $alert ? 1 : 0;
        }

        return $created;
    }

    /** Une seule alerte par zone, niveau et jour ; renvoie null si elle existe déjà. */
    public function create(int $zoneId, string $level, CarbonImmutable $day, ?float $heatIndex, bool $stale = false): ?Alert
    {
        $rules = Settings::get('alert_rules')['value'];
        $alert = Alert::firstOrCreate(
            ['zone_id' => $zoneId, 'type' => 'heat', 'level' => $level, 'alert_date' => $day->toDateString()],
            [
                'heat_index' => $heatIndex, 'stale' => $stale,
                'valid_from' => $day->setTime($rules['work_start'], 0), 'valid_to' => $day->setTime($rules['work_end'], 0),
                'message_key' => "alert.heat.$level",
            ],
        );
        if (! $alert->wasRecentlyCreated) {
            return null;
        }
        SendAlertPush::dispatch($alert->id);

        return $alert;
    }
}
