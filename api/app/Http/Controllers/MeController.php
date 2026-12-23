<?php

namespace App\Http\Controllers;

use App\Domain\Risk\ScoreService;
use App\Domain\Sync\PullService;
use App\Domain\Sync\PushService;
use App\Models\Alert;
use App\Models\ModuleAudio;
use App\Models\TrainingModule;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/** Données personnelles de l'utilisateur connecté. */
class MeController extends Controller
{
    public function show(Request $request, PullService $pull)
    {
        return $pull->profile($request->user());
    }

    public function consents(Request $request, PullService $pull)
    {
        $data = $request->validate([
            'version' => 'required|string|max:20', 'consents' => 'required|array:collecte,sante,partage',
            'consents.*' => 'boolean',
        ]);
        foreach ($data['consents'] as $purpose => $granted) {
            $request->user()->recordConsent($purpose, (bool) $granted, $data['version'], $request->user()->id);
        }

        return $pull->profile($request->user());
    }

    public function pushToken(Request $request)
    {
        $data = $request->validate(['token' => ['nullable', 'string', 'max:200', 'regex:/^Expo(nent)?PushToken\[.+\]$/']]);
        $request->user()->update(['push_token' => $data['token']]);

        return response()->noContent();
    }

    /** Suppression du compte et de toutes ses données. */
    public function destroy(Request $request)
    {
        DB::transaction(function () use ($request) {
            $user = $request->user();
            DB::table('access_logs')->insert(['action' => 'account.deleted_by_user', 'target' => "user:$user->id"]);
            $user->tokens()->delete();
            $user->delete();
        });

        return response()->noContent();
    }

    public function push(Request $request, PushService $service)
    {
        $data = $request->validate([
            'device_id' => 'nullable|string|max:80', 'sent_at' => 'nullable|date',
            'ops' => 'required|array|min:1|max:50',
            'ops.*.client_uuid' => 'required|uuid',
            'ops.*.entity' => 'required|in:exposure_report,symptom_report,treatment,incident,module_progress,profile,consent,assisted_worker',
            'ops.*.op' => 'required|in:create,update',
            'ops.*.client_ts' => 'required|date',
            'ops.*.subject_uuid' => 'nullable|uuid',
            'ops.*.payload' => 'required|array',
        ]);

        return [...$service->push($request->user(), $data['ops'], $data['sent_at'] ?? null),
            'cursor' => now()->toIso8601ZuluString()];
    }

    public function pull(Request $request, PullService $service)
    {
        $data = $request->validate(['cursor' => 'nullable|date']);

        return $service->pull($request->user(), isset($data['cursor']) ? CarbonImmutable::parse($data['cursor']) : null);
    }

    public function score(Request $request, ScoreService $scores)
    {
        return $scores->compute($request->user(), CarbonImmutable::today())->toApi();
    }

    public function alerts(Request $request)
    {
        $alerts = Alert::where('zone_id', $request->user()->zone_id)->where('valid_to', '>=', now()->subDays(7))
            ->orderByDesc('valid_from')->get();
        PullService::markReceived($request->user(), $alerts->pluck('id')->all());

        return ['data' => $alerts->map->toApi()];
    }

    public function modules(Request $request)
    {
        return [
            'data' => TrainingModule::with('audios')->where('active', true)->orderBy('position')->get()->map->toApi(),
            'completed' => DB::table('module_progress')->where('user_id', $request->user()->id)->pluck('module_id'),
        ];
    }

    public function audio(ModuleAudio $audio)
    {
        return Storage::disk(config('agrisafe.audio_disk'))->response($audio->path);
    }

    /** Signalement direct ; le téléphone passe normalement par /sync/push. */
    public function incident(Request $request, PushService $service)
    {
        $data = $request->validate(['client_uuid' => 'required|uuid', 'type' => 'required|string',
            'description' => 'nullable|string|max:500', 'occurred_at' => 'nullable|date', 'location' => 'nullable|array']);
        $result = $service->push($request->user(), [[
            'client_uuid' => $data['client_uuid'], 'entity' => 'incident',
            'client_ts' => $data['occurred_at'] ?? now()->toIso8601String(),
            'payload' => array_intersect_key($data, array_flip(['type', 'description', 'location'])),
        ]], null);
        abort_if((bool) $result['rejected'], 422, $result['rejected'][0]['message'] ?? '');

        return response()->json(['client_uuid' => $data['client_uuid']], 201);
    }
}
