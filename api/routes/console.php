<?php

use Illuminate\Support\Facades\Schedule;

// Météo et alertes toutes les heures (cahier technique, section 10).
Schedule::command('agrisafe:weather')->hourly()->withoutOverlapping();
Schedule::command('sanctum:prune-expired --hours=24')->daily();
