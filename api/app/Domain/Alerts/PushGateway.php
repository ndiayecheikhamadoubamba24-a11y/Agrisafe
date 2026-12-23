<?php

namespace App\Domain\Alerts;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/** Notifications push par le service d'Expo (100 messages au plus par appel). */
class PushGateway
{
    /**
     * @param  array<int, string>  $tokens  jeton par identifiant d'utilisateur
     * @return array<int, bool> accepté ou non, par utilisateur
     */
    public function send(array $tokens, string $title, string $body, array $data): array
    {
        $results = [];
        foreach (array_chunk($tokens, 100, true) as $chunk) {
            $ids = array_keys($chunk);
            try {
                $tickets = Http::timeout(15)
                    ->when(config('agrisafe.expo_token'), fn ($http, $token) => $http->withToken($token))
                    ->post('https://exp.host/--/api/v2/push/send', array_map(fn ($token) => [
                        'to' => $token, 'title' => $title, 'body' => $body, 'data' => $data,
                        'priority' => 'high', 'channelId' => 'alertes',
                    ], array_values($chunk)))->throw()->json('data', []);
            } catch (\Throwable $e) {
                Log::error('Échec push', ['type' => $e::class]);
                $tickets = [];
            }
            foreach ($ids as $i => $id) {
                $results[$id] = ($tickets[$i]['status'] ?? null) === 'ok';
            }
        }

        return $results;
    }
}
