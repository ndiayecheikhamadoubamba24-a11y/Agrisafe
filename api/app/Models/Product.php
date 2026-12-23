<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Product extends Model
{
    protected $table = 'pesticide_products';

    protected $guarded = ['id'];

    protected $casts = ['active' => 'bool'];
}
