import type { ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Summary } from '../api';
import { useDashboard } from '../filters';
import { day, LEVEL_COLORS, LEVELS } from '../fr';
import { Bars, Figure, HIDDEN, Load, Page, Section } from '../ui';

export default function Overview() {
  const query = useDashboard<Summary>('summary');
  return (
    <Page title="Vue d'ensemble">
      <Load query={query}>{(d) => (
        <div className="grid gap-10">
          <div className="grid gap-6 sm:grid-cols-3">
            <Figure label="Déclarations d'exposition" value={d.reports} />
            <Figure label="Travailleurs actifs" value={d.active_users} />
            <Figure label="Score de risque moyen" value={d.average_score} suffix=" / 100" />
          </div>
          <Section title="Niveau de risque des journées déclarées">
            <Bars rows={(['green', 'orange', 'red'] as const).map((l) => ({ label: LEVELS[l], value: d.levels[l], color: LEVEL_COLORS[l] }))} />
          </Section>
          <div className="grid gap-10 lg:grid-cols-2">
            <Section title="Déclarations par semaine" note="Semaine sans barre : aucune déclaration, ou données insuffisantes (voir le tableau).">
              <Chart><BarChart data={d.weeks}>
                {axes()}
                <Tooltip cursor={{ fill: '#eef4f0' }} labelFormatter={(v) => `Semaine du ${day(String(v))}`} />
                <Bar name="Déclarations" dataKey="reports" fill="#1f6b45" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
              </BarChart></Chart>
            </Section>
            <Section title="Score moyen par semaine" note="De 0 (aucun risque relevé) à 100.">
              <Chart><LineChart data={d.weeks}>
                {axes([0, 100])}
                <Tooltip labelFormatter={(v) => `Semaine du ${day(String(v))}`} />
                <Line name="Score moyen" dataKey="average_score" stroke="#1f6b45" strokeWidth={2} dot={{ r: 4, fill: '#1f6b45' }} isAnimationActive={false} />
              </LineChart></Chart>
            </Section>
          </div>
          <details>
            <summary className="cursor-pointer py-2 font-semibold text-leaf">Voir les chiffres par semaine</summary>
            <div className="overflow-x-auto"><table className="data">
              <thead><tr><th>Semaine du</th><th>Déclarations</th><th>Score moyen</th></tr></thead>
              <tbody>{d.weeks.map((w) => (
                <tr key={w.week}><td>{day(w.week)}</td><td>{w.insufficient ? HIDDEN : (w.reports ?? 0)}</td><td>{w.average_score ?? '–'}</td></tr>
              ))}</tbody>
            </table></div>
          </details>
        </div>
      )}</Load>
    </Page>
  );
}

const Chart = ({ children }: { children: ReactNode }) => <div className="h-64"><ResponsiveContainer>{children}</ResponsiveContainer></div>;

const axes = (domain?: [number, number]) => [
  <CartesianGrid key="grid" vertical={false} stroke="#d8e0da" />,
  <XAxis key="x" dataKey="week" tickFormatter={day} tick={{ fill: '#55645b', fontSize: 13 }} tickLine={false} axisLine={{ stroke: '#d8e0da' }} minTickGap={16} />,
  <YAxis key="y" width={36} domain={domain} allowDecimals={false} tick={{ fill: '#55645b', fontSize: 13 }} tickLine={false} axisLine={false} />,
];
