<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ExposureReport extends Model
{
    public $timestamps = false;

    protected $guarded = ['id'];

    protected $casts = ['work_date' => 'immutable_date', 'client_ts' => 'immutable_datetime', 'clock_skew' => 'bool'];

    public function uses(): HasMany
    {
        return $this->hasMany(PesticideUse::class, 'report_id');
    }
}
