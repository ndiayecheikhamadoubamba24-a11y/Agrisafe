<?php

namespace App\Console\Commands;

use App\Domain\Sync\PushService;
use App\Models\Product;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Données FICTIVES pour essayer le tableau de bord. Refusé en production : elles fausseraient le pilote. */
class SeedDemo extends Command
{
    protected $signature = 'agrisafe:demo';

    protected $description = 'Remplit la base locale avec des données fictives (jamais en production)';

    public function handle(PushService $sync): int
    {
        if (! app()->environment('local', 'testing')) {
            $this->error('Refusé : commande réservée au développement.');

            return self::FAILURE;
        }
        config(['queue.default' => 'sync']);
        mt_srand(2027);
        $zones = DB::table('risk_zones')->orderBy('id')->pluck('id')->all();
        $products = [...Product::pluck('id')->take(6)->all(), null];
        $modules = DB::table('training_modules')->pluck('slug')->all();
        $cooperative = DB::table('cooperatives')->where('name', 'Coopérative fictive')->value('id')
            ?? DB::table('cooperatives')->insertGetId(['name' => 'Coopérative fictive', 'zone_id' => $zones[0]]);
        foreach ($zones as $i => $zone) {
            for ($d = -60; $d <= 3; $d++) {
                $heat = 34 + $i + mt_rand(-30, 60) / 10;
                DB::table('heat_days')->insertOrIgnore(['zone_id' => $zone, 'day' => today()->addDays($d)->toDateString(),
                    'max_heat_index' => $heat, 'max_temperature' => $heat - 1, 'fetched_at' => now()]);
            }
        }
        $bar = $this->output->createProgressBar(36);
        for ($i = 0; $i < 36; $i++) {
            $user = new User(['zone_id' => $zones[$i % 3 === 2 ? $i % 2 + 1 : 0], 'crop' => ['rice', 'maize', 'groundnut'][$i % 3]]);
            $user->forceFill(['role' => 'worker', 'name' => 'Fictif '.($i + 1), 'cooperative_id' => $i % 2 ? $cooperative : null])->save();
            foreach (['collecte', 'sante', 'partage'] as $purpose) {
                $user->recordConsent($purpose, true, 'demo');
            }
            $ops = [];
            for ($d = 50 - $i % 12; $d >= 0; $d -= mt_rand(3, 6)) {
                $at = CarbonImmutable::today()->subDays($d)->setTime(8, 0)->toIso8601String();
                $op = fn ($entity, $payload) => ['client_uuid' => (string) Str::uuid(), 'entity' => $entity, 'client_ts' => $at, 'payload' => $payload];
                $peak = mt_rand(0, 10) / 2;
                $epi = array_values(array_filter(['gloves', 'mask', 'long_clothes', 'boots'], fn ($e) => mt_rand(0, 9) < ['gloves' => 5, 'mask' => 3, 'long_clothes' => 7, 'boots' => 6][$e]));
                $ops[] = $op('exposure_report', ['sun_hours' => $peak + 2, 'peak_sun_hours' => $peak, 'products' => mt_rand(0, 2) ? []
                    : [['product_id' => $products[array_rand($products)], 'epi' => $epi, 'reentry_respected' => (bool) mt_rand(0, 2)]]]);
                if (mt_rand(0, 3) === 0) {
                    $ops[] = $op('symptom_report', ['symptom' => ['headache', 'headache', 'dizziness', 'nausea', 'skin', 'eyes'][mt_rand(0, 5)], 'severity' => [1, 1, 1, 2, 2, 3][mt_rand(0, 5)]]);
                }
                if (mt_rand(0, 25) === 0) {
                    $ops[] = $op('incident', ['type' => ['malaise', 'malaise', 'poisoning', 'accident'][mt_rand(0, 3)]]);
                }
            }
            foreach ($modules as $n => $module) {
                if (mt_rand(0, 9) > $n + 2) {
                    $ops[] = ['client_uuid' => (string) Str::uuid(), 'entity' => 'module_progress', 'client_ts' => now()->toIso8601String(), 'payload' => ['module_slug' => $module]];
                }
            }
            $sync->push($user, $ops, now()->toIso8601String());
            $bar->advance();
        }
        $bar->finish();
        $this->newLine();
        $this->warn('Données fictives ajoutées. Ne les présentez jamais comme des résultats de terrain.');

        return self::SUCCESS;
    }
}
