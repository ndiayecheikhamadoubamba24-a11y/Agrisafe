<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>AgriSafe : rapport anonymisé</title>
<style>
  body { font-family: "DejaVu Sans", sans-serif; font-size: 11px; color: #1c2b23; }
  h1 { color: #124A2F; font-size: 20px; margin: 0 0 4px; }
  .rule { height: 3px; width: 60px; background: #D9922B; margin: 8px 0 14px; }
  table { width: 100%; border-collapse: collapse; }
  th { background: #1F6B45; color: #fff; text-align: left; padding: 6px; }
  td { padding: 6px; border-bottom: 1px solid #d5ded8; }
  .muted { color: #5d6b63; }
</style>
</head>
<body>
  <h1>AgriSafe : rapport anonymisé</h1>
  <div>Du {{ $filters->from->format('d/m/Y') }} au {{ $filters->to->format('d/m/Y') }}</div>
  <div class="rule"></div>
  <table>
    <thead><tr>@foreach ($columns as $label)<th>{{ $label }}</th>@endforeach</tr></thead>
    <tbody>
    @forelse ($rows as $row)
      <tr>@foreach (array_keys($columns) as $key)
        <td @class(['muted' => $row[$key] === null])>{{ $row[$key] ?? 'insuffisant' }}</td>
      @endforeach</tr>
    @empty
      <tr><td colspan="{{ count($columns) }}">Aucune déclaration sur cette période.</td></tr>
    @endforelse
    </tbody>
  </table>
  <p class="muted">Un chiffre n'est affiché que s'il concerne au moins {{ $minimum }} personnes. AgriSafe est un outil de prévention, pas un avis médical.</p>
</body>
</html>
