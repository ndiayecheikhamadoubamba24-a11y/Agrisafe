import type { WhoClass } from '@shared/risk';
import type { Chemicals as Data } from '../api';
import { useDashboard } from '../filters';
import { CLASSES, EPI_LABELS } from '../fr';
import { Bars, Figure, Load, Page, Section } from '../ui';

export default function Chemicals() {
  const query = useDashboard<Data>('chemicals');
  return (
    <Page title="Risques chimiques" intro="Produits déclarés, équipements portés et délais avant de revenir au champ.">
      <Load query={query}>{(d) => (
        <div className="grid gap-10">
          <div className="grid gap-6 sm:grid-cols-2">
            <Figure label="Utilisations de produits déclarées" value={d.uses} />
            <Figure label="Délais de réentrée respectés" value={d.reentry_respected} suffix=" %" />
          </div>
          <div className="grid gap-10 lg:grid-cols-2">
            <Section title="Équipements portés" note="Part des utilisations où l'équipement est porté.">
              <Bars max={100} suffix=" %" rows={Object.entries(EPI_LABELS).map(([key, label]) => ({ label, value: d.epi[key] ?? null }))} />
            </Section>
            <Section title="Classe de danger (OMS)">
              <Bars rows={(Object.keys(CLASSES) as WhoClass[]).map((c) => ({ label: CLASSES[c], value: d.classes[c] }))} />
            </Section>
          </div>
          <Section title="Produits les plus utilisés"><Bars rows={d.products.map((p) => ({ label: p.name, value: p.count }))} /></Section>
        </div>
      )}</Load>
    </Page>
  );
}
