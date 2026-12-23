<?php

namespace App\Domain\Alerts;

use App\Domain\Privacy\Phone;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Passerelle SMS. Le fournisseur n'est pas encore choisi :
 *  - log  : n'envoie rien, écrit une ligne sans numéro complet ni contenu (développement, recette) ;
 *  - http : POST JSON {from, to, message} avec jeton Bearer, à adapter au fournisseur retenu.
 */
class SmsGateway
{
    public function send(string $phone, string $message): bool
    {
        $config = config('agrisafe.sms');
        if ($config['provider'] === 'log') {
            Log::info('SMS non envoyé (mode log)', ['vers' => Phone::mask($phone), 'longueur' => strlen($message)]);

            return true;
        }
        try {
            return Http::timeout(15)->withToken($config['key'])->post($config['url'], [
                'from' => $config['sender'], 'to' => $phone, 'message' => $message,
            ])->successful();
        } catch (\Throwable $e) {
            Log::error('Échec SMS', ['vers' => Phone::mask($phone), 'type' => $e::class]);

            return false;
        }
    }
}
