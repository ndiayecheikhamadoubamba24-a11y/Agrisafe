<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class TrainingModule extends Model
{
    protected $guarded = ['id'];

    protected $casts = ['slides' => 'array', 'active' => 'bool'];

    public function audios(): HasMany
    {
        return $this->hasMany(ModuleAudio::class, 'module_id');
    }

    public function toApi(): array
    {
        return ['id' => $this->id, 'slug' => $this->slug, 'position' => $this->position, 'title' => $this->title,
            'icon' => $this->icon, 'slides' => $this->slides, 'active' => $this->active,
            'audios' => $this->audios->map(fn ($a) => ['lang' => $a->lang, 'size_bytes' => $a->size_bytes,
                'url' => route('training.audio', $a->id), 'updated_at' => $a->updated_at->toIso8601String()])->all()];
    }
}
