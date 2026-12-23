import { useState } from 'react';
import { CircleMarker, MapContainer, Popup, Rectangle, TileLayer } from 'react-leaflet';
import type { Cell, MapData } from '../api';
import { useDashboard } from '../filters';
import { LEVEL_COLORS, LEVELS } from '../fr';
import { HIDDEN, Labeled, LevelTag, Load, Page, Section } from '../ui';

// Chaque risque a son propre plafond : on compare la part du maximum aux seuils 30 et 60 du score.
const METRICS = { overall: ['Risque global', 100], heat: ['Chaleur', 40], pesticides: ['Pesticides', 30] } as const;
type Metric = keyof typeof METRICS;

const level = (cell: Cell, metric: Metric) => {
  const share = (100 * (cell[metric] ?? 0)) / METRICS[metric][1];
  return share >= 60 ? 'red' : share >= 30 ? 'orange' : 'green';
};

export default function RiskMap() {
  const query = useDashboard<MapData>('map');
  const [metric, setMetric] = useState<Metric>('overall');
  return (
    <Page title="Zones à risque" intro="Risque moyen des journées déclarées, par carré d'environ 5 km. Les points montrent les villages et la chaleur prévue aujourd'hui."
      actions={<Labeled label="Type de risque"><select id="metric" className="field" value={metric} onChange={(e) => setMetric(e.target.value as Metric)}>
        {Object.entries(METRICS).map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}
      </select></Labeled>}>
      <div className="mb-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        {(['green', 'orange', 'red'] as const).map((l) => <LevelTag key={l} color={LEVEL_COLORS[l]}>{LEVELS[l]}</LevelTag>)}
        <LevelTag color="#9aa59e">{HIDDEN}</LevelTag>
      </div>
      <Load query={query}>{(d) => (
        <div className="grid gap-8">
          <MapContainer center={[12.95, -14.65]} zoom={9} className="isolate h-[min(62vh,560px)] rounded-md border border-line" scrollWheelZoom={false}>
            <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap" />
            {d.cells.map((c) => {
              const color = c.insufficient ? '#9aa59e' : LEVEL_COLORS[level(c, metric)];
              return (
                <Rectangle key={`${c.lat},${c.lng}`} bounds={[[c.lat, c.lng], [c.lat + c.size, c.lng + c.size]]} pathOptions={{ color, weight: 2, fillOpacity: 0.45 }}>
                  <Popup>{c.insufficient ? HIDDEN : <><strong>{METRICS[metric][0]} : {LEVELS[level(c, metric)].toLowerCase()}</strong><br />{c[metric]} points sur {METRICS[metric][1]}<br />{c.reports} déclarations</>}</Popup>
                </Rectangle>
              );
            })}
            {d.zones.map((z) => (
              <CircleMarker key={z.id} center={[z.lat, z.lng]} radius={7} pathOptions={{ color: '#fff', weight: 2, fillColor: '#124a2f', fillOpacity: 1 }}>
                <Popup><strong>{z.name}</strong><br />{z.heat_index === null ? 'Météo non disponible' : `Indice de chaleur : ${z.heat_index} °C`}</Popup>
              </CircleMarker>
            ))}
          </MapContainer>
          <Section title="Chaleur prévue aujourd'hui">
            <div className="overflow-x-auto"><table className="data">
              <thead><tr><th>Village</th><th>Température maximale</th><th>Indice de chaleur</th></tr></thead>
              <tbody>{d.zones.map((z) => (
                <tr key={z.id}><td>{z.name}</td><td>{z.temperature === null ? '–' : `${z.temperature} °C`}</td>
                  <td>{z.heat_index === null ? 'Non disponible' : `${z.heat_index} °C${z.stale ? ' (donnée ancienne)' : ''}`}</td></tr>
              ))}</tbody>
            </table></div>
          </Section>
        </div>
      )}</Load>
    </Page>
  );
}
