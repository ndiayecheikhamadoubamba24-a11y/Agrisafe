import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { RiskRules, WhoClass } from '@shared/risk';
import { type FormEvent, useState } from 'react';
import { get, type Module, type Places, type Product, send, type Slide, type UserRow } from '../api';
import { CLASSES, LANGS, ROLES } from '../fr';
import { ErrorNote, Labeled, Load, Page, Section } from '../ui';

const TABS = { products: 'Produits', modules: 'Formation', rules: 'Règles du score', users: 'Comptes', places: 'Villages et coopératives' };
type Tab = keyof typeof TABS;

export default function Admin() {
  const [tab, setTab] = useState<Tab>('products');
  const Panel = { products: Products, modules: Modules, rules: Rules, users: Users, places: PlacesPanel }[tab];
  return (
    <Page title="Administration">
      <div role="tablist" className="mb-8 flex gap-1 overflow-x-auto border-b border-line">
        {(Object.keys(TABS) as Tab[]).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={t === tab} onClick={() => setTab(t)}
            className={`h-11 shrink-0 cursor-pointer border-b-3 px-4 font-semibold ${t === tab ? 'border-amber text-forest' : 'border-transparent text-muted hover:text-forest'}`}>{TABS[t]}</button>
        ))}
      </div>
      <Panel />
    </Page>
  );
}

/** Enregistre puis recharge les listes concernées. */
function useSave(done: () => void, ...keys: string[]) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ method, path, body }: { method: 'POST' | 'PUT'; path: string; body: unknown }) => send<unknown>(method, path, body),
    onSuccess: async () => {
      done();
      await Promise.all([...keys, 'options'].map((key) => client.invalidateQueries({ queryKey: [key] })));
    },
  });
}

const Buttons = ({ pending, cancel }: { pending: boolean; cancel: () => void }) => (
  <div className="flex gap-3"><button className="btn" disabled={pending}>Enregistrer</button><button type="button" className="btn-quiet" onClick={cancel}>Annuler</button></div>
);

// ---------------------------------------------------------------- Produits
type ProductDraft = Omit<Product, 'id'> & { id?: number };

function Products() {
  const query = useQuery({ queryKey: ['products'], queryFn: () => get<{ data: Product[] }>('admin/products') });
  const [draft, setDraft] = useState<ProductDraft | null>(null);
  const save = useSave(() => setDraft(null), 'products');
  const edit = (change: Partial<ProductDraft>) => setDraft((d) => d && { ...d, ...change });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (draft) save.mutate({ method: draft.id ? 'PUT' : 'POST', path: draft.id ? `admin/products/${draft.id}` : 'admin/products', body: draft });
  };
  if (draft) return (
    <form onSubmit={submit} className="grid max-w-xl gap-4">
      <h2 className="text-xl font-bold">{draft.id ? 'Modifier le produit' : 'Nouveau produit'}</h2>
      <Labeled label="Nom vendu sur place"><input id="p-name" className="field" required maxLength={120} value={draft.name} onChange={(e) => edit({ name: e.target.value })} /></Labeled>
      <Labeled label="Substance active"><input id="p-sub" className="field" value={draft.active_substance ?? ''} onChange={(e) => edit({ active_substance: e.target.value || null })} /></Labeled>
      <Labeled label="Classe de danger OMS"><select id="p-class" className="field" value={draft.who_class} onChange={(e) => edit({ who_class: e.target.value as WhoClass })}>
        {Object.entries(CLASSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Labeled>
      <Labeled label="Délai avant de revenir au champ (heures, selon l'étiquette)"><input id="p-hours" className="field" type="number" min={0} max={2160} value={draft.reentry_hours ?? ''} onChange={(e) => edit({ reentry_hours: e.target.value === '' ? null : Number(e.target.value) })} /></Labeled>
      <Labeled label="Notes"><textarea id="p-notes" className="field h-24 py-2" maxLength={500} value={draft.notes ?? ''} onChange={(e) => edit({ notes: e.target.value || null })} /></Labeled>
      <label className="flex items-center gap-2"><input id="p-active" type="checkbox" className="size-5" checked={draft.active} onChange={(e) => edit({ active: e.target.checked })} />Proposé dans l'application</label>
      {save.isError && <ErrorNote message={save.error.message} />}
      <Buttons pending={save.isPending} cancel={() => setDraft(null)} />
    </form>
  );
  return (
    <>
      <button type="button" className="btn mb-4" onClick={() => setDraft({ name: '', active_substance: null, who_class: 'unknown', reentry_hours: null, notes: null, active: true })}>Ajouter un produit</button>
      <Load query={query}>{({ data }) => <div className="overflow-x-auto"><table className="data">
        <thead><tr><th>Produit</th><th>Classe OMS</th><th>Réentrée</th><th>État</th><th /></tr></thead>
        <tbody>{data.map((p) => <tr key={p.id}><td className="font-semibold">{p.name}</td><td>{CLASSES[p.who_class]}</td><td>{p.reentry_hours === null ? 'À renseigner' : `${p.reentry_hours} h`}</td><td>{p.active ? 'Proposé' : 'Retiré'}</td><td><button type="button" className="btn-quiet" onClick={() => setDraft(p)}>Modifier</button></td></tr>)}</tbody>
      </table></div>}</Load>
    </>
  );
}

// ---------------------------------------------------------------- Formation
type ModuleDraft = Omit<Module, 'id' | 'audios'> & { id?: number };

function Modules() {
  const query = useQuery({ queryKey: ['modules'], queryFn: () => get<{ data: Module[] }>('admin/modules') });
  const [draft, setDraft] = useState<ModuleDraft | null>(null);
  const save = useSave(() => setDraft(null), 'modules');
  const audio = useSave(() => undefined, 'modules');
  const edit = (change: Partial<ModuleDraft>) => setDraft((d) => d && { ...d, ...change });
  const slide = (i: number, change: Partial<Slide>) => edit({ slides: draft!.slides.map((s, j) => (j === i ? { ...s, ...change } : s)) });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (draft) save.mutate({ method: draft.id ? 'PUT' : 'POST', path: draft.id ? `admin/modules/${draft.id}` : 'admin/modules', body: draft });
  };
  const upload = (module: Module, lang: string, file?: File) => {
    if (!file) return;
    const body = new FormData();
    body.set('lang', lang);
    body.set('audio', file);
    audio.mutate({ method: 'POST', path: `admin/modules/${module.id}/audio`, body });
  };

  if (draft) return (
    <form onSubmit={submit} className="grid max-w-2xl gap-4">
      <h2 className="text-xl font-bold">{draft.id ? 'Modifier le module' : 'Nouveau module'}</h2>
      <div className="grid gap-4 sm:grid-cols-[6rem_1fr_7rem]">
        <Labeled label="Image"><input id="m-icon" className="field" required maxLength={8} value={draft.icon} onChange={(e) => edit({ icon: e.target.value })} /></Labeled>
        <Labeled label="Titre"><input id="m-title" className="field" required maxLength={80} value={draft.title} onChange={(e) => edit({ title: e.target.value })} /></Labeled>
        <Labeled label="Ordre"><input id="m-pos" className="field" type="number" min={0} value={draft.position} onChange={(e) => edit({ position: Number(e.target.value) })} /></Labeled>
      </div>
      {!draft.id && <Labeled label="Identifiant (lettres minuscules et tirets)"><input id="m-slug" className="field" required pattern="[a-z0-9\-]+" value={draft.slug} onChange={(e) => edit({ slug: e.target.value })} /></Labeled>}
      <h3 className="font-bold">Écrans : une phrase courte par écran</h3>
      {draft.slides.map((s, i) => (
        <div key={i} className="grid grid-cols-[4.5rem_1fr_auto] gap-2">
          <input id={`s-icon-${i}`} aria-label={`Image de l'écran ${i + 1}`} className="field" required maxLength={8} value={s.icon} onChange={(e) => slide(i, { icon: e.target.value })} />
          <input id={`s-text-${i}`} aria-label={`Texte de l'écran ${i + 1}`} className="field min-w-0" required maxLength={160} value={s.text} onChange={(e) => slide(i, { text: e.target.value })} />
          <button type="button" className="btn-quiet" disabled={draft.slides.length === 1} onClick={() => edit({ slides: draft.slides.filter((_, j) => j !== i) })}>Retirer</button>
        </div>
      ))}
      <button type="button" className="btn-quiet justify-self-start" disabled={draft.slides.length >= 12} onClick={() => edit({ slides: [...draft.slides, { icon: '', text: '' }] })}>Ajouter un écran</button>
      <label className="flex items-center gap-2"><input id="m-active" type="checkbox" className="size-5" checked={draft.active} onChange={(e) => edit({ active: e.target.checked })} />Visible dans l'application</label>
      {save.isError && <ErrorNote message={save.error.message} />}
      <Buttons pending={save.isPending} cancel={() => setDraft(null)} />
    </form>
  );
  return (
    <>
      <button type="button" className="btn mb-4" onClick={() => setDraft({ slug: '', position: 99, title: '', icon: '', slides: [{ icon: '', text: '' }], active: true })}>Ajouter un module</button>
      {audio.isError && <ErrorNote message={audio.error.message} />}
      <Load query={query}>{({ data }) => <ul className="grid gap-6">{data.map((m) => (
        <li key={m.id} className="border-t border-line pt-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-3xl" aria-hidden>{m.icon}</span>
            <div className="mr-auto"><div className="font-bold">{m.title}{!m.active && ' (masqué)'}</div><div className="text-sm text-muted">{m.slides.length} écrans</div></div>
            <button type="button" className="btn-quiet" onClick={() => setDraft(m)}>Modifier</button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2 text-sm">{Object.entries(LANGS).map(([lang, label]) => {
            const current = m.audios.find((a) => a.lang === lang);
            return (
              <label key={lang} className="cursor-pointer rounded-md border border-line px-3 py-2.5 hover:bg-mist focus-within:outline-2 focus-within:outline-amber">
                <strong>{label}</strong> : {current ? `audio de ${Math.ceil(current.size_bytes / 1024)} Ko, remplacer` : 'ajouter un audio'}
                <input id={`audio-${m.id}-${lang}`} type="file" accept=".m4a,.mp3" className="sr-only" onChange={(e) => { upload(m, lang, e.target.files?.[0]); e.target.value = ''; }} />
              </label>
            );
          })}</div>
        </li>
      ))}</ul>}</Load>
    </>
  );
}

// ---------------------------------------------------------------- Règles
type AlertRules = Record<'orange' | 'red' | 'jump' | 'work_start' | 'work_end' | 'red_from' | 'red_until' | 'tomorrow_from' | 'tomorrow_until' | 'daily_max' | 'sms_delay_minutes', number>;
interface Settings { risk_rules: { value: RiskRules; version: number }; alert_rules: { value: AlertRules; version: number } }

const RISK_FIELDS: [string, [string, string][]][] = [
  ['Points de chaleur (indice en °C)', [['heat.bands.0.points', '27 à 32'], ['heat.bands.1.points', '32 à 39'], ['heat.bands.2.points', '39 à 52'], ['heat.bands.3.points', 'Plus de 52']]],
  ['Points de soleil (11 h à 16 h)', [['sun.bands.0.points', 'Moins de 2 h'], ['sun.bands.1.points', '2 à 4 h'], ['sun.bands.2.points', 'Plus de 4 h']]],
  ['Points de pesticides', [['pesticides.classes.Ia', 'Classe Ia'], ['pesticides.classes.Ib', 'Classe Ib'], ['pesticides.classes.II', 'Classe II'], ['pesticides.classes.III', 'Classe III'], ['pesticides.classes.U', 'Classe U'], ['pesticides.classes.unknown', 'Inconnue'], ['pesticides.missing_epi', 'Équipement manquant'], ['pesticides.reentry_not_respected', 'Réentrée trop tôt']]],
  ['Points de symptômes', [['symptoms.severity.1', 'Léger'], ['symptoms.severity.2', 'Modéré'], ['symptoms.severity.3', 'Sévère']]],
  ['Plafonds', [['heat.max', 'Chaleur'], ['sun.max', 'Soleil'], ['pesticides.max', 'Pesticides'], ['symptoms.max', 'Symptômes']]],
  ['Seuils des niveaux', [['levels.orange', 'Orange à partir de'], ['levels.red', 'Rouge à partir de']]],
];
const ALERT_FIELDS: [string, [string, string][]][] = [
  ['Seuils (indice de chaleur, °C)', [['orange', 'Forte chaleur (orange)'], ['red', 'Danger (rouge)'], ['jump', 'Annonce de la veille : degrés de plus que la semaine']]],
  ['Heures de travail étudiées', [['work_start', 'Début'], ['work_end', 'Fin']]],
  ['Heures d\'envoi', [['red_from', 'Rouge : dès'], ['red_until', 'Rouge : jusqu\'à'], ['tomorrow_from', 'Orange : dès'], ['tomorrow_until', 'Orange : jusqu\'à']]],
  ['Limites', [['daily_max', 'Alertes par personne et par jour'], ['sms_delay_minutes', 'Attente avant le SMS (minutes)']]],
];

const read = (value: unknown, path: string): number => path.split('.').reduce<unknown>((v, k) => (v as Record<string, unknown>)[k], value) as number;
function write<T>(value: T, path: string, next: number): T {
  const copy = structuredClone(value);
  const keys = path.split('.');
  const parent = keys.slice(0, -1).reduce<unknown>((v, k) => (v as Record<string, unknown>)[k], copy) as Record<string, number>;
  parent[keys.at(-1)!] = next;
  return copy;
}

function Rules() {
  const query = useQuery({ queryKey: ['settings'], queryFn: () => get<Settings>('admin/settings') });
  return (
    <>
      <p className="mb-6 max-w-[70ch] rounded-md bg-amber/15 px-4 py-3">Valeurs de départ, à faire valider par un spécialiste en santé au travail avant le pilote. Un changement s'applique aux nouveaux calculs, et chaque score garde la version des règles utilisée.</p>
      <Load query={query}>{(d) => (
        <div className="grid gap-12">
          <RuleForm key={`r${d.risk_rules.version}`} title="Score de risque" name="risk_rules" version={d.risk_rules.version} initial={d.risk_rules.value} groups={RISK_FIELDS} />
          <RuleForm key={`a${d.alert_rules.version}`} title="Alertes chaleur" name="alert_rules" version={d.alert_rules.version} initial={d.alert_rules.value} groups={ALERT_FIELDS} />
        </div>
      )}</Load>
    </>
  );
}

function RuleForm<T>({ title, name, version, initial, groups }: { title: string; name: string; version: number; initial: T; groups: [string, [string, string][]][] }) {
  const [value, setValue] = useState(initial);
  const save = useSave(() => undefined, 'settings');
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate({ method: 'PUT', path: `admin/settings/${name}`, body: { value } }); };
  return (
    <form onSubmit={submit}>
      <h2 className="text-xl font-bold">{title} <span className="text-base font-normal text-muted">version {version}</span></h2>
      <div className="mt-4 grid gap-6 md:grid-cols-2">{groups.map(([label, fields]) => (
        <fieldset key={label} className="border-t border-line pt-3"><legend className="pr-3 font-semibold">{label}</legend>
          <div className="grid gap-2">{fields.map(([path, text]) => (
            <label key={path} className="flex items-center justify-between gap-4 text-sm">{text}
              <input id={`${name}.${path}`} className="field w-24 text-right" type="number" step="0.5" min={0} max={1000} required value={Number.isNaN(read(value, path)) ? '' : read(value, path)} onChange={(e) => setValue(write(value, path, e.target.valueAsNumber))} />
            </label>
          ))}</div>
        </fieldset>
      ))}</div>
      {save.isError && <ErrorNote message={save.error.message} />}
      <button className="btn mt-6" disabled={save.isPending || JSON.stringify(value) === JSON.stringify(initial)}>Enregistrer</button>
    </form>
  );
}

// ---------------------------------------------------------------- Comptes
interface UserDraft { id?: number; phone: string; name: string; role: string; zone_id: number | null; cooperative_id: number | null }

function Users() {
  const [role, setRole] = useState('');
  const [phone, setPhone] = useState('');
  const [search, setSearch] = useState('');
  const query = useQuery({ queryKey: ['users', role, search], queryFn: () => get<{ data: UserRow[] }>(`admin/users?${new URLSearchParams({ ...(role && { role }), ...(search && { phone: search }) })}`) });
  const places = useQuery({ queryKey: ['places'], queryFn: () => get<Places>('admin/places') });
  const [draft, setDraft] = useState<UserDraft | null>(null);
  const save = useSave(() => setDraft(null), 'users');
  const edit = (change: Partial<UserDraft>) => setDraft((d) => d && { ...d, ...change });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    const { id, phone: number, ...body } = draft;
    save.mutate(id ? { method: 'PUT', path: `admin/users/${id}`, body } : { method: 'POST', path: 'admin/users', body: { ...body, phone: number } });
  };
  const id = (value: string) => (value ? Number(value) : null);

  if (draft) return (
    <form onSubmit={submit} className="grid max-w-xl gap-4">
      <h2 className="text-xl font-bold">{draft.id ? `Modifier le compte ${draft.phone}` : 'Nouveau compte'}</h2>
      {!draft.id && <Labeled label="Téléphone"><input id="u-phone" className="field" type="tel" required value={draft.phone} onChange={(e) => edit({ phone: e.target.value })} /></Labeled>}
      <Labeled label="Nom (facultatif)"><input id="u-name" className="field" maxLength={80} value={draft.name} onChange={(e) => edit({ name: e.target.value })} /></Labeled>
      <Labeled label="Rôle"><select id="u-role" className="field" value={draft.role} onChange={(e) => edit({ role: e.target.value })}>{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Labeled>
      <Labeled label="Village"><select id="u-zone" className="field" value={draft.zone_id ?? ''} onChange={(e) => edit({ zone_id: id(e.target.value) })}><option value="">Aucun</option>{places.data?.zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select></Labeled>
      <Labeled label="Coopérative"><select id="u-coop" className="field" required={draft.role === 'cooperative'} value={draft.cooperative_id ?? ''} onChange={(e) => edit({ cooperative_id: id(e.target.value) })}><option value="">Aucune</option>{places.data?.cooperatives.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Labeled>
      {save.isError && <ErrorNote message={save.error.message} />}
      <Buttons pending={save.isPending} cancel={() => setDraft(null)} />
    </form>
  );
  return (
    <>
      <form className="mb-4 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); setSearch(phone); }}>
        <Labeled label="Rôle"><select id="f-role" className="field" value={role} onChange={(e) => setRole(e.target.value)}><option value="">Tous</option>{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Labeled>
        <Labeled label="Numéro complet"><input id="f-phone" className="field" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Labeled>
        <button className="btn-quiet">Chercher</button>
        <button type="button" className="btn sm:ml-auto" onClick={() => setDraft({ phone: '', name: '', role: 'facilitator', zone_id: null, cooperative_id: null })}>Ajouter un compte</button>
      </form>
      <Load query={query}>{({ data }) => data.length === 0 ? <p className="text-muted">Aucun compte trouvé.</p> : <div className="overflow-x-auto"><table className="data">
        <thead><tr><th>Nom</th><th>Téléphone</th><th>Rôle</th><th>Village</th><th /></tr></thead>
        <tbody>{data.map((u) => <tr key={u.id}><td>{u.name ?? 'Sans nom'}</td><td>{u.phone ?? 'Sans téléphone'}</td><td>{ROLES[u.role]}</td><td>{places.data?.zones.find((z) => z.id === u.zone_id)?.name ?? '–'}</td>
          <td><button type="button" className="btn-quiet" onClick={() => setDraft({ id: u.id, phone: u.phone ?? '', name: u.name ?? '', role: u.role, zone_id: u.zone_id, cooperative_id: u.cooperative_id })}>Modifier</button></td></tr>)}</tbody>
      </table></div>}</Load>
      <p className="mt-3 text-sm text-muted">Les 50 comptes les plus récents. Chaque consultation est enregistrée dans le journal d'accès.</p>
    </>
  );
}

// ---------------------------------------------------------------- Villages
function PlacesPanel() {
  const query = useQuery({ queryKey: ['places'], queryFn: () => get<Places>('admin/places') });
  const [zone, setZone] = useState({ name: '', lat: '', lng: '' });
  const [coop, setCoop] = useState({ name: '', zone_id: '' });
  const saveZone = useSave(() => setZone({ name: '', lat: '', lng: '' }), 'places');
  const saveCoop = useSave(() => setCoop({ name: '', zone_id: '' }), 'places');
  return (
    <Load query={query}>{(d) => (
      <div className="grid gap-10 lg:grid-cols-2">
        <Section title="Villages" note="La météo et les alertes sont calculées pour chaque village.">
          <table className="data mb-5"><tbody>{d.zones.map((z) => <tr key={z.id}><td className="font-semibold">{z.name}</td><td>{z.lat.toFixed(3)}, {z.lng.toFixed(3)}</td></tr>)}</tbody></table>
          <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); saveZone.mutate({ method: 'POST', path: 'admin/zones', body: { name: zone.name, lat: Number(zone.lat), lng: Number(zone.lng) } }); }}>
            <Labeled label="Nom du village"><input id="z-name" className="field" required value={zone.name} onChange={(e) => setZone({ ...zone, name: e.target.value })} /></Labeled>
            <div className="grid grid-cols-2 gap-3">
              <Labeled label="Latitude"><input id="z-lat" className="field min-w-0" type="number" step="any" min={-90} max={90} required value={zone.lat} onChange={(e) => setZone({ ...zone, lat: e.target.value })} /></Labeled>
              <Labeled label="Longitude"><input id="z-lng" className="field min-w-0" type="number" step="any" min={-180} max={180} required value={zone.lng} onChange={(e) => setZone({ ...zone, lng: e.target.value })} /></Labeled>
            </div>
            {saveZone.isError && <ErrorNote message={saveZone.error.message} />}
            <button className="btn" disabled={saveZone.isPending}>Ajouter le village</button>
          </form>
        </Section>
        <Section title="Coopératives" note="Un compte « Coopérative » ne voit que les chiffres de ses membres.">
          {d.cooperatives.length === 0 ? <p className="mb-5 text-muted">Aucune coopérative pour le moment.</p>
            : <table className="data mb-5"><tbody>{d.cooperatives.map((c) => <tr key={c.id}><td className="font-semibold">{c.name}</td><td>{d.zones.find((z) => z.id === c.zone_id)?.name}</td></tr>)}</tbody></table>}
          <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); saveCoop.mutate({ method: 'POST', path: 'admin/cooperatives', body: { name: coop.name, zone_id: coop.zone_id ? Number(coop.zone_id) : null } }); }}>
            <Labeled label="Nom de la coopérative"><input id="c-name" className="field" required value={coop.name} onChange={(e) => setCoop({ ...coop, name: e.target.value })} /></Labeled>
            <Labeled label="Village"><select id="c-zone" className="field" value={coop.zone_id} onChange={(e) => setCoop({ ...coop, zone_id: e.target.value })}><option value="">Aucun</option>{d.zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select></Labeled>
            {saveCoop.isError && <ErrorNote message={saveCoop.error.message} />}
            <button className="btn" disabled={saveCoop.isPending}>Ajouter la coopérative</button>
          </form>
        </Section>
      </div>
    )}</Load>
  );
}
