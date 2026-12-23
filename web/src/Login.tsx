import { type FormEvent, useState } from 'react';
import { send, type Session } from './api';
import { ErrorNote, Labeled } from './ui';

const ALLOWED = ['cooperative', 'institution', 'admin'];

export function Login({ onLogin }: { onLogin: (session: Session) => void }) {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (step === 'phone') {
        const result = await send<{ debug_code?: string }>('POST', 'auth/otp/request', { phone });
        setCode(result.debug_code ?? ''); // rempli en développement seulement
        setStep('code');
      } else {
        const result = await send<{ token: string; user: { role: string } }>('POST', 'auth/otp/verify', { phone, code, device: 'web' });
        if (!ALLOWED.includes(result.user.role)) throw new Error('Ce compte n\'a pas accès au tableau de bord. Utilisez l\'application mobile.');
        onLogin({ token: result.token, role: result.user.role });
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="flex flex-col justify-between gap-10 bg-forest p-8 text-white lg:p-14">
        <div className="flex items-center gap-3 text-2xl font-bold"><img src="/logo.svg" alt="" className="size-12 rounded-lg bg-white p-1" />AgriSafe</div>
        <p className="max-w-[18ch] text-4xl leading-tight font-bold lg:text-5xl">Prévenir la chaleur et les pesticides aux champs.</p>
        <p className="max-w-[55ch] text-white/85">Tableau de bord des coopératives et des institutions. Aucune identité, aucun numéro et aucune position exacte n'y apparaissent.</p>
      </div>
      <form onSubmit={submit} className="m-auto grid w-full max-w-sm gap-4 p-8">
        <h1 className="text-2xl font-bold text-forest">Connexion</h1>
        <Labeled label="Numéro de téléphone">
          <input id="phone" className="field" type="tel" autoComplete="tel" required autoFocus disabled={step === 'code'} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="77 000 00 00" />
        </Labeled>
        {step === 'code' && (
          <Labeled label="Code à 6 chiffres reçu par SMS">
            <input id="code" className="field text-xl tracking-widest" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required autoFocus value={code} onChange={(e) => setCode(e.target.value)} />
          </Labeled>
        )}
        {error && <ErrorNote message={error} />}
        <button className="btn" disabled={busy}>{step === 'phone' ? 'Recevoir un code' : 'Entrer'}</button>
        {step === 'code' && <button type="button" className="btn-quiet" onClick={() => { setStep('phone'); setCode(''); setError(''); }}>Changer de numéro</button>}
      </form>
    </div>
  );
}
