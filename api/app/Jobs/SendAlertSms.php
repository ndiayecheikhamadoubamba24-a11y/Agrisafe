<?php

namespace App\Jobs;

use App\Domain\Alerts\Messages;
use App\Domain\Alerts\SmsGateway;
use App\Domain\Risk\Settings;
use App\Models\Alert;
use App\Models\User;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;

/**
 * SMS de secours : niveau rouge, pour les personnes dont le téléphone n'a pas confirmé la réception.
 * L'accusé vient de l'application elle-même : un push accepté par Google n'est pas forcément arrivé.
 */
class SendAlertSms implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public int $backoff = 60;

    public function __construct(public int $alertId) {}

    public function handle(SmsGateway $sms): void
    {
        $alert = Alert::find($this->alertId);
        if (! $alert || $alert->valid_to->isPast()) {
            return;
        }
        $rules = Settings::get('alert_rules')['value'];
        User::whereIn('role', User::FIELD_ROLES)->where('zone_id', $alert->zone_id)->whereNotNull('phone')
            ->whereNotExists(fn ($q) => $q->from('alert_deliveries')->whereColumn('user_id', 'users.id')
                ->where('alert_id', $alert->id)
                ->where(fn ($q) => $q->where('status', 'received')->orWhere('channel', 'sms')))
            ->whereRaw(SendAlertPush::underDailyCap(), [$alert->id, now()->startOfDay(), $rules['daily_max']])
            ->chunkById(200, function ($users) use ($sms, $alert) {
                foreach ($users as $user) {
                    // La ligne est réservée avant l'envoi : une reprise de la tâche n'envoie pas deux SMS.
                    $key = ['alert_id' => $alert->id, 'user_id' => $user->id, 'channel' => 'sms'];
                    if (! DB::table('alert_deliveries')->insertOrIgnore([...$key, 'status' => 'pending', 'sent_at' => now()])) {
                        continue;
                    }
                    $ok = $sms->send($user->phone, Messages::sms($alert));
                    DB::table('alert_deliveries')->where($key)->update(['status' => $ok ? 'sent' : 'failed']);
                }
            });
    }
}
