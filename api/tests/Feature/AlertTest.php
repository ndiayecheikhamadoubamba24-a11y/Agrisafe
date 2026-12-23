<?php

namespace Tests\Feature;

use App\Domain\Alerts\AlertPlanner;
use App\Domain\Alerts\AlertService;
use App\Domain\Risk\Settings;
use App\Jobs\SendAlertPush;
use App\Jobs\SendAlertSms;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

class AlertTest extends TestCase
{
    private function weather(float $temperature): array
    {
        $time = $t = $h = [];
        foreach (range(-7, 3) as $day) {
            foreach (range(0, 23) as $hour) {
                $time[] = today()->addDays($day)->setTime($hour, 0)->format('Y-m-d\TH:i');
                $t[] = $hour === 14 ? $temperature : 25;
                $h[] = 20;
            }
        }

        return ['hourly' => ['time' => $time, 'temperature_2m' => $t, 'relative_humidity_2m' => $h]];
    }

    private function heat(string $day, float $index): void
    {
        DB::table('heat_days')->insert(['zone_id' => $this->zone, 'day' => $day, 'max_heat_index' => $index,
            'max_temperature' => $index, 'fetched_at' => now()]);
    }

    public function test_hourly_command_creates_each_alert_once(): void
    {
        Queue::fake();
        Http::fake(['api.open-meteo.com/*' => Http::response($this->weather(42))]);
        $this->travelTo(today()->setTime(16, 5));
        $this->artisan('agrisafe:weather')->assertSuccessful();
        $this->artisan('agrisafe:weather')->assertSuccessful();
        // 3 zones, rouge aujourd'hui. Pas d'annonce pour demain : la chaleur est la même depuis hier.
        $this->assertDatabaseCount('alerts', 3);
        $this->assertDatabaseHas('alerts', ['level' => 'red', 'avoid_from' => 14, 'avoid_to' => 15]);
        Queue::assertPushed(SendAlertPush::class, 3);
    }

    public function test_weather_failure_keeps_last_value_marked_stale(): void
    {
        Queue::fake();
        Http::fake(['*' => Http::response(null, 500)]);
        $this->travelTo(today()->setTime(8, 0));
        $this->heat(today()->subDay()->toDateString(), 41);
        $this->artisan('agrisafe:weather')->assertFailed();
        $this->assertDatabaseHas('heat_days', ['zone_id' => $this->zone, 'day' => today()->toDateString(), 'stale' => true]);
        $this->assertDatabaseHas('alerts', ['zone_id' => $this->zone, 'level' => 'red', 'stale' => true]);
    }

    public function test_push_then_sms_only_for_unreached_phones(): void
    {
        Queue::fake([SendAlertSms::class]);
        config(['agrisafe.sms' => ['provider' => 'http', 'url' => 'https://sms.example/send', 'key' => 'k', 'sender' => 'AgriSafe']]);
        Http::fake(['exp.host/*' => Http::response(['data' => [['status' => 'ok'], ['status' => 'ok']]]),
            'sms.example/*' => Http::response([], 200)]);
        $this->travelTo(today()->setTime(7, 0));
        $reached = $this->user(extra: ['push_token' => 'ExponentPushToken[a]']);
        $this->user(extra: ['push_token' => 'ExponentPushToken[b]']);
        $this->user(); // sans jeton push
        $this->user('institution');

        $alert = app(AlertService::class)->create($this->zone, 'red', CarbonImmutable::today(), 41);
        Queue::assertPushed(SendAlertSms::class, fn ($job) => $job->delay->diffInMinutes(now(), true) >= 14);
        $this->assertDatabaseCount('alert_deliveries', 2);
        $this->actingAs($reached, 'sanctum')->getJson('/api/v1/alerts')->assertJsonCount(1, 'data');

        foreach ([1, 2] as $retry) {
            app()->call([new SendAlertSms($alert->id), 'handle']);
        }
        $this->assertSame(2, DB::table('alert_deliveries')->where('channel', 'sms')->where('status', 'sent')->count());
        Http::assertSentCount(3); // 1 appel push groupé + 2 SMS, malgré la reprise
    }

    public function test_two_alerts_per_day_at_most(): void
    {
        Queue::fake([SendAlertSms::class]);
        Http::fake(['exp.host/*' => Http::response(['data' => [['status' => 'ok']]])]);
        $user = $this->user(extra: ['push_token' => 'ExponentPushToken[a]']);
        foreach ([0, 1, 2] as $days) {
            app(AlertService::class)->create($this->zone, 'orange', CarbonImmutable::today()->addDays($days), 35);
        }
        $this->assertSame(2, DB::table('alert_deliveries')->where('user_id', $user->id)->count());
    }

    public function test_sms_text_fits_one_message(): void
    {
        foreach (['red', 'orange'] as $level) {
            foreach (["alerts.$level.sms", "alerts.$level.sms_hours"] as $key) {
                $text = __($key, ['from' => 10, 'to' => 18]);
                $this->assertLessThanOrEqual(160, strlen($text));
                $this->assertSame(strlen($text), mb_strlen($text), 'pas d\'accent : sinon le SMS coûte double');
                $this->assertStringNotContainsString(':from', $text);
            }
        }
    }

    public function test_phone_receives_level_and_hours_for_daily_advice(): void
    {
        Queue::fake();
        Http::fake(['api.open-meteo.com/*' => Http::response($this->weather(36))]);
        $this->artisan('agrisafe:weather')->assertSuccessful();
        $forecast = $this->actingAs($this->user(), 'sanctum')->getJson('/api/v1/sync/pull')->assertOk()->json('forecast');
        $today = collect($forecast)->firstWhere('day', today()->toDateString());
        $this->assertSame(['orange', false, 14, 15], [$today['level'], $today['rising'], $today['avoid_from'], $today['avoid_to']]);
    }

    public function test_rules_saved_before_an_update_get_the_new_default(): void
    {
        $old = array_diff_key(AlertPlanner::defaults(), ['jump' => 0]);
        Settings::put('alert_rules', ['orange' => 35] + $old, null);
        $this->assertSame([35, 3], [Settings::get('alert_rules')['value']['orange'], Settings::get('alert_rules')['value']['jump']]);
    }
}
