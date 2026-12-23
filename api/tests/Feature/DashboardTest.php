<?php

namespace Tests\Feature;

use App\Domain\Risk\RiskScorer;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class DashboardTest extends TestCase
{
    private function get_(string $path, string $role = 'institution', array $extra = [])
    {
        return $this->actingAs($this->user($role, [], $extra), 'sanctum')->getJson("/api/v1/$path");
    }

    private function declarations(int $people, array $extra = [], array $consents = ['collecte', 'sante', 'partage']): void
    {
        for ($i = 0; $i < $people; $i++) {
            $this->push($this->user('worker', $consents, $extra), [
                $this->exposure(['products' => [['product_id' => null, 'epi' => ['gloves'], 'reentry_respected' => true]]]),
                $this->op('symptom_report', ['symptom' => 'headache', 'severity' => 1])])->assertOk();
        }
    }

    public function test_roles(): void
    {
        foreach (['worker', 'producer', 'facilitator'] as $role) {
            $this->get_('dashboard/summary', $role)->assertForbidden();
        }
        foreach (['institution', 'cooperative', 'worker'] as $role) {
            $this->get_('admin/users', $role)->assertForbidden();
        }
        $this->get_('dashboard/summary', 'cooperative')->assertForbidden(); // compte sans coopérative
        $this->get_('admin/users', 'admin')->assertOk();
        $this->assertDatabaseHas('access_logs', ['action' => 'users.list']);
    }

    public function test_nothing_is_shown_under_five_people(): void
    {
        $one = $this->user();
        for ($i = 0; $i < 8; $i++) {
            $this->push($one, [$this->exposure()]); // 8 déclarations, une seule personne
        }
        $this->declarations(3);
        $this->get_('dashboard/summary')->assertOk()->assertJsonPath('reports', null)->assertJsonPath('levels.green', null);
        $this->get_('dashboard/map')->assertJsonPath('cells.0.insufficient', true)->assertJsonMissingPath('cells.0.reports');
        $this->get_('dashboard/health')->assertJsonPath('symptoms.headache', null);
        $this->declarations(1);
        $this->get_('dashboard/summary')->assertJsonPath('reports', 12)->assertJsonPath('active_users', 5);
        $this->get_('dashboard/map')->assertJsonPath('cells.0.reports', 12);
        $this->get_('dashboard/chemicals')->assertJsonPath('uses', null);
    }

    public function test_people_who_refused_sharing_are_never_counted(): void
    {
        $this->declarations(5);
        $this->declarations(3, consents: ['collecte', 'sante']);
        $this->get_('dashboard/summary')->assertJsonPath('reports', 5);
        $this->get_('dashboard/chemicals')->assertJsonPath('epi.gloves', 100)->assertJsonPath('epi.mask', 0);
    }

    public function test_cooperative_sees_only_its_members(): void
    {
        [$a, $b] = array_map(fn ($name) => DB::table('cooperatives')->insertGetId(['name' => $name]), ['A', 'B']);
        $this->declarations(5, ['cooperative_id' => $a]);
        $this->declarations(6, ['cooperative_id' => $b]);
        $this->get_('dashboard/summary', 'cooperative', ['cooperative_id' => $a])->assertJsonPath('reports', 5);
        $this->get_('dashboard/summary')->assertJsonPath('reports', 11);
    }

    public function test_crossing_filters_is_refused(): void
    {
        $this->get_("dashboard/summary?zone_id=$this->zone&crop=rice")->assertStatus(422);
        $this->get_('dashboard/summary?crop=rice')->assertOk();
    }

    public function test_exports_contain_no_identity(): void
    {
        $this->declarations(5);
        $csv = $this->get_('dashboard/export')->assertOk()->streamedContent();
        $this->assertStringContainsString('Kolda;5;', $csv);
        $this->assertStringContainsString(now()->startOfWeek()->toDateString(), $csv);
        $this->assertStringNotContainsString('+221', $csv);
        $pdf = $this->get_('dashboard/export?format=pdf')->assertOk()->getContent();
        $this->assertStringStartsWith('%PDF', $pdf);
        $this->get_('dashboard/training')->assertJsonPath('users', 5);
    }

    public function test_admin_changes_rules_and_content(): void
    {
        Storage::fake('local');
        $admin = $this->actingAs($this->user('admin'), 'sanctum');
        $rules = RiskScorer::defaults();
        $rules['levels']['orange'] = 10;
        $admin->putJson('/api/v1/admin/settings/risk_rules', ['value' => $rules])->assertOk()->assertJsonPath('version', 2);
        $admin->putJson('/api/v1/admin/settings/risk_rules', ['value' => ['levels' => []]])->assertStatus(422);
        $module = DB::table('training_modules')->value('id');
        $admin->post("/api/v1/admin/modules/$module/audio", ['lang' => 'wo',
            'audio' => UploadedFile::fake()->create('a.mp3', 100, 'audio/mpeg')], ['Accept' => 'application/json'])
            ->assertOk()->assertJsonPath('audios.0.lang', 'wo');
        $admin->postJson('/api/v1/admin/products', ['name' => 'Test', 'who_class' => 'II'])->assertOk();
        $admin->postJson('/api/v1/admin/zones', ['name' => 'Village test', 'lat' => 12.8, 'lng' => -14.8])->assertOk()->assertJsonCount(4, 'zones');
        $admin->postJson('/api/v1/admin/users', ['phone' => '781234567', 'role' => 'facilitator', 'zone_id' => $this->zone])
            ->assertOk()->assertJsonPath('phone', '+221•••••67');
        $this->push($this->user(), [$this->exposure()]);
        $this->getJson('/api/v1/score/today')->assertJsonPath('level', 'orange')->assertJsonPath('version', 'rules-1.2');
    }
}
