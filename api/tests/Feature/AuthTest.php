<?php

namespace Tests\Feature;

use App\Domain\Auth\OtpService;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class AuthTest extends TestCase
{
    public function test_login_creates_a_worker_and_code_works_once(): void
    {
        $code = $this->postJson('/api/v1/auth/otp/request', ['phone' => '77 123 45 67'])->assertOk()->json('debug_code');
        $body = ['phone' => '+221771234567', 'code' => $code, 'role' => 'admin'];
        $token = $this->postJson('/api/v1/auth/otp/verify', $body)->assertOk()->assertJsonPath('user.role', 'worker')->json('token');
        $this->postJson('/api/v1/auth/otp/verify', $body)->assertStatus(422);
        $this->withToken($token)->getJson('/api/v1/me')->assertOk()->assertJsonPath('consents', []);

        $raw = DB::table('users')->first();
        $this->assertStringNotContainsString('771234567', $raw->phone.$raw->phone_hash);
        $this->assertSame('+221771234567', User::first()->phone);
    }

    public function test_code_is_blocked_after_five_errors_and_expires(): void
    {
        $otp = app(OtpService::class);
        $code = $otp->issue('+221770000001');
        $wrong = $code === '111111' ? '222222' : '111111';
        for ($i = 0; $i < 5; $i++) {
            $this->assertFalse($otp->verify('+221770000001', $wrong));
        }
        $this->assertFalse($otp->verify('+221770000001', $code));

        $code = $otp->issue('+221770000001');
        $this->travel(301)->seconds();
        $this->assertFalse($otp->verify('+221770000001', $code));
    }

    public function test_code_requests_are_limited_per_number(): void
    {
        for ($i = 0; $i < 3; $i++) {
            $this->postJson('/api/v1/auth/otp/request', ['phone' => '771112233'])->assertOk();
        }
        $this->postJson('/api/v1/auth/otp/request', ['phone' => '+221771112233'])->assertStatus(429);
    }

    public function test_code_is_never_returned_in_production(): void
    {
        $this->app['env'] = 'production';
        $this->postJson('/api/v1/auth/otp/request', ['phone' => '771112244'])->assertOk()->assertJsonMissingPath('debug_code');
    }

    public function test_private_routes_need_a_token(): void
    {
        foreach (['me', 'sync/pull', 'dashboard/summary', 'admin/users'] as $route) {
            $this->getJson("/api/v1/$route")->assertStatus(401);
        }
    }

    public function test_account_deletion_removes_every_record(): void
    {
        $user = $this->user();
        $this->push($user, [$this->exposure(), $this->op('symptom_report', ['symptom' => 'nausea', 'severity' => 2])])->assertOk();
        $this->deleteJson('/api/v1/me')->assertNoContent();
        foreach (['users', 'consents', 'exposure_reports', 'symptom_reports', 'risk_scores'] as $table) {
            $this->assertDatabaseCount($table, 0);
        }
    }
}
