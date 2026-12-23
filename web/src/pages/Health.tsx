import type { Health as Data } from '../api';
import { useDashboard } from '../filters';
import { day, INCIDENTS, SEVERITIES, SYMPTOMS } from '../fr';
import { Bars, HIDDEN, Load, Page, Section } from '../ui';

const rows = (labels: Record<string, string>, values: Record<string, number | null>) =>
  Object.entries(labels).map(([key, label]) => ({ label, value: values[key] ?? null }));

export default function Health() {
  const query = useDashboard<Data>('health');
  return (
    <Page title="Symptômes et incidents" intro="Déclarés par les travailleurs eux-mêmes. Ce ne sont pas des diagnostics.">
      <Load query={query}>{(d) => (
        <div className="grid gap-10">
          <div className="grid gap-10 lg:grid-cols-3">
            <Section title="Symptômes"><Bars rows={rows(SYMPTOMS, d.symptoms)} /></Section>
            <Section title="Gravité des symptômes"><Bars rows={rows(SEVERITIES, d.severities)} /></Section>
            <Section title="Incidents"><Bars rows={rows(INCIDENTS, d.incidents)} /></Section>
          </div>
          <Section title="Par semaine">
            <div className="overflow-x-auto"><table className="data">
              <thead><tr><th>Semaine du</th><th>Symptômes</th><th>Incidents</th></tr></thead>
              <tbody>{d.weeks.map((w) => <tr key={w.week}><td>{day(w.week)}</td><td>{w.symptoms ?? HIDDEN}</td><td>{w.incidents ?? HIDDEN}</td></tr>)}</tbody>
            </table></div>
          </Section>
        </div>
      )}</Load>
    </Page>
  );
}
