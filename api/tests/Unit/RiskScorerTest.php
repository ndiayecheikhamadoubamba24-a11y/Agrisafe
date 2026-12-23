<?php

namespace Tests\Unit;

use App\Domain\Alerts\AlertPlanner;
use App\Domain\Alerts\WeatherService;
use App\Domain\Privacy\Phone;
use App\Domain\Privacy\Suppression;
use App\Domain\Risk\HeatIndex;
use App\Domain\Risk\RiskScorer;
use App\Domain\Risk\Settings;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class RiskScorerTest extends TestCase
{
    private static function fixtures(string $key): array
    {
        $data = json_decode(file_get_contents(__DIR__.'/../../../shared/risk-fixtures.json'), true);

        return array_map(fn ($case) => [$case], array_column($data[$key], null, 'name'));
    }

    public static function heatCases(): array
    {
        return self::fixtures('heat_index');
    }

    public static function scoreCases(): array
    {
        return self::fixtures('scores');
    }

    #[DataProvider('heatCases')]
    public function test_heat_index(array $case): void
    {
        $this->assertEqualsWithDelta($case['expected_c'], HeatIndex::celsius($case['temp_c'], $case['humidity']), 0.3);
    }

    #[DataProvider('scoreCases')]
    public function test_score(array $case): void
    {
        $result = (new RiskScorer(RiskScorer::defaults()))->score($case['day']);
        $this->assertSame($case['total'], $result['total']);
        $this->assertSame($case['level'], $result['level']);
        $this->assertEquals($case['points'], array_column($result['factors'], 'points'));
        $this->assertSame($case['heat_unknown'] ?? false, $result['heat_unknown']);
    }

    public function test_rules_survive_json_storage(): void
    {
        $rules = json_decode(json_encode(RiskScorer::defaults()), true);
        $this->assertEquals(RiskScorer::defaults(), $rules);
        $this->assertTrue(Settings::sameShape(RiskScorer::defaults(), $rules));
        unset($rules['heat']['bands'][0]['points']);
        $this->assertFalse(Settings::sameShape(RiskScorer::defaults(), $rules));
    }

    public function test_alert_plan(): void
    {
        $rules = AlertPlanner::defaults();
        $red = ['level' => 'red', 'day' => 'today'];
        $this->assertSame([], AlertPlanner::plan(38.9, 31.9, [], 17, $rules));
        $this->assertSame([$red], AlertPlanner::plan(39, 45, [], 6, $rules));
        $this->assertCount(2, AlertPlanner::plan(39, 32, [], 17, $rules), 'semaine inconnue : on prévient');
        $this->assertSame([], AlertPlanner::plan(50, 50, [], 2, $rules), 'aucune alerte en pleine nuit');
        $this->assertSame([], AlertPlanner::plan(null, null, [], 10, $rules));
    }

    public function test_tomorrow_is_announced_only_when_heat_rises(): void
    {
        $rules = AlertPlanner::defaults();
        $evening = fn (float $tomorrow, array $week) => array_column(AlertPlanner::plan(null, $tomorrow, $week, 17, $rules), 'day');
        $this->assertSame([], $evening(34, [34, 33, 35, 34, 34, 33, 34]), 'chaleur habituelle');
        $this->assertSame(['tomorrow'], $evening(37, [34, 34, 34, 34, 34, 34, 34]), '3 °C de plus que la semaine');
        $this->assertSame(['tomorrow'], $evening(39, [38, 38, 38, 38, 38, 38, 38]), 'premier jour de danger');
        $this->assertSame([], $evening(40, [39, 38, 38, 38, 38, 38, 38]), 'danger déjà connu cette semaine');
        $this->assertSame([], $evening(31, [25, 25, 25, 25, 25, 25, 25]), 'sous le seuil');
    }

    public function test_red_alert_is_sent_every_dangerous_day(): void
    {
        $rules = AlertPlanner::defaults();
        $this->assertSame([['level' => 'red', 'day' => 'today']], AlertPlanner::plan(42, 42, array_fill(0, 7, 42.0), 6, $rules));
        $this->assertSame([['level' => 'red', 'day' => 'today']], AlertPlanner::plan(42, 42, array_fill(0, 7, 42.0), 17, $rules));
    }

    public function test_hours_to_avoid(): void
    {
        $rules = AlertPlanner::defaults();
        $this->assertSame([12, 17], AlertPlanner::hoursToAvoid([10 => 33, 11 => 37, 12 => 39, 13 => 38, 16 => 41, 17 => 38], $rules));
        $this->assertSame([11, 16], AlertPlanner::hoursToAvoid([10 => 31, 11 => 32, 15 => 36, 16 => 31], $rules));
        $this->assertSame([null, null], AlertPlanner::hoursToAvoid([12 => 31], $rules));
        $this->assertSame([null, null], AlertPlanner::hoursToAvoid([], $rules));
    }

    public function test_daily_max_ignores_hours_outside_work(): void
    {
        $days = WeatherService::dailyMax(['time' => ['2027-03-01T03:00', '2027-03-01T14:00', '2027-03-01T18:00', '2027-03-01T22:00'],
            'temperature_2m' => [45, 36, 33, 45], 'relative_humidity_2m' => [50, 20, null, 50]], AlertPlanner::defaults());
        $this->assertSame(36, $days['2027-03-01']['max_temperature']);
    }

    public function test_small_groups_are_hidden_and_cannot_be_deduced(): void
    {
        $privacy = new Suppression(5);
        $this->assertSame(['a' => 40, 'b' => null, 'c' => null], $privacy->buckets([
            'a' => ['count' => 40, 'people' => 20], 'b' => ['count' => 9, 'people' => 6], 'c' => ['count' => 12, 'people' => 1]]));
        $this->assertSame(['a' => 40, 'b' => 0], $privacy->buckets([
            'a' => ['count' => 40, 'people' => 20], 'b' => ['count' => 0, 'people' => 0]]));
    }

    public function test_phone_numbers(): void
    {
        $this->assertSame('+221771234567', Phone::normalize('77 123 45 67'));
        $this->assertSame('+221771234567', Phone::normalize('00221 77 123 45 67'));
        $this->assertNull(Phone::normalize('12'));
    }
}
