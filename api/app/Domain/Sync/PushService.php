<?php

namespace App\Domain\Sync;

use App\Jobs\ComputeScores;
use App\Models\ExposureReport;
use App\Models\Incident;
use App\Models\Product;
use App\Models\SymptomReport;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;

/**
 * Réception d'un lot (cahier technique, section 6). Chaque opération a sa propre transaction : une
 * déclaration invalide ne bloque pas les autres. Renvoyer le même lot ne crée jamais de doublon.
 */
final class PushService
{
    /** @var array<int, array<string, true>> dates de score à recalculer, par utilisateur */
    private array $dirty = [];

    /** @return array{accepted: list<string>, rejected: list<array>} */
    public function push(User $actor, array $ops, ?string $sentAt): array
    {
        // Écart d'horloge : on compare l'heure du téléphone au moment de l'envoi, et non la date de la
        // déclaration, sinon une saisie faite hors-ligne trois jours plus tôt serait signalée à tort.
        $skew = $sentAt !== null && abs(now()->diffInHours(CarbonImmutable::parse($sentAt))) > 24;
        $this->dirty = [];
        $accepted = [];
        $rejected = [];

        foreach ($ops as $op) {
            try {
                DB::transaction(fn () => $this->apply($actor, $op, $skew));
                $accepted[] = $op['client_uuid'];
            } catch (Rejected $e) {
                $rejected[] = ['client_uuid' => $op['client_uuid'], 'code' => $e->reason, 'message' => $e->getMessage()];
            } catch (UniqueConstraintViolationException) {
                // Deux envois simultanés du même lot : l'autre requête l'a déjà enregistré.
                $accepted[] = $op['client_uuid'];
            }
        }
        foreach ($this->dirty as $userId => $dates) {
            ComputeScores::dispatch($userId, array_keys($dates));
        }

        return ['accepted' => $accepted, 'rejected' => $rejected];
    }

    private function apply(User $actor, array $op, bool $skew): void
    {
        $data = $op['payload'];
        $uuid = $op['client_uuid'];
        $at = CarbonImmutable::parse($op['client_ts'])->setTimezone(config('app.timezone'));
        if ($at->isAfter(now()->addDay())) {
            throw new Rejected('invalid', 'Date dans le futur : vérifiez l\'heure du téléphone.');
        }
        if ($op['entity'] === 'assisted_worker') {
            $this->assistedWorker($actor, $uuid, $data);

            return;
        }
        $subject = $this->subject($actor, $op['subject_uuid'] ?? null);

        match ($op['entity']) {
            'consent' => $this->consent($actor, $subject, $data),
            'profile' => $this->profile($subject, $data),
            'exposure_report' => $this->exposure($actor, $subject, $uuid, $at, $data, $skew),
            'symptom_report' => $this->symptom($actor, $subject, $uuid, $at, $data, $skew),
            'treatment' => $this->treatment($subject, $uuid, $data),
            'incident' => $this->incident($actor, $subject, $uuid, $at, $data, $skew),
            'module_progress' => $this->progress($subject, $at, $data),
        };
    }

    /** Un animateur ne saisit que pour les travailleurs de son groupe (mode assisté). */
    private function subject(User $actor, ?string $uuid): User
    {
        if ($uuid === null || $uuid === $actor->uuid) {
            return $actor;
        }
        $subject = $actor->role === 'facilitator'
            ? User::where('uuid', $uuid)->where('facilitator_id', $actor->id)->first()
            : null;

        return $subject ?? throw new Rejected('forbidden', 'Cette personne n\'est pas dans votre groupe.');
    }

    private function assistedWorker(User $actor, string $uuid, array $data): void
    {
        if ($actor->role !== 'facilitator') {
            throw new Rejected('forbidden', 'Réservé aux animateurs.');
        }
        $data = $this->validate($data, [
            'name' => 'required|string|max:80',
            'zone_id' => 'nullable|integer|exists:risk_zones,id',
            'crop' => 'nullable|string|max:40',
            'consents' => 'required|array',
            'consents.collecte' => 'required|accepted',
            'consents.sante' => 'required|boolean',
            'consents.partage' => 'required|boolean',
            'consent_version' => 'required|string|max:20',
        ]);
        if ($existing = User::where('uuid', $uuid)->first()) {
            $this->assertOwner($existing->facilitator_id, $actor->id);

            return;
        }
        $worker = new User(['uuid' => $uuid, 'name' => $data['name'], 'crop' => $data['crop'] ?? null,
            'zone_id' => $data['zone_id'] ?? $actor->zone_id]);
        $worker->role = 'worker';
        $worker->facilitator_id = $actor->id;
        $worker->cooperative_id = $actor->cooperative_id;
        $worker->save();
        foreach (['collecte', 'sante', 'partage'] as $purpose) {
            $worker->recordConsent($purpose, (bool) $data['consents'][$purpose], $data['consent_version'], $actor->id);
        }
    }

    private function consent(User $actor, User $subject, array $data): void
    {
        $data = $this->validate($data, [
            'purpose' => 'required|in:collecte,sante,partage', 'granted' => 'required|boolean',
            'version' => 'required|string|max:20',
        ]);
        // Rejouer un lot ne doit pas remplir l'historique de lignes identiques.
        $current = DB::table('current_consents')->where('user_id', $subject->id)->where('purpose', $data['purpose'])->first();
        if (! $current || $current->granted !== (bool) $data['granted'] || $current->version !== $data['version']) {
            $subject->recordConsent($data['purpose'], (bool) $data['granted'], $data['version'], $actor->id);
            $this->markDirty($subject, CarbonImmutable::today());
        }
    }

    private function profile(User $subject, array $data): void
    {
        $data = $this->validate($data, [
            'name' => 'nullable|string|max:80', 'lang' => ['sometimes', Rule::in(User::LANGS)],
            'crop' => 'nullable|string|max:40', 'zone_id' => 'nullable|integer|exists:risk_zones,id',
            'role' => 'sometimes|in:worker,producer',
        ]);
        // Seul le passage travailleur <-> producteur est libre ; les autres rôles viennent de l'administrateur.
        if (isset($data['role']) && in_array($subject->role, ['worker', 'producer'], true)) {
            $subject->role = $data['role'];
        }
        unset($data['role']);
        $subject->fill($data)->save();
        $this->markDirty($subject, CarbonImmutable::today());
    }

    private function exposure(User $actor, User $subject, string $uuid, CarbonImmutable $at, array $data, bool $skew): void
    {
        $this->requireConsent($subject, 'collecte');
        $data = $this->validate($data, [
            'work_date' => 'sometimes|date_format:Y-m-d',
            'sun_hours' => 'required|numeric|min:0|max:16',
            'peak_sun_hours' => 'required|numeric|min:0|max:5|lte:sun_hours',
            'products' => 'present|array|max:10',
            'products.*.product_id' => 'nullable|integer|exists:pesticide_products,id',
            'products.*.epi' => 'present|array',
            'products.*.epi.*' => 'in:gloves,mask,long_clothes,boots',
            'products.*.reentry_respected' => 'nullable|boolean',
            'location' => 'nullable|array:lat,lng',
            'location.lat' => 'required_with:location|numeric|between:-90,90',
            'location.lng' => 'required_with:location|numeric|between:-180,180',
        ]);
        if ($existing = ExposureReport::where('client_uuid', $uuid)->first()) {
            $this->assertOwner($existing->user_id, $subject->id);

            return;
        }
        $day = CarbonImmutable::parse($data['work_date'] ?? $at->toDateString());
        if ($day->isAfter(now()->addDay())) {
            throw new Rejected('invalid', 'Date de travail dans le futur.');
        }
        $report = ExposureReport::create([
            'client_uuid' => $uuid, 'user_id' => $subject->id, 'recorded_by' => $actor->id,
            'work_date' => $day->toDateString(), 'sun_hours' => $data['sun_hours'],
            'peak_sun_hours' => $data['peak_sun_hours'], 'client_ts' => $at, 'clock_skew' => $skew,
            'location' => $this->point($data['location'] ?? null),
        ]);
        foreach ($data['products'] as $product) {
            $epi = $product['epi'];
            $report->uses()->create([
                'product_id' => $product['product_id'] ?? null,
                'epi_gloves' => in_array('gloves', $epi, true), 'epi_mask' => in_array('mask', $epi, true),
                'epi_long_clothes' => in_array('long_clothes', $epi, true), 'epi_boots' => in_array('boots', $epi, true),
                'reentry_respected' => $product['reentry_respected'] ?? null,
            ]);
        }
        $this->markDirty($subject, $day);
    }

    private function symptom(User $actor, User $subject, string $uuid, CarbonImmutable $at, array $data, bool $skew): void
    {
        $this->requireConsent($subject, 'sante');
        $data = $this->validate($data, [
            'symptom' => ['required', Rule::in(SymptomReport::SYMPTOMS)], 'severity' => 'required|integer|between:1,3',
        ]);
        if ($existing = SymptomReport::where('client_uuid', $uuid)->first()) {
            $this->assertOwner($existing->user_id, $subject->id);

            return;
        }
        SymptomReport::create(['client_uuid' => $uuid, 'user_id' => $subject->id, 'recorded_by' => $actor->id,
            'symptom' => $data['symptom'], 'severity' => (string) $data['severity'], 'reported_at' => $at, 'clock_skew' => $skew]);
        // Un symptôme compte pendant 7 jours : tous les scores déjà passés de cette fenêtre changent.
        for ($day = $at->startOfDay(), $i = 0; $i < 7 && $day->lte(CarbonImmutable::today()); $i++, $day = $day->addDay()) {
            $this->markDirty($subject, $day);
        }
    }

    private function treatment(User $subject, string $uuid, array $data): void
    {
        $this->requireConsent($subject, 'collecte');
        $data = $this->validate($data, [
            'product_id' => 'nullable|integer|exists:pesticide_products,id', 'field_name' => 'nullable|string|max:80',
            'treated_at' => 'required|date', 'reentry_hours' => 'nullable|integer|between:0,2160',
        ]);
        if ($existing = DB::table('treatments')->where('client_uuid', $uuid)->first()) {
            $this->assertOwner($existing->user_id, $subject->id);

            return;
        }
        $hours = $data['reentry_hours'] ?? Product::find($data['product_id'] ?? null)?->reentry_hours
            ?? config('agrisafe.default_reentry_hours');
        $treated = CarbonImmutable::parse($data['treated_at']);
        DB::table('treatments')->insert(['client_uuid' => $uuid, 'user_id' => $subject->id,
            'product_id' => $data['product_id'] ?? null, 'field_name' => $data['field_name'] ?? null,
            'treated_at' => $treated, 'reentry_hours' => $hours, 'reentry_until' => $treated->addHours($hours)]);
    }

    private function incident(User $actor, User $subject, string $uuid, CarbonImmutable $at, array $data, bool $skew): void
    {
        $this->requireConsent($subject, 'sante');
        $data = $this->validate($data, [
            'type' => ['required', Rule::in(Incident::TYPES)], 'description' => 'nullable|string|max:500',
            'location' => 'nullable|array:lat,lng',
            'location.lat' => 'required_with:location|numeric|between:-90,90',
            'location.lng' => 'required_with:location|numeric|between:-180,180',
        ]);
        if ($existing = Incident::where('client_uuid', $uuid)->first()) {
            $this->assertOwner($existing->user_id, $subject->id);

            return;
        }
        Incident::create(['client_uuid' => $uuid, 'user_id' => $subject->id, 'recorded_by' => $actor->id,
            'type' => $data['type'], 'description' => $data['description'] ?? null, 'occurred_at' => $at,
            'location' => $this->point($data['location'] ?? null), 'clock_skew' => $skew]);
    }

    private function progress(User $subject, CarbonImmutable $at, array $data): void
    {
        // Le téléphone connaît les modules par leur identifiant texte, même avant la première synchronisation.
        $data = $this->validate($data, ['module_slug' => 'required|string|exists:training_modules,slug']);
        $module = DB::table('training_modules')->where('slug', $data['module_slug'])->value('id');
        DB::table('module_progress')->insertOrIgnore([
            'user_id' => $subject->id, 'module_id' => $module, 'completed_at' => $at]);
    }

    private function requireConsent(User $subject, string $purpose): void
    {
        if (! in_array($purpose, $subject->activeConsents(), true)) {
            throw new Rejected('consent_required', "Consentement « $purpose » absent.");
        }
    }

    private function assertOwner(?int $actual, int $expected): void
    {
        if ($actual !== $expected) {
            throw new Rejected('conflict', 'Identifiant déjà utilisé.');
        }
    }

    private function validate(array $data, array $rules): array
    {
        $validator = Validator::make($data, $rules);
        if ($validator->fails()) {
            throw new Rejected('invalid', $validator->errors()->first());
        }

        return $validator->validated();
    }

    private function point(?array $location): mixed
    {
        return $location
            ? DB::raw(sprintf('ST_SetSRID(ST_MakePoint(%F, %F), 4326)::geography', $location['lng'], $location['lat']))
            : null;
    }

    private function markDirty(User $subject, CarbonImmutable $day): void
    {
        $this->dirty[$subject->id][$day->toDateString()] = true;
    }
}
