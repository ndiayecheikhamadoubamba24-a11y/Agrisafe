<?php

namespace App\Http\Controllers;

use App\Domain\Alerts\SmsGateway;
use App\Domain\Auth\OtpService;
use App\Domain\Privacy\Phone;
use App\Domain\Sync\PullService;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;

class AuthController extends Controller
{
    /** Demande d'un code de connexion par SMS. */
    public function request(Request $request, OtpService $otp, SmsGateway $sms)
    {
        $phone = $this->phone($request);
        // Limite par numéro, en plus de la limite par adresse IP : chaque code coûte un SMS.
        $key = 'otp:'.Phone::hash($phone);
        abort_if(RateLimiter::tooManyAttempts($key, 3), 429, 'Trop de demandes. Réessayez dans 10 minutes.');
        RateLimiter::hit($key, 600);

        $code = $otp->issue($phone);
        abort_unless($sms->send($phone, "AgriSafe: votre code est $code. Ne le donnez a personne."), 503,
            'Le SMS n\'a pas pu partir. Réessayez plus tard.');

        // En développement seulement, le code est renvoyé pour se connecter sans SMS.
        return ['message' => 'Code envoyé.', ...(app()->environment('local', 'testing') ? ['debug_code' => $code] : [])];
    }

    /** Vérifie le code et renvoie un jeton. */
    public function verify(Request $request, OtpService $otp, PullService $pull)
    {
        $phone = $this->phone($request);
        $data = $request->validate(['code' => 'required|digits:6', 'device' => 'nullable|string|max:80']);
        abort_unless($otp->verify($phone, $data['code']), 422, 'Code faux ou expiré.');

        $user = User::where('phone_hash', Phone::hash($phone))->first();
        if (! $user) {
            $user = new User(['lang' => 'fr']);
            $user->role = 'worker';
            $user->setPhoneNumber($phone);
            $user->save();
        }

        return ['token' => $user->createToken($data['device'] ?? 'app')->plainTextToken, 'user' => $pull->profile($user)];
    }

    public function logout(Request $request)
    {
        $request->user()->forceFill(['push_token' => null])->save();
        $request->user()->currentAccessToken()->delete();

        return response()->noContent();
    }

    private function phone(Request $request): string
    {
        $request->validate(['phone' => 'required|string|max:30']);

        return Phone::normalize($request->string('phone')) ?? abort(422, 'Numéro de téléphone invalide.');
    }
}
