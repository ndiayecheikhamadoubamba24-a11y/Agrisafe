<?php

namespace App\Console\Commands;

use App\Domain\Alerts\AlertService;
use App\Domain\Alerts\WeatherService;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class RefreshWeather extends Command
{
    protected $signature = 'agrisafe:weather';

    protected $description = 'Récupère la météo de chaque zone et crée les alertes chaleur';

    public function handle(WeatherService $weather, AlertService $alerts): int
    {
        $failed = 0;
        $zones = DB::table('risk_zones')->where('active', true)
            ->selectRaw('id, name, ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng')->get();
        foreach ($zones as $zone) {
            $ok = $weather->refresh($zone);
            $failed += $ok ? 0 : 1;
            $created = $alerts->planFor($zone->id, CarbonImmutable::now());
            $this->line("$zone->name : ".($ok ? 'météo à jour' : 'météo indisponible')." ; $created alerte(s) créée(s)");
        }

        return $failed ? self::FAILURE : self::SUCCESS;
    }
}
