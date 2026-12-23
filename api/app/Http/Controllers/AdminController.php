<?php

namespace App\Http\Controllers;

use App\Domain\Alerts\AlertService;
use App\Domain\Privacy\Phone;
use App\Domain\Risk\Settings;
use App\Models\ModuleAudio;
use App\Models\Product;
use App\Models\TrainingModule;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

/** Gestion technique. Tout accès à des données personnelles est journalisé dans access_logs. */
class AdminController extends Controller
{
    // ---- Produits ----
    public function products()
    {
        return ['data' => Product::orderBy('name')->get()];
    }

    public function saveProduct(Request $request, ?Product $product = null)
    {
        $data = $request->validate([
            'name' => 'required|string|max:120', 'active_substance' => 'nullable|string|max:120',
            'who_class' => 'required|in:Ia,Ib,II,III,U,unknown', 'reentry_hours' => 'nullable|integer|between:0,2160',
            'notes' => 'nullable|string|max:500', 'active' => 'boolean',
        ]);
        $product ??= new Product;
        $product->fill($data)->save();

        return $product->fresh();
    }

    // ---- Modules de formation ----
    public function modules()
    {
        return ['data' => TrainingModule::with('audios')->orderBy('position')->get()->map->toApi()];
    }

    public function saveModule(Request $request, ?TrainingModule $module = null)
    {
        $data = $request->validate([
            'slug' => ['required', 'regex:/^[a-z0-9-]+$/', 'max:60', Rule::unique('training_modules')->ignore($module)],
            'position' => 'required|integer|between:0,999', 'title' => 'required|string|max:80',
            'icon' => 'required|string|max:8', 'slides' => 'required|array|min:1|max:12',
            'slides.*.icon' => 'required|string|max:8', 'slides.*.text' => 'required|string|max:160',
            'active' => 'boolean',
        ]);
        $module ??= new TrainingModule;
        $module->fill($data)->save();

        return $module->fresh('audios')->toApi();
    }

    public function uploadAudio(Request $request, TrainingModule $module)
    {
        $data = $request->validate([
            'lang' => ['required', Rule::in(User::LANGS)], 'audio' => 'required|file|mimes:m4a,mp4,mp3|max:3072',
        ]);
        $file = $request->file('audio');
        $path = $file->store('audio', config('agrisafe.audio_disk'));
        $previous = ModuleAudio::where('module_id', $module->id)->where('lang', $data['lang'])->value('path');
        ModuleAudio::updateOrCreate(['module_id' => $module->id, 'lang' => $data['lang']],
            ['path' => $path, 'size_bytes' => $file->getSize()]);
        if ($previous) {
            Storage::disk(config('agrisafe.audio_disk'))->delete($previous);
        }

        return $module->fresh('audios')->toApi();
    }

    // ---- Règles du score et des alertes ----
    public function settings()
    {
        return collect(['risk_rules', 'alert_rules'])->mapWithKeys(fn ($key) => [$key => Settings::get($key)]);
    }

    public function saveSettings(Request $request, string $key)
    {
        abort_unless(in_array($key, ['risk_rules', 'alert_rules'], true), 404);
        $value = $request->validate(['value' => 'required|array'])['value'];
        abort_unless(Settings::sameShape(Settings::defaults($key), $value), 422, 'Paramètres incomplets ou invalides.');
        Settings::put($key, $value, $request->user()->id);
        $this->log($request, "settings.$key");

        return Settings::get($key);
    }

    // ---- Alertes ----
    public function createAlert(Request $request, AlertService $alerts)
    {
        $data = $request->validate(['zone_id' => 'required|exists:risk_zones,id', 'level' => 'required|in:orange,red']);
        // Même sens que les alertes automatiques : rouge pour aujourd'hui, orange pour demain.
        $day = $data['level'] === 'red' ? CarbonImmutable::today() : CarbonImmutable::tomorrow();
        $alert = $alerts->create((int) $data['zone_id'], $data['level'], $day, null);
        abort_unless((bool) $alert, 422, 'Cette alerte existe déjà pour ce village et ce jour.');
        $this->log($request, 'alert.created', "alert:$alert->id");

        return response()->json($alert->toApi(), 201);
    }

    // ---- Comptes, villages, coopératives ----
    public function users(Request $request)
    {
        $data = $request->validate(['role' => ['nullable', Rule::in(User::ROLES)], 'phone' => 'nullable|string|max:30']);
        $this->log($request, 'users.list', $data['role'] ?? null);
        $users = User::when($data['role'] ?? null, fn ($q, $role) => $q->where('role', $role))
            ->when($data['phone'] ?? null, fn ($q, $phone) => $q->where('phone_hash', Phone::hash(Phone::normalize($phone) ?? '')))
            ->orderByDesc('id')->paginate(50);

        return $users->through(fn ($u) => $this->userToApi($u));
    }

    public function saveUser(Request $request, ?User $user = null)
    {
        $data = $request->validate([
            'phone' => [$user ? 'prohibited' : 'required', 'string', 'max:30'], 'name' => 'nullable|string|max:80',
            'role' => ['required', Rule::in(User::ROLES)], 'zone_id' => 'nullable|exists:risk_zones,id',
            'cooperative_id' => 'nullable|required_if:role,cooperative|exists:cooperatives,id',
        ]);
        abort_if($user?->id === $request->user()->id && $data['role'] !== 'admin', 422,
            'Vous ne pouvez pas retirer votre propre rôle d\'administrateur.');
        if (! $user) {
            $phone = Phone::normalize($data['phone']) ?? abort(422, 'Numéro de téléphone invalide.');
            abort_if(User::where('phone_hash', Phone::hash($phone))->exists(), 422, 'Ce numéro a déjà un compte.');
            $user = new User;
            $user->setPhoneNumber($phone);
        }
        $user->forceFill([
            'name' => $data['name'] ?? $user->name, 'role' => $data['role'],
            'zone_id' => $data['zone_id'] ?? null, 'cooperative_id' => $data['cooperative_id'] ?? null,
        ])->save();
        $this->log($request, 'users.save', "user:$user->id");

        return $this->userToApi($user);
    }

    public function places()
    {
        return [
            'zones' => DB::select('SELECT id, name, active, ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng FROM risk_zones ORDER BY name'),
            'cooperatives' => DB::table('cooperatives')->orderBy('name')->get(['id', 'name', 'zone_id']),
        ];
    }

    public function createZone(Request $request)
    {
        $data = $request->validate(['name' => 'required|string|max:80|unique:risk_zones',
            'lat' => 'required|numeric|between:-90,90', 'lng' => 'required|numeric|between:-180,180']);
        DB::insert('INSERT INTO risk_zones (name, location, created_at, updated_at)
            VALUES (?, ST_SetSRID(ST_MakePoint(?, ?), 4326)::geography, now(), now())', [$data['name'], $data['lng'], $data['lat']]);

        return $this->places();
    }

    public function createCooperative(Request $request)
    {
        $data = $request->validate(['name' => 'required|string|max:120|unique:cooperatives',
            'zone_id' => 'nullable|exists:risk_zones,id']);
        DB::table('cooperatives')->insert([...$data, 'created_at' => now(), 'updated_at' => now()]);

        return $this->places();
    }

    private function userToApi(User $u): array
    {
        return ['id' => $u->id, 'name' => $u->name, 'phone' => $u->phone ? Phone::mask($u->phone) : null,
            'role' => $u->role, 'zone_id' => $u->zone_id, 'cooperative_id' => $u->cooperative_id,
            'created_at' => $u->created_at?->toDateString()];
    }

    private function log(Request $request, string $action, ?string $target = null): void
    {
        DB::table('access_logs')->insert(['actor_id' => $request->user()->id, 'action' => $action, 'target' => $target]);
    }
}
