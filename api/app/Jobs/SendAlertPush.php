<?php

namespace App\Jobs;

use App\Domain\Alerts\Messages;
use App\Domain\Alerts\PushGateway;
use App\Domain\Risk\Settings;
use App\Models\Alert;
use App\Models\User;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;

/** Envoie une alerte en push à tous les utilisateurs de la zone, puis programme le SMS de secours (rouge). */
class SendAlertPush implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public int $backoff = 60;

    public function __construct(public int $alertId) {}

    public function handle(PushGateway $push): void
    {
        $alert = Alert::find($this->alertId);
        if (! $alert) {
            return;
        }
        $rules = Settings::get('alert_rules')['value'];
        User::whereIn('role', User::FIELD_ROLES)->where('zone_id', $alert->zone_id)->whereNotNull('push_token')
            ->whereNotExists(fn ($q) => $q->from('alert_deliveries')->whereColumn('user_id', 'users.id')
                ->where('alert_id', $alert->id)->where('channel', 'push'))
            ->whereRaw(self::underDailyCap(), [$alert->id, now()->startOfDay(), $rules['daily_max']])
            ->chunkById(500, function ($users) use ($push, $alert) {
                $results = $push->send($users->pluck('push_token', 'id')->all(),
                    Messages::title($alert), Messages::body($alert), ['alert_id' => $alert->id, 'level' => $alert->level]);
                DB::table('alert_deliveries')->insertOrIgnore(array_map(fn ($id, $ok) => [
                    'alert_id' => $alert->id, 'user_id' => $id, 'channel' => 'push',
                    'status' => $ok ? 'sent' : 'failed', 'sent_at' => now(),
                ], array_keys($results), $results));
            });

        if ($alert->level === 'red') {
            SendAlertSms::dispatch($alert->id)->delay(now()->addMinutes($rules['sms_delay_minutes']));
        }
    }

    /** Anti-bruit : nombre d'autres alertes déjà envoyées aujourd'hui à cette personne. */
    public static function underDailyCap(): string
    {
        return '(SELECT count(DISTINCT alert_id) FROM alert_deliveries d WHERE d.user_id = users.id
            AND d.alert_id <> ? AND d.sent_at >= ?) < ?';
    }
}
