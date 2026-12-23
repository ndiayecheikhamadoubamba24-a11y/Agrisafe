import type { Training as Data } from '../api';
import { useDashboard } from '../filters';
import { Bars, Figure, Load, Page, Section } from '../ui';

export default function Training() {
  const query = useDashboard<Data>('training');
  return (
    <Page title="Formation" intro="Objectif du projet : au moins 60 % des modules terminés.">
      <Load query={query}>{(d) => (
        <div className="grid gap-10">
          <Figure label="Travailleurs suivis" value={d.users} />
          <Section title="Travailleurs ayant terminé chaque module" note="Depuis le début, sans tenir compte de la période choisie.">
            <Bars max={100} suffix=" %" rows={d.modules.map((m) => ({ label: m.title, value: m.completion }))} />
          </Section>
        </div>
      )}</Load>
    </Page>
  );
}
