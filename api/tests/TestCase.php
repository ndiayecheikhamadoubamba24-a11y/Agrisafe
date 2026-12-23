<?php

namespace Tests;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

abstract class TestCase extends BaseTestCase
{
    use RefreshDatabase;

    protected $seeder = DatabaseSeeder::class;

    protected $seed = true;

    protected int $zone;

    private static int $counter = 0;

    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();
        $this->zone = DB::table('risk_zones')->where('name', 'Kolda')->value('id');
    }

    /** @param list<string> $consents */
    protected function user(string $role = 'worker', array $consents = ['collecte', 'sante', 'partage'], array $extra = []): User
    {
        $user = new User;
        $user->setPhoneNumber('+22177'.str_pad((string) ++self::$counter, 7, '0', STR_PAD_LEFT));
        $user->forceFill(['role' => $role, 'zone_id' => $this->zone, ...$extra])->save();
        foreach ($consents as $purpose) {
            $user->recordConsent($purpose, true, 'v1');
        }

        return $user;
    }

    protected function op(string $entity, array $payload, array $extra = []): array
    {
        return ['client_uuid' => (string) Str::uuid(), 'entity' => $entity, 'op' => 'create',
            'client_ts' => now()->toIso8601String(), 'payload' => $payload, ...$extra];
    }

    protected function exposure(array $payload = [], array $extra = []): array
    {
        return $this->op('exposure_report', ['sun_hours' => 5, 'peak_sun_hours' => 3, 'products' => [], ...$payload], $extra);
    }

    protected function push(User $user, array $ops, array $extra = [])
    {
        return $this->actingAs($user, 'sanctum')->postJson('/api/v1/sync/push', ['ops' => $ops, ...$extra]);
    }
}
