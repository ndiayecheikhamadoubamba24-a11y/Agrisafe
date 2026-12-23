import { useMutation } from '@tanstack/react-query';
import { download } from '../api';
import { useFilters } from '../filters';
import { ErrorNote, Page } from '../ui';

export default function Exports() {
  const { query } = useFilters();
  const run = useMutation({ mutationFn: (format: 'csv' | 'pdf') => download(`dashboard/export?${query}&format=${format}`, `agrisafe.${format}`) });
  return (
    <Page title="Exports" intro="Un tableau par semaine et par village, avec les filtres choisis ci-dessus : déclarations, score moyen, heures au soleil et niveaux de risque.">
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn" disabled={run.isPending} onClick={() => run.mutate('csv')}>Télécharger en CSV (Excel)</button>
        <button type="button" className="btn-quiet" disabled={run.isPending} onClick={() => run.mutate('pdf')}>Télécharger en PDF</button>
      </div>
      {run.isError && <ErrorNote message={run.error.message} />}
      <p className="mt-4 text-sm text-muted">Chaque téléchargement est enregistré dans le journal d'accès.</p>
    </Page>
  );
}
