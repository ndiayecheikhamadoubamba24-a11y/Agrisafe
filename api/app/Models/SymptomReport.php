<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Donnée de santé : symptôme et gravité sont chiffrés en base. */
class SymptomReport extends Model
{
    public const SYMPTOMS = ['headache', 'dizziness', 'nausea', 'skin', 'eyes'];

    public $timestamps = false;

    protected $guarded = ['id'];

    protected $casts = ['symptom' => 'encrypted', 'severity' => 'encrypted', 'reported_at' => 'immutable_datetime'];
}
