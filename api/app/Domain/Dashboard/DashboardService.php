<?php

namespace App\Domain\Dashboard;

use App\Domain\Privacy\Suppression;
use App\Models\Incident;
use App\Models\PesticideUse;
use App\Models\RiskScore;
use App\Models\SymptomReport;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Agrégats anonymisés. Règles : seules les personnes ayant accepté le partage sont comptées, et aucun
 * chiffre ne sort s'il concerne moins de N personnes. Les champs de santé étant chiffrés, les
 * regroupements se font en PHP ; c'est suffisant pour le pilote (quelques milliers de lignes).
 */
final class DashboardService
{
    private Suppression $privacy;

    public function __construct()
    {
        $this->privacy = new Suppression(config('agrisafe.min_cell_count'));
    }

    public function summary(Filters $f): array
    {
        $reports = $this->reports($f);
        $scores = $this->scoresOf($reports, $f);
        $weeks = [];
        for ($week = $f->from; $week->lte($f->to); $week = $week->addWeek()) {
            $key = $week->toDateString();
            $weekReports = $reports->where('week', $key);
            $visible = $this->privacy->visible($this->people($weekReports));
            $weekScores = $scores->where('week', $key);
            $weeks[] = [
                'week' => $key,
                'reports' => $visible ? $weekReports->count() : null,
                'average_score' => $visible ? (int) round($weekScores->avg('total')) : null,
            ];
        }
        $visible = $this->privacy->visible($this->people($reports));

        return [
            ...$this->meta($f),
            'reports' => $visible ? $reports->count() : null,
            'active_users' => $visible ? $this->people($reports) : null,
            'average_score' => $visible ? (int) round($scores->avg('total')) : null,
            'levels' => $this->distribution($scores, 'level', ['green', 'orange', 'red']),
            'weeks' => $this->hideLoneWeek($weeks, $reports),
        ];
    }

    /** Grille de cellules d'environ 5 km ; aucune position exacte ne sort. */
    public function map(Filters $f): array
    {
        $reports = $this->reports($f);
        $scores = $this->scoresOf($reports, $f)->keyBy(fn ($s) => "$s->user_id|$s->day");
        $size = config('agrisafe.grid_degrees');
        $cells = [];
        foreach ($reports->whereNotNull('cell_lat')->groupBy(fn ($r) => "$r->cell_lat|$r->cell_lng") as $items) {
            $cell = ['lat' => (float) $items[0]->cell_lat, 'lng' => (float) $items[0]->cell_lng, 'size' => $size];
            if (! $this->privacy->visible($this->people($items))) {
                $cells[] = [...$cell, 'insufficient' => true];

                continue;
            }
            $cellScores = $items->map(fn ($r) => $scores->get("$r->user_id|$r->day"))->filter()->unique('id');
            $cells[] = [...$cell, 'insufficient' => false, 'reports' => $items->count(),
                'overall' => (int) round($cellScores->avg('total')),
                'heat' => (int) round($cellScores->avg('heat')), 'pesticides' => (int) round($cellScores->avg('pesticides'))];
        }

        return [...$this->meta($f), 'cells' => $cells, 'zones' => $this->zones()];
    }

    public function chemicals(Filters $f): array
    {
        $reports = $this->reports($f)->keyBy('id');
        $uses = DB::table('report_pesticide_uses as u')->leftJoin('pesticide_products as p', 'p.id', 'u.product_id')
            ->whereIn('report_id', $reports->keys())->get(['u.*', 'p.name', 'p.who_class'])
            ->each(function ($u) use ($reports) {
                $u->user_id = $reports[$u->report_id]->user_id;
                $u->name ??= 'Produit inconnu';
                $u->who_class ??= 'unknown';
            });
        $visible = $this->privacy->visible($this->people($uses));
        // Un taux proche de 0 ou 100 % reste un agrégat d'au moins N personnes : il ne désigne personne.
        $rate = fn (Collection $items, string $field) => $this->privacy->visible($this->people($items))
            ? (int) round(100 * $items->where($field, true)->count() / $items->count()) : null;

        return [
            ...$this->meta($f),
            'uses' => $visible ? $uses->count() : null,
            'products' => $this->sorted($this->distribution($uses, 'name')),
            'classes' => $this->distribution($uses, 'who_class', ['Ia', 'Ib', 'II', 'III', 'U', 'unknown']),
            'epi' => collect(PesticideUse::EPI)->mapWithKeys(fn ($e) => [$e => $rate($uses, "epi_$e")])->all(),
            'reentry_respected' => $rate($uses->whereNotNull('reentry_respected'), 'reentry_respected'),
        ];
    }

    public function health(Filters $f): array
    {
        $users = $this->users($f, true);
        $symptoms = SymptomReport::whereIn('user_id', $users)->whereBetween('reported_at', [$f->from, $f->to])->get();
        $incidents = Incident::whereIn('user_id', $users)->whereBetween('occurred_at', [$f->from, $f->to])->get();
        $weeks = [];
        for ($week = $f->from; $week->lte($f->to); $week = $week->addWeek()) {
            $in = fn (Collection $c, string $field) => $c->filter(fn ($r) => $r->$field->startOfWeek()->eq($week));
            $s = $in($symptoms, 'reported_at');
            $i = $in($incidents, 'occurred_at');
            $weeks[] = ['week' => $week->toDateString(),
                'symptoms' => $this->privacy->visible($this->people($s)) ? $s->count() : null,
                'incidents' => $this->privacy->visible($this->people($i)) ? $i->count() : null];
        }

        // Pas de total affiché : avec des semaines ou des types masqués, il permettrait de les recalculer.
        return [
            ...$this->meta($f),
            'symptoms' => $this->distribution($symptoms, 'symptom', SymptomReport::SYMPTOMS),
            'severities' => $this->distribution($symptoms, 'severity', ['1', '2', '3']),
            'incidents' => $this->distribution($incidents, 'type', Incident::TYPES),
            'weeks' => $weeks,
        ];
    }

    public function training(Filters $f): array
    {
        $users = $this->users($f);
        $visible = $this->privacy->visible($users->count());
        $done = DB::table('module_progress')->whereIn('user_id', $users)->get()->groupBy('module_id');

        return [
            ...$this->meta($f),
            'users' => $visible ? $users->count() : null,
            'modules' => DB::table('training_modules')->where('active', true)->orderBy('position')->get()
                ->map(function ($m) use ($done, $users, $visible) {
                    $count = $done->get($m->id)?->count() ?? 0;

                    return ['title' => $m->title, 'completion' => $visible && $this->privacy->visible($count)
                        ? (int) round(100 * $count / $users->count()) : null];
                })->all(),
        ];
    }

    /** Lignes de l'export : semaine × village, jamais de ligne individuelle. */
    public function export(Filters $f): array
    {
        $reports = $this->reports($f);
        $scores = $this->scoresOf($reports, $f)->keyBy(fn ($s) => "$s->user_id|$s->day");
        $rows = [];
        foreach ($reports->sortBy([['week', 'asc'], ['zone', 'asc']])->groupBy(fn ($r) => "$r->week|$r->zone") as $items) {
            $row = ['week' => $items[0]->week, 'zone' => $items[0]->zone ?? 'Non précisé'];
            if ($this->privacy->visible($this->people($items))) {
                $s = $items->map(fn ($r) => $scores->get("$r->user_id|$r->day"))->filter()->unique('id');
                $levels = $this->distribution($s, 'level', ['green', 'orange', 'red']);
                $row += ['reports' => $items->count(), 'average_score' => (int) round($s->avg('total')),
                    'average_peak_sun_hours' => round($items->avg('peak_sun_hours'), 1), ...$levels];
            } else {
                $row += ['reports' => null, 'average_score' => null, 'average_peak_sun_hours' => null,
                    'green' => null, 'orange' => null, 'red' => null];
            }
            $rows[] = $row;
        }

        return $rows;
    }

    public function options(): array
    {
        return [
            'zones' => DB::table('risk_zones')->where('active', true)->orderBy('name')->get(['id', 'name'])->all(),
            'crops' => config('agrisafe.crops'),
            'minimum' => config('agrisafe.min_cell_count'),
        ];
    }

    /** Chaleur prévue par village : donnée météo, sans donnée personnelle. */
    public function zones(): array
    {
        return DB::select('SELECT z.id, z.name, ST_Y(z.location::geometry) AS lat, ST_X(z.location::geometry) AS lng,
                h.max_heat_index::float AS heat_index, h.max_temperature::float AS temperature, h.stale
            FROM risk_zones z LEFT JOIN heat_days h ON h.zone_id = z.id AND h.day = ?
            WHERE z.active ORDER BY z.name', [CarbonImmutable::today()->toDateString()]);
    }

    /** Personnes ayant accepté la collecte et le partage (et la santé, pour les données de santé). */
    private function users(Filters $f, bool $health = false): Collection
    {
        $purposes = ['collecte', 'partage', ...($health ? ['sante'] : [])];

        return DB::table('users')->whereIn('role', ['worker', 'producer', 'facilitator'])
            ->when($f->cooperativeId, fn ($q, $id) => $q->where('cooperative_id', $id))
            ->when($f->zoneId, fn ($q, $id) => $q->where('zone_id', $id))
            ->when($f->crop, fn ($q, $crop) => $q->where('crop', $crop))
            ->whereRaw('(SELECT count(*) FROM current_consents c WHERE c.user_id = users.id AND c.granted
                AND c.purpose IN ('.implode(',', array_fill(0, count($purposes), '?')).')) = ?', [...$purposes, count($purposes)])
            ->pluck('id');
    }

    private function reports(Filters $f): Collection
    {
        $size = config('agrisafe.grid_degrees');

        return DB::table('exposure_reports as r')->join('users as u', 'u.id', 'r.user_id')
            ->leftJoin('risk_zones as z', 'z.id', 'u.zone_id')
            ->whereIn('r.user_id', $this->users($f))
            ->whereBetween('r.work_date', [$f->from->toDateString(), $f->to->toDateString()])
            ->selectRaw("r.id, r.user_id, r.work_date::text AS day, date_trunc('week', r.work_date)::date::text AS week,
                r.peak_sun_hours::float, z.name AS zone,
                round((floor(ST_Y(coalesce(r.location, z.location)::geometry) / $size) * $size)::numeric, 2) AS cell_lat,
                round((floor(ST_X(coalesce(r.location, z.location)::geometry) / $size) * $size)::numeric, 2) AS cell_lng")
            ->get();
    }

    /** Scores des journées déclarées uniquement. */
    private function scoresOf(Collection $reports, Filters $f): Collection
    {
        $declared = $reports->mapWithKeys(fn ($r) => ["$r->user_id|$r->day" => $r->week]);

        return RiskScore::whereIn('user_id', $reports->pluck('user_id')->unique())
            ->whereBetween('score_date', [$f->from->toDateString(), $f->to->toDateString()])->get()
            ->filter(fn ($s) => $declared->has("$s->user_id|{$s->score_date->toDateString()}"))
            ->map(function ($s) use ($declared) {
                $day = $s->score_date->toDateString();
                $points = array_column($s->factors['items'], 'points', 'key');

                return (object) ['id' => $s->id, 'user_id' => $s->user_id, 'day' => $day, 'week' => $declared["$s->user_id|$day"],
                    'total' => $s->total, 'level' => $s->level, 'heat' => $points['heat'], 'pesticides' => $points['pesticides']];
            })->values();
    }

    private function people(Collection $items): int
    {
        return $items->pluck('user_id')->unique()->count();
    }

    private function distribution(Collection $items, string $field, array $keys = []): array
    {
        $buckets = array_fill_keys($keys, ['count' => 0, 'people' => 0]);
        foreach ($items->groupBy($field) as $key => $group) {
            $buckets[$key] = ['count' => $group->count(), 'people' => $this->people($group)];
        }

        return $this->privacy->buckets($buckets);
    }

    private function sorted(array $distribution): array
    {
        arsort($distribution);

        return array_map(fn ($name, $count) => ['name' => $name, 'count' => $count],
            array_keys($distribution), $distribution);
    }

    /** Si une seule semaine est masquée, le total général la révélerait : la plus petite autre l'est aussi. */
    private function hideLoneWeek(array $weeks, Collection $reports): array
    {
        $buckets = [];
        foreach ($weeks as $week) {
            $items = $reports->where('week', $week['week']);
            $buckets[$week['week']] = ['count' => $items->count(), 'people' => $this->people($items)];
        }
        $shown = $this->privacy->buckets($buckets);

        return array_map(fn ($w) => $buckets[$w['week']]['people'] > 0 && $shown[$w['week']] === null
            ? ['week' => $w['week'], 'reports' => null, 'average_score' => null, 'insufficient' => true]
            : [...$w, 'reports' => $shown[$w['week']], 'insufficient' => false], $weeks);
    }

    private function meta(Filters $f): array
    {
        return ['from' => $f->from->toDateString(), 'to' => $f->to->toDateString()];
    }
}
