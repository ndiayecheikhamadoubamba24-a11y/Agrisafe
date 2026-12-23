<?php

namespace App\Domain\Sync;

use App\Domain\Alerts\AlertPlanner;
use App\Domain\Risk\ScoreService;
use App\Domain\Risk\Settings;
use App\Models\Alert;
use App\Models\Product;
use App\Models\TrainingModule;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/** Renvoie ce qui a changé depuis le curseur, plus un petit état courant (score, prévisions, règles). */
final class PullService
{
    public function __construct(private readonly ScoreService $scores) {}

    public function pull(User $user, ?CarbonImmutable $cursor): array
    {
        // Marge de 5 s : une écriture commencée avant cette lecture mais validée après ne sera pas perdue.
        $next = CarbonImmutable::now()->subSeconds(5);
        $today = CarbonImmutable::today();
        $changed = fn ($query) => $query->when($cursor, fn ($q) => $q->where('updated_at', '>=', $cursor));

        $alerts = $changed(Alert::where('zone_id', $user->zone_id)->where('valid_to', '>=', now()->subDays(7)))
            ->orderByDesc('valid_from')->limit(30)->get();
        self::markReceived($user, $alerts->pluck('id')->all());

        return [
            'cursor' => $next->toIso8601ZuluString(),
            'profile' => $this->profile($user),
            'score' => $this->scores->compute($user, $today)->toApi(),
            'risk_rules' => Settings::get('risk_rules'),
            'alert_rules' => Settings::get('alert_rules'),
            'forecast' => $this->forecast($user->zone_id, $today),
            'alerts' => $alerts->map->toApi()->all(),
            'products' => $changed(Product::query())->orderBy('id')->get()->map(fn ($p) => [
                'id' => $p->id, 'name' => $p->name, 'active_substance' => $p->active_substance,
                'who_class' => $p->who_class, 'reentry_hours' => $p->reentry_hours, 'active' => $p->active])->all(),
            'modules' => $changed(TrainingModule::with('audios'))->orderBy('position')->get()->map->toApi()->all(),
            'completed_modules' => DB::table('module_progress')->join('training_modules as m', 'm.id', 'module_id')
                ->where('user_id', $user->id)->pluck('m.slug')->all(),
            'zones' => DB::table('risk_zones')->where('active', true)->orderBy('name')->get(['id', 'name'])->all(),
            'facilities' => DB::table('health_facilities')->orderByRaw('zone_id = ? DESC, name', [$user->zone_id])
                ->get(['id', 'name', 'phone', 'zone_id'])->all(),
            'default_reentry_hours' => config('agrisafe.default_reentry_hours'),
            'group' => $user->role === 'facilitator' ? $this->group($user) : [],
        ];
    }

    /** Prévisions avec le niveau et les heures à éviter : le téléphone en tire le conseil du jour, même sans réseau. */
    private function forecast(?int $zoneId, CarbonImmutable $today): array
    {
        $rules = Settings::get('alert_rules')['value'];
        $days = DB::table('heat_days')->where('zone_id', $zoneId)
            ->where('day', '>=', $today->subDays(8)->toDateString())->orderBy('day')->get();

        return $days->where('day', '>=', $today->subDay()->toDateString())->map(function ($d) use ($days, $rules) {
            $weekBefore = CarbonImmutable::parse($d->day)->subDays(7)->toDateString();
            $week = $days->where('day', '>=', $weekBefore)->where('day', '<', $d->day)
                ->map(fn ($w) => (float) $w->max_heat_index)->values()->all();
            $index = (float) $d->max_heat_index;

            return ['day' => $d->day, 'heat_index' => $index, 'temperature' => (float) $d->max_temperature, 'stale' => $d->stale,
                'level' => AlertPlanner::level($index, $rules), 'rising' => AlertPlanner::isRising($index, $week, $rules),
                'avoid_from' => $d->avoid_from, 'avoid_to' => $d->avoid_to];
        })->values()->all();
    }

    public function profile(User $user): array
    {
        return ['uuid' => $user->uuid, 'name' => $user->name, 'role' => $user->role, 'lang' => $user->lang,
            'crop' => $user->crop, 'zone_id' => $user->zone_id, 'consents' => $user->activeConsents()];
    }

    public static function markReceived(User $user, array $alertIds): void
    {
        // Une ancienne alerte relue aujourd'hui ne doit pas compter dans la limite quotidienne d'envoi.
        $alertIds = Alert::whereIn('id', $alertIds)->where('valid_to', '>', now())->pluck('id')->all();
        if (! $alertIds) {
            return;
        }
        DB::table('alert_deliveries')->upsert(array_map(fn ($id) => ['alert_id' => $id, 'user_id' => $user->id,
            'channel' => 'push', 'status' => 'received', 'sent_at' => now()], $alertIds),
            ['alert_id', 'user_id', 'channel'], ['status']);
    }

    private function group(User $user): array
    {
        return User::where('facilitator_id', $user->id)->orderBy('id')->get()
            ->map(fn ($w) => ['uuid' => $w->uuid, 'name' => $w->name, 'crop' => $w->crop, 'zone_id' => $w->zone_id,
                'consents' => $w->activeConsents()])->all();
    }
}
