<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ModuleAudio extends Model
{
    protected $table = 'module_audios';

    protected $guarded = ['id'];

    // Un nouvel audio doit faire redescendre le module vers les téléphones.
    protected $touches = ['module'];

    public function module()
    {
        return $this->belongsTo(TrainingModule::class, 'module_id');
    }
}
