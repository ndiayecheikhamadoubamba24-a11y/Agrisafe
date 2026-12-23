import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { type AlertRow, get, send } from '../api';
import { useOptions } from '../filters';
import { day, LEVEL_COLORS } from '../fr';
import { ErrorNote, Labeled, LevelTag, Load, Page, Section } from '../ui';

const KIND = { red: 'Rouge : danger aujourd\'hui', orange: 'Orange : prévention pour demain', green: '' };

export default function Alerts({ admin }: { admin: boolean }) {
  const query = useQuery({ queryKey: ['alerts'], queryFn: () => get<{ data: AlertRow[] }>('dashboard/alerts') });
  return (
    <Page title="Alertes chaleur" intro="Créées automatiquement à partir de la météo, chaque heure. Orange annonce le lendemain, rouge concerne le jour même.">
      <div className="grid gap-10">
        {admin && <NewAlert />}
        <Load query={query}>{({ data }) => data.length === 0 ? <p className="text-muted">Aucune alerte pour le moment.</p> : (
          <div className="overflow-x-auto"><table className="data">
            <thead><tr><th>Jour</th><th>Village</th><th>Niveau</th><th>Indice de chaleur</th></tr></thead>
            <tbody>{data.map((a) => (
              <tr key={a.id}><td>{day(a.date)}</td><td>{a.zone}</td><td><LevelTag color={LEVEL_COLORS[a.level]}>{KIND[a.level]}</LevelTag></td>
                <td>{a.heat_index === null ? 'Alerte manuelle' : `${a.heat_index} °C${a.stale ? ' (donnée ancienne)' : ''}`}</td></tr>
            ))}</tbody>
          </table></div>
        )}</Load>
      </div>
    </Page>
  );
}

function NewAlert() {
  const zones = useOptions().data?.zones ?? [];
  const client = useQueryClient();
  const [zone, setZone] = useState('');
  const [level, setLevel] = useState<'orange' | 'red'>('orange');
  const create = useMutation({
    mutationFn: () => send('POST', 'admin/alerts', { zone_id: Number(zone), level }),
    onSuccess: () => { setZone(''); return client.invalidateQueries({ queryKey: ['alerts'] }); },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const name = zones.find((z) => String(z.id) === zone)?.name;
    if (window.confirm(`Envoyer cette alerte à tous les travailleurs de ${name} ?`)) create.mutate();
  };
  return (
    <Section title="Envoyer une alerte manuelle" note="Une alerte rouge peut déclencher des SMS payants.">
      <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
        <Labeled label="Village"><select id="alert-zone" className="field" required value={zone} onChange={(e) => setZone(e.target.value)}>
          <option value="">Choisir</option>{zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
        </select></Labeled>
        <Labeled label="Niveau"><select id="alert-level" className="field" value={level} onChange={(e) => setLevel(e.target.value as 'orange' | 'red')}>
          <option value="orange">{KIND.orange}</option><option value="red">{KIND.red}</option>
        </select></Labeled>
        <button className="btn" disabled={create.isPending}>Envoyer</button>
      </form>
      {create.isError && <ErrorNote message={create.error.message} />}
    </Section>
  );
}
