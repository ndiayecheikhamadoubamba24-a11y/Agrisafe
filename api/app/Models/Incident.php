<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Donnée de santé : type et description sont chiffrés en base. */
class Incident extends Model
{
    public const TYPES = ['poisoning', 'malaise', 'accident'];

    public $timestamps = false;

    protected $guarded = ['id'];

    protected $casts = ['type' => 'encrypted', 'description' => 'encrypted', 'occurred_at' => 'immutable_datetime'];
}
