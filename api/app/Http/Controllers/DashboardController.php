<?php

namespace App\Http\Controllers;

use App\Domain\Dashboard\DashboardService;
use App\Domain\Dashboard\Filters;
use App\Models\Alert;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Tableau de bord : agrégats anonymisés uniquement. Une coopérative ne voit que ses membres. */
class DashboardController extends Controller
{
    private const COLUMNS = ['week' => 'Semaine du', 'zone' => 'Village', 'reports' => 'Déclarations',
        'average_score' => 'Score moyen', 'average_peak_sun_hours' => 'Heures au soleil (11 h-16 h)',
        'green' => 'Vert', 'orange' => 'Orange', 'red' => 'Rouge'];

    public function __construct(private readonly DashboardService $dashboard) {}

    public function options()
    {
        return $this->dashboard->options();
    }

    public function summary(Request $request)
    {
        return $this->dashboard->summary(Filters::fromRequest($request));
    }

    public function map(Request $request)
    {
        return $this->dashboard->map(Filters::fromRequest($request));
    }

    public function chemicals(Request $request)
    {
        return $this->dashboard->chemicals(Filters::fromRequest($request));
    }

    public function health(Request $request)
    {
        return $this->dashboard->health(Filters::fromRequest($request));
    }

    public function training(Request $request)
    {
        return $this->dashboard->training(Filters::fromRequest($request));
    }

    public function alerts()
    {
        return ['data' => Alert::join('risk_zones', 'risk_zones.id', 'alerts.zone_id')->orderByDesc('alert_date')
            ->limit(100)->get(['alerts.*', 'risk_zones.name as zone_name'])
            ->map(fn ($a) => [...$a->toApi(), 'zone' => $a->zone_name])];
    }

    public function export(Request $request)
    {
        $request->validate(['format' => 'nullable|in:csv,pdf']);
        $filters = Filters::fromRequest($request);
        $rows = $this->dashboard->export($filters);
        $name = "agrisafe-{$filters->from->toDateString()}-{$filters->to->toDateString()}";
        DB::table('access_logs')->insert(['actor_id' => $request->user()->id, 'action' => 'dashboard.export']);

        if ($request->input('format') === 'pdf') {
            return Pdf::loadView('exports.report', ['rows' => $rows, 'columns' => self::COLUMNS, 'filters' => $filters,
                'minimum' => config('agrisafe.min_cell_count')])->setPaper('a4', 'landscape')->download("$name.pdf");
        }

        return response()->streamDownload(function () use ($rows) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF"); // accents corrects dans Excel
            fputcsv($out, array_values(self::COLUMNS), ';', '"', '');
            foreach ($rows as $row) {
                fputcsv($out, array_map(fn ($key) => $row[$key] ?? 'données insuffisantes', array_keys(self::COLUMNS)), ';', '"', '');
            }
        }, "$name.csv", ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}
