<?php

namespace Database\Seeders;

use App\Models\Product;
use App\Models\TrainingModule;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/** Données de référence. Peut être relancé sans créer de doublon. Aucune donnée personnelle. */
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        // Chefs-lieux des trois départements ; coordonnées approximatives, à vérifier. Les villages du
        // pilote s'ajoutent dans l'administration.
        foreach ([['Kolda', 12.89, -14.94], ['Vélingara', 13.15, -14.11], ['Médina Yoro Foulah', 13.29, -14.71]] as [$name, $lat, $lng]) {
            DB::insert('INSERT INTO risk_zones (name, location, created_at, updated_at)
                VALUES (?, ST_SetSRID(ST_MakePoint(?, ?), 4326)::geography, now(), now()) ON CONFLICT (name) DO NOTHING', [$name, $lng, $lat]);
        }
        $kolda = DB::table('risk_zones')->where('name', 'Kolda')->value('id');
        if (! DB::table('health_facilities')->exists()) {
            // Téléphone laissé vide : à compléter avec un numéro vérifié sur place.
            DB::table('health_facilities')->insert(['name' => 'Hôpital régional de Kolda', 'zone_id' => $kolda,
                'created_at' => now(), 'updated_at' => now()]);
        }

        // Classes OMS (édition 2019) indicatives : à faire vérifier avant le pilote. Les délais de réentrée
        // restent vides, car ils dépendent de l'étiquette du produit vendu sur place.
        $products = ['Glyphosate' => 'III', 'Paraquat' => 'II', '2,4-D' => 'II', 'Atrazine' => 'III',
            'Chlorpyrifos' => 'II', 'Cyperméthrine' => 'II', 'Deltaméthrine' => 'II', 'Lambda-cyhalothrine' => 'II',
            'Imidaclopride' => 'II', 'Profénofos' => 'II', 'Diméthoate' => 'II', 'Malathion' => 'III',
            'Dichlorvos' => 'Ib', 'Carbofuran' => 'Ib', 'Méthomyl' => 'Ib', 'Mancozèbe' => 'U'];
        foreach ($products as $name => $class) {
            Product::firstOrCreate(['name' => $name], ['active_substance' => $name, 'who_class' => $class,
                'notes' => 'Classe OMS à vérifier. Délai de réentrée : voir l\'étiquette.']);
        }

        $modules = json_decode(file_get_contents(base_path('../shared/modules.json')), true, flags: JSON_THROW_ON_ERROR);
        foreach ($modules as $position => $module) {
            TrainingModule::firstOrCreate(['slug' => $module['slug']], [...$module, 'position' => $position + 1]);
        }
    }
}
