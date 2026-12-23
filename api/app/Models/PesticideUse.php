<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PesticideUse extends Model
{
    public const EPI = ['gloves', 'mask', 'long_clothes', 'boots'];

    protected $table = 'report_pesticide_uses';

    public $timestamps = false;

    protected $guarded = ['id'];

    protected $casts = ['epi_gloves' => 'bool', 'epi_mask' => 'bool', 'epi_long_clothes' => 'bool',
        'epi_boots' => 'bool', 'reentry_respected' => 'bool'];

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    /** @return list<string> équipements portés */
    public function epi(): array
    {
        return array_values(array_filter(self::EPI, fn ($item) => $this->{"epi_$item"}));
    }
}
