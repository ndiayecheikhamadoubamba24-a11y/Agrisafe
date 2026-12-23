<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Heures de forte chaleur du jour, pour dire au travailleur quand s'arrêter. Vide si la journée est sans forte chaleur. */
return new class extends Migration
{
    public function up(): void
    {
        foreach (['heat_days', 'alerts'] as $name) {
            Schema::table($name, function (Blueprint $table) {
                $table->smallInteger('avoid_from')->nullable();
                $table->smallInteger('avoid_to')->nullable();
            });
        }
    }

    public function down(): void
    {
        foreach (['heat_days', 'alerts'] as $name) {
            Schema::table($name, fn (Blueprint $table) => $table->dropColumn(['avoid_from', 'avoid_to']));
        }
    }
};
