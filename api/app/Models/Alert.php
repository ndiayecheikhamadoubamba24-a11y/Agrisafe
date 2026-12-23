<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Alert extends Model
{
    protected $guarded = ['id'];

    protected $casts = ['valid_from' => 'immutable_datetime', 'valid_to' => 'immutable_datetime',
        'alert_date' => 'immutable_date:Y-m-d', 'heat_index' => 'float', 'stale' => 'bool'];

    public function toApi(): array
    {
        return ['id' => $this->id, 'zone_id' => $this->zone_id, 'type' => $this->type, 'level' => $this->level,
            'date' => $this->alert_date->toDateString(), 'heat_index' => $this->heat_index, 'stale' => $this->stale,
            'avoid_from' => $this->avoid_from, 'avoid_to' => $this->avoid_to,
            'valid_from' => $this->valid_from->toIso8601String(), 'valid_to' => $this->valid_to->toIso8601String(),
            'message_key' => $this->message_key];
    }
}
