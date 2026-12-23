<?php

namespace App\Models;

use App\Domain\Privacy\Phone;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens;

    public const ROLES = ['worker', 'producer', 'facilitator', 'cooperative', 'institution', 'admin'];

    public const FIELD_ROLES = ['worker', 'producer', 'facilitator'];

    public const LANGS = ['fr', 'wo', 'ff', 'mnk'];

    // Le rôle et la coopérative ne sont jamais remplis depuis une requête publique.
    protected $fillable = ['uuid', 'name', 'lang', 'crop', 'zone_id', 'push_token'];

    protected $hidden = ['phone', 'phone_hash', 'push_token'];

    protected $casts = ['name' => 'encrypted', 'phone' => 'encrypted'];

    protected static function booted(): void
    {
        static::creating(fn (User $user) => $user->uuid ??= (string) Str::uuid());
    }

    public function setPhoneNumber(string $e164): void
    {
        $this->phone = $e164;
        $this->phone_hash = Phone::hash($e164);
    }

    /** @return list<string> finalités actuellement acceptées */
    public function activeConsents(): array
    {
        return DB::table('current_consents')->where('user_id', $this->id)->where('granted', true)
            ->pluck('purpose')->all();
    }

    public function recordConsent(string $purpose, bool $granted, string $version, ?int $recordedBy = null): void
    {
        DB::table('consents')->insert([
            'user_id' => $this->id, 'purpose' => $purpose, 'granted' => $granted, 'version' => $version,
            'recorded_by' => $recordedBy, 'granted_at' => now(),
        ]);
    }
}
