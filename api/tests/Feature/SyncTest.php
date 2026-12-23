<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\SymptomReport;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class SyncTest extends TestCase
{
    public function test_same_batch_twice_creates_no_duplicate(): void
    {
        $user = $this->user();
        $ops = [
            $this->exposure(['products' => [['product_id' => Product::first()->id, 'epi' => ['gloves']]],
                'location' => ['lat' => 12.9, 'lng' => -14.9]]),
            $this->op('symptom_report', ['symptom' => 'headache', 'severity' => 1]),
            $this->op('treatment', ['treated_at' => now()->toIso8601String(), 'product_id' => null]),
            $this->op('incident', ['type' => 'malaise']),
        ];
        foreach ([1, 2] as $time) {
            $this->push($user, $ops)->assertOk()->assertJsonCount(4, 'accepted')->assertJsonCount(0, 'rejected');
        }
        foreach (['exposure_reports', 'report_pesticide_uses', 'symptom_reports', 'treatments', 'incidents'] as $table) {
            $this->assertDatabaseCount($table, 1);
        }
        $this->assertDatabaseHas('treatments', ['reentry_hours' => 48]);
    }

    public function test_bad_operation_does_not_block_the_others(): void
    {
        $bad = $this->exposure(['sun_hours' => 30]);
        $good = $this->exposure();
        $this->push($this->user(), [$bad, $good])->assertOk()
            ->assertJsonPath('accepted', [$good['client_uuid']])->assertJsonPath('rejected.0.code', 'invalid');
    }

    public function test_consents_are_required_and_can_come_in_the_same_batch(): void
    {
        $user = $this->user(consents: []);
        $symptom = $this->op('symptom_report', ['symptom' => 'eyes', 'severity' => 1]);
        $this->push($user, [$symptom])->assertJsonPath('rejected.0.code', 'consent_required');
        $consent = fn (bool $granted) => $this->op('consent', ['purpose' => 'sante', 'granted' => $granted, 'version' => 'v1']);
        $this->push($user, [$consent(true), $symptom])->assertJsonCount(2, 'accepted');
        $this->push($user, [$consent(false), $this->op('symptom_report', ['symptom' => 'eyes', 'severity' => 1])])
            ->assertJsonPath('rejected.0.code', 'consent_required');
        $this->assertDatabaseCount('consents', 2);
    }

    public function test_gzip_batch_and_invalid_gzip(): void
    {
        $user = $this->user();
        $send = fn (string $body) => $this->actingAs($user, 'sanctum')->call('POST', '/api/v1/sync/push', [], [], [],
            ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json', 'HTTP_CONTENT_ENCODING' => 'gzip'], $body);
        $send(gzencode(json_encode(['ops' => [$this->exposure()]])))->assertOk()->assertJsonCount(1, 'accepted');
        $send('pas du gzip')->assertStatus(400);
        $send(gzencode(json_encode(['ops' => [], 'x' => str_repeat('a', 3_000_000)])))->assertStatus(400);
    }

    public function test_batch_is_limited_to_fifty(): void
    {
        $this->push($this->user(), array_map(fn () => $this->exposure(), range(1, 51)))->assertStatus(422);
    }

    public function test_clock_skew_compares_sending_time_not_report_age(): void
    {
        $user = $this->user();
        $old = $this->exposure(extra: ['client_ts' => now()->subDays(3)->toIso8601String()]);
        $this->push($user, [$old], ['sent_at' => now()->toIso8601String()])->assertJsonCount(1, 'accepted');
        $this->assertDatabaseHas('exposure_reports', ['client_uuid' => $old['client_uuid'], 'clock_skew' => false]);
        $late = $this->exposure();
        $this->push($user, [$late], ['sent_at' => now()->subDays(2)->toIso8601String()]);
        $this->assertDatabaseHas('exposure_reports', ['client_uuid' => $late['client_uuid'], 'clock_skew' => true]);
    }

    public function test_symptoms_are_encrypted_in_database(): void
    {
        $this->push($this->user(), [$this->op('symptom_report', ['symptom' => 'nausea', 'severity' => 3])])->assertOk();
        $raw = DB::table('symptom_reports')->first();
        $this->assertStringNotContainsString('nausea', $raw->symptom);
        $this->assertNotSame('3', $raw->severity);
        $this->assertSame('nausea', SymptomReport::first()->symptom);
    }

    public function test_score_is_computed_and_severe_symptom_is_red(): void
    {
        DB::table('heat_days')->insert(['zone_id' => $this->zone, 'day' => today()->toDateString(),
            'max_heat_index' => 40, 'max_temperature' => 38, 'fetched_at' => now()]);
        $user = $this->user();
        $this->push($user, [$this->exposure()]);
        $this->getJson('/api/v1/score/today')->assertJsonPath('total', 40)->assertJsonPath('level', 'orange')
            ->assertJsonPath('version', 'rules-1.1');
        $this->push($user, [$this->op('symptom_report', ['symptom' => 'dizziness', 'severity' => 3])]);
        $this->getJson('/api/v1/score/today')->assertJsonPath('level', 'red')->assertJsonPath('severe_symptom', true);
    }

    public function test_facilitator_only_writes_for_own_group(): void
    {
        $facilitator = $this->user('facilitator');
        $worker = $this->op('assisted_worker', ['name' => 'Awa', 'crop' => 'rice', 'consent_version' => 'v1',
            'consents' => ['collecte' => true, 'sante' => false, 'partage' => true]]);
        $uuid = $worker['client_uuid'];
        $this->push($facilitator, [$worker, $this->exposure(extra: ['subject_uuid' => $uuid]),
            $this->op('symptom_report', ['symptom' => 'skin', 'severity' => 1], ['subject_uuid' => $uuid])])
            ->assertJsonCount(2, 'accepted')->assertJsonPath('rejected.0.code', 'consent_required');
        $this->getJson('/api/v1/sync/pull')->assertJsonPath('group.0.name', 'Awa');

        $other = $this->user('facilitator');
        $this->push($other, [$this->exposure(extra: ['subject_uuid' => $uuid])])->assertJsonPath('rejected.0.code', 'forbidden');
        $this->push($other, [$worker])->assertJsonPath('rejected.0.code', 'conflict');
        $this->push($this->user(), [$this->op('assisted_worker', $worker['payload'])])->assertJsonPath('rejected.0.code', 'forbidden');
    }

    public function test_nobody_can_reuse_another_uuid_or_raise_own_role(): void
    {
        $op = $this->exposure();
        $this->push($this->user(), [$op])->assertJsonCount(1, 'accepted');
        $user = $this->user();
        $this->push($user, [$op])->assertJsonPath('rejected.0.code', 'conflict');
        $this->push($user, [$this->op('profile', ['role' => 'admin'])])->assertJsonPath('rejected.0.code', 'invalid');
        $this->push($user, [$this->op('profile', ['role' => 'producer', 'crop' => 'maize'])])->assertJsonCount(1, 'accepted');
        $this->assertSame('producer', $user->fresh()->role);
    }

    public function test_pull_returns_only_changes_after_cursor(): void
    {
        $user = $this->user();
        $first = $this->actingAs($user, 'sanctum')->getJson('/api/v1/sync/pull')->assertOk()->assertJsonCount(5, 'modules')->json();
        $this->assertNotEmpty($first['products']);
        $this->travel(1)->minutes();
        $cursor = now()->toIso8601ZuluString();
        $this->getJson("/api/v1/sync/pull?cursor=$cursor")->assertJsonCount(0, 'modules')->assertJsonCount(0, 'products');
        $this->travel(1)->minutes();
        Product::first()->update(['active' => false]);
        $this->getJson("/api/v1/sync/pull?cursor=$cursor")->assertJsonCount(1, 'products')->assertJsonPath('products.0.active', false);
    }

    public function test_invalid_operation_format_is_refused(): void
    {
        $this->push($this->user(), [['client_uuid' => 'x', 'entity' => 'users', 'op' => 'delete', 'client_ts' => 'hier', 'payload' => []]])
            ->assertStatus(422);
        $this->assertTrue(Str::isUuid($this->user()->uuid));
    }
}
