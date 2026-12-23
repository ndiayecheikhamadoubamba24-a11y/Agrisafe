<?php

namespace App\Domain\Dashboard;

use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;

/**
 * Filtres du tableau de bord. Les périodes sont arrondies à la semaine et un seul filtre de population est
 * accepté à la fois : croiser village et culture pourrait désigner une personne (section 11).
 */
final class Filters
{
    public function __construct(
        public readonly CarbonImmutable $from,
        public readonly CarbonImmutable $to,
        public readonly ?int $zoneId = null,
        public readonly ?string $crop = null,
        public readonly ?int $cooperativeId = null,
    ) {}

    public static function fromRequest(Request $request): self
    {
        $data = $request->validate([
            'from' => 'nullable|date_format:Y-m-d', 'to' => 'nullable|date_format:Y-m-d',
            'zone_id' => 'nullable|integer', 'crop' => 'nullable|string|max:40',
        ]);
        $to = CarbonImmutable::parse($data['to'] ?? 'today')->endOfWeek();
        $from = CarbonImmutable::parse($data['from'] ?? $to->subWeeks(7)->toDateString())->startOfWeek();
        abort_if($from->gt($to), 422, 'La date de début est après la date de fin.');
        abort_if($from->diffInWeeks($to) > 60, 422, 'Période trop longue : un an au maximum.');
        abort_if(isset($data['zone_id'], $data['crop']), 422,
            'Choisissez un village ou une culture, pas les deux : le croisement pourrait identifier une personne.');

        /** @var User $user */
        $user = $request->user();
        $cooperative = null;
        if ($user->role === 'cooperative') {
            $cooperative = $user->cooperative_id ?? abort(403, 'Aucune coopérative n\'est liée à ce compte.');
        }

        return new self($from, $to, isset($data['zone_id']) ? (int) $data['zone_id'] : null, $data['crop'] ?? null, $cooperative);
    }
}
