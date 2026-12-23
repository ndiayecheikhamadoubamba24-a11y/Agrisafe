<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class RiskScore extends Model
{
    public $timestamps = false;

    protected $guarded = ['id'];

    // Les facteurs révèlent les symptômes : ils sont chiffrés comme eux.
    protected $casts = ['factors' => 'encrypted:array', 'score_date' => 'immutable_date'];

    public function toApi(): array
    {
        return ['date' => $this->score_date->toDateString(), 'total' => $this->total, 'level' => $this->level,
            'version' => $this->version, ...$this->factors];
    }
}
