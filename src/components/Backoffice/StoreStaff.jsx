import { useEffect, useRef, useState } from 'react';
import api from '../../setupAxios';
import './StoreStaff.css';
import AttendanceHistory from './AttendanceHistory';
import WeeklyScheduleEditor, { ScheduleDay } from './WeeklyScheduleEditor';

const days = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const clock = (v) =>
  v === 1440 ? '24:00' : [Math.floor(v / 60), v % 60].map((n) => String(n).padStart(2, '0')).join(':');
function WorkerEditor({ worker, hours = [], onSave, onPin, onEmail, busy }) {
  const assignment = worker.assignment;
  const createSegment = (day, source) => {
    const opening = source || hours.find((h) => h.dayOfWeek === day);
    return { dayOfWeek: day, openTime: opening?.openTime ?? 540, closeTime: opening?.closeTime ?? 1020 };
  };
  const [name, setName] = useState(worker.name);
  const [email, setEmail] = useState(worker.email || '');
  const [active, setActive] = useState(assignment?.active ?? true);
  const [segments, setSegments] = useState(assignment?.segments || []);
  const [exceptions, setExceptions] = useState(assignment?.exceptions || []);
  const [date, setDate] = useState('');
  function addException() {
    if (!date || exceptions.some((x) => x.date === date)) return;
    setExceptions([...exceptions, { date, segments: [] }]);
    setDate('');
  }
  function exceptionSegments(date, rows) {
    setExceptions((items) => items.map((x) => (x.date === date ? { ...x, segments: rows } : x)));
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ active, segments, exceptions, name, email: email.trim(), revision: assignment?.revision || 0 });
      }}
    >
      <label>
        Nombre en la empresa
        <input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label>
        Correo electrónico (opcional)
        <input type="email" maxLength={254} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="persona@ejemplo.com" />
      </label>
      {assignment?.active && <div className="staff-email-tools">
        <button type="button" disabled={busy || !worker.pin || !email.trim() || email.trim() !== worker.email}
          onClick={onEmail} title={worker.email ? 'Enviar a ' + worker.email : 'Guarda primero el correo'}>Enviar PIN por correo</button>
        {email.trim() !== (worker.email || '') && <small>Guarda la ficha antes de enviar el PIN al nuevo correo.</small>}
      </div>}
      <label className="staff-check">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Asignación
        activa en esta tienda
      </label>
      <h3>Turnos semanales</h3>
      <p>La entrada requiere un turno dentro del horario de esta tienda. Se admite hasta dos horas antes del inicio. Si se adelanta más de 15 minutos, tendrás que revisarla.</p>
      {active && !segments.length && !exceptions.some(x => x.segments.length) &&
        <p className="staff-error">Sin turno semanal ni turno para una fecha, esta persona no podrá marcar la entrada.</p>}
      <WeeklyScheduleEditor rows={segments} onChange={setSegments} createRow={createSegment} disabled={busy} />
      <details className="staff-dateChanges">
        <summary>Cambios para una fecha{exceptions.length ? ' (' + exceptions.length + ')' : ''}</summary>
        <p>Para un día libre o un turno distinto al habitual. Los bloques de esa fecha sustituyen a los del horario semanal solo ese día. Sin bloques, la persona tiene el día libre.</p>
        <label>
          Fecha de entrada
          <input type="date" value={date} disabled={busy} onChange={(e) => setDate(e.target.value)} />
        </label>
        <button type="button" disabled={busy || !date || exceptions.some((x) => x.date === date)} onClick={addException}>
          Añadir fecha
        </button>
        {exceptions.map((x) => <div key={x.date} className="staff-dateChange">
          <ScheduleDay label={x.date.split('-').reverse().join('/')} rows={x.segments} disabled={busy}
            onChange={(rows) => exceptionSegments(x.date, rows)} emptyLabel="Día libre (sin turno)"
            createRow={() => {
              const { openTime, closeTime } = createSegment(new Date(x.date + 'T12:00:00Z').getUTCDay());
              return { openTime, closeTime };
            }} />
          <button type="button" disabled={busy} onClick={() => setExceptions(exceptions.filter((r) => r.date !== x.date))}>
            Quitar cambio del {x.date.split('-').reverse().join('/')}
          </button>
        </div>)}
      </details>
      <button className="staff-primary" disabled={busy}>Guardar ficha y horarios</button>
      {assignment?.active && (
        <button type="button" disabled={busy} onClick={onPin}>
          Restablecer PIN de la persona
        </button>
      )}
    </form>
  );
}

export default function StoreStaff({ store, onBack }) {
  const base = '/api/staff/' + store.id;
  const heading = useRef(null);
  const [tab, setTab] = useState('plantilla');
  const [data, setData] = useState(null);
  const [zone, setZone] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [copiedPin, setCopiedPin] = useState(null);
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState('');
  const [prefix, setPrefix] = useState('');
  const [company, setCompany] = useState(false);
  const [filter, setFilter] = useState({ prefix: '', company: false, after: 0 });
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const kind = tab === 'historial' ? 'historial' : 'plantilla';
  const reload = () => setRefresh((v) => v + 1);
  function fail(err) {
    if ([401, 403].includes(err.response?.status)) {
      setData(null);
      setPin('');
    }
    setError(err.response?.data?.error || 'No se pudo completar la operación.');
  }
  async function action(fn) {
    if (busy) return false;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await fn();
      return true;
    } catch (err) {
      fail(err);
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function copyPin(worker) {
    try {
      await navigator.clipboard.writeText(worker.pin);
      setCopiedPin(worker.id);
      setError('');
      setMessage('PIN de ' + worker.name + ' copiado.');
    } catch {
      setError('No se pudo copiar el PIN. Puedes seleccionar el número y copiarlo manualmente.');
    }
  }
  function roster(next) {
    setSelected('');
    setPin('');
    setFilter(next);
  }
  function edit(worker) {
    setSelected(String(worker.id));
    setAdding(false);
    setPin('');
    setMessage('');
    setTab('plantilla');
  }
  useEffect(() => {
    if (kind === 'historial') { setLoading(false); return; }
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const search = kind === 'plantilla' && (filter.company || filter.prefix || filter.after);
    setLoading(true);
    setError('');
    const request = search
      ? api.post(base + '/workers/search', filter, options)
      : api.get(base + '/workers', options);
    request.then(({ data: result }) => {
      if (controller.signal.aborted) return;
      setData(result);
      setZone(result.zone || '');
    }).catch((err) => {
      if (!controller.signal.aborted) fail(err);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [base, kind, refresh, filter]);
  const workers = data?.workers || [];
  const worker = workers.find((w) => String(w.id) === selected);
  const stateOf = (w) => w.assignment?.active ? 'En esta tienda' : w.assignment ? 'Baja en esta tienda' : 'Otra tienda';
  return (
    <section className="store-staff">
      <button className="staff-back" type="button" onClick={onBack}>Volver a la tienda</button>
      <div className="staff-heading">
        <div><h2 ref={heading} tabIndex={-1}>Personal</h2><p>Gestiona el equipo y los horarios de esta tienda.</p></div>
        <button className="staff-primary" type="button" disabled={busy} onClick={() => {
          setTab('plantilla'); setSelected(''); setAdding(true); setPin(''); setMessage('');
        }}>Añadir persona</button>
      </div>
      <nav className="staff-tabs" aria-label="Gestión de personal">
        {[['plantilla', 'Personal'], ['horarios', 'Horarios'], ['historial', 'Fichajes e incidencias']].map(([key, label]) => (
          <button key={key} type="button" aria-pressed={tab === key} onClick={() => {
            setTab(key); setSelected(''); setAdding(false); setPin(''); setMessage('');
          }}>{label}</button>
        ))}
      </nav>
      {error && <div className="staff-error" role="alert">{error} <button type="button" onClick={reload}>Reintentar</button></div>}
      {message && <p className="staff-feedback" role="status">{message}</p>}
      {pin && <div className="staff-pin" role="status">
        <div><strong>PIN de fichaje</strong><p>Entrégaselo a la persona. Puedes consultarlo junto a su nombre en la plantilla.</p></div>
        <strong className="staff-pin-value">{pin}</strong>
        <button type="button" onClick={() => setPin('')}>Ocultar PIN</button>
      </div>}
      {adding && <form className="staff-create" onSubmit={(e) => {
        e.preventDefault();
        action(async () => {
          const result = await api.post(base + '/workers', { name: name.trim(), email: email.trim() });
          setPin(result.data.pin); setSelected(String(result.data.workerId));
          setName(''); setEmail(''); setAdding(false);
          setPrefix(''); setCompany(false); setFilter({ prefix: '', company: false, after: Math.max(0, Number(result.data.workerId) - 1) });
          setMessage('Persona añadida. Ya puedes configurar sus horarios.');
          reload();
        });
      }}>
        <h3>Añadir persona a esta tienda</h3>
        <label>Nombre de la persona<input autoFocus required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre y apellidos" /></label>
        <label>Correo electrónico (opcional)<input type="email" maxLength={254} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="persona@ejemplo.com" /></label>
        <div className="staff-actions">
          <button className="staff-primary" disabled={busy || !name.trim()}>Crear persona y generar PIN</button>
          <button type="button" disabled={busy} onClick={() => setAdding(false)}>Cancelar</button>
        </div>
      </form>}
      {loading && <p className="staff-loading" role="status">Cargando personal…</p>}
      {kind === 'plantilla' && data && !worker && <>
        <form className="staff-search" onSubmit={(e) => { e.preventDefault(); roster({ prefix: prefix.trim(), company, after: 0 }); }}>
          <div className="staff-search-row">
            <label>Buscar persona<input value={prefix} maxLength={120} placeholder="Buscar por nombre" onChange={(e) => setPrefix(e.target.value)} /></label>
            <button disabled={busy}>Buscar</button>
          </div>
          <label className="staff-check"><input type="checkbox" checked={company} onChange={(e) => setCompany(e.target.checked)} />Incluir otras tiendas de la empresa</label>
        </form>
        {!loading && !workers.length && <div className="staff-empty">
          <div className="staff-empty-icon" aria-hidden="true">＋</div>
          <h3>{filter.prefix || filter.company ? 'No se encontraron personas' : 'Todavía no hay personal en esta tienda'}</h3>
          <p>{filter.prefix || filter.company ? 'Prueba con otro nombre o cambia la búsqueda.' : 'Añade la primera persona para asignarle sus horarios y generar su PIN de fichaje.'}</p>
        </div>}
        {tab === 'plantilla' && workers.length > 0 && <div className="staff-roster-scroll">
          <table className="staff-roster-table" aria-label="Plantilla de personal">
            <colgroup><col /><col className="staff-col-pin" /><col className="staff-col-shifts" /><col className="staff-col-edit" /></colgroup>
            <thead><tr><th scope="col">Nombre</th><th scope="col">PIN</th><th scope="col">Tramos</th><th scope="col">Edición</th></tr></thead>
            <tbody>{workers.map((w) => <tr key={w.id}>
              <th scope="row">{w.name}{!w.assignment?.active && <small className="staff-roster-state">{stateOf(w)}</small>}</th>
              <td className="staff-roster-pin">{w.pin ? <span className="staff-pin-copy"><span>{w.pin}</span><button type="button" className="staff-copy-button"
                aria-label={'Copiar PIN de ' + w.name} title={copiedPin === w.id ? 'PIN copiado' : 'Copiar PIN'} onClick={() => copyPin(w)} onBlur={() => setCopiedPin(null)}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  {copiedPin === w.id ? <path d="m5 12 4 4 10-10" /> : <><rect x="8" y="8" width="12" height="13" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></>}
                </svg>
              </button></span> : <span className="staff-roster-missing" title="Restablece el PIN desde la ficha para poder consultarlo">No disponible</span>}</td>
              <td className="staff-roster-count"><span aria-label={(w.assignment?.segments?.length || 0) + ' tramos semanales'}>{w.assignment?.segments?.length || 0}</span></td>
              <td><button type="button" onClick={() => edit(w)} aria-label={'Editar ficha de ' + w.name}>{w.assignment ? 'Editar' : 'Asignar'}</button></td>
            </tr>)}</tbody>
          </table>
        </div>}
        {tab === 'horarios' && workers.length > 0 && <div className="staff-week-scroll">
          <table className="staff-week">
            <caption>Horario semanal · personas de esta página</caption>
            <thead><tr><th>Persona</th>{[1, 2, 3, 4, 5, 6, 0].map((d) => <th key={d}>{days[d]}</th>)}</tr></thead>
            <tbody>{workers.map((w) => <tr key={w.id}>
              <th><button type="button" onClick={() => edit(w)} aria-label={'Editar ficha de ' + w.name}>{w.name} <span className="staff-person-pin">{w.pin ? '(PIN: ' + w.pin + ')' : '(PIN no disponible)'}</span></button>{!w.assignment?.active && <small>{stateOf(w)}</small>}</th>
              {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                const segments = w.assignment?.segments?.filter((r) => r.dayOfWeek === d) || [];
                return <td key={d}>{segments.length ? segments.map((r, i) => <span key={i}>{clock(r.openTime)}–{clock(r.closeTime % 1440)}{r.closeTime <= r.openTime && <small>Al día siguiente</small>}</span>) : '—'}</td>;
              })}
            </tr>)}</tbody>
          </table>
        </div>}
        <div className="staff-actions">
          {filter.after > 0 && <button type="button" disabled={loading} onClick={() => roster({ ...filter, after: 0 })}>Primera página</button>}
          {data.next && <button type="button" disabled={loading} onClick={() => roster({ ...filter, after: data.next })}>Siguientes personas</button>}
        </div>
      </>}
      {kind === 'plantilla' && worker && <div className="staff-editor">
        <button className="staff-back" type="button" onClick={() => { setSelected(''); setPin(''); }}>Volver a la plantilla</button>
        <h3>Ficha de {worker.name}</h3>
        {worker.pin ? <p className="staff-person-pin">PIN: {worker.pin}</p> : <p className="staff-pin-legacy">El PIN anterior sigue funcionando. Para poder consultarlo aquí, restablécelo una vez y entrega el nuevo PIN a la persona.</p>}
        <WorkerEditor key={worker.id + '-' + (worker.assignment?.revision || 0)} worker={worker} hours={data.hours} busy={busy}
          onSave={(payload) => action(async () => {
            await api.put(base + '/workers/' + worker.id, payload);
            setSelected(''); setAdding(false); setPin(''); setTab('plantilla');
            setMessage('Ficha y horarios guardados.'); reload();
            requestAnimationFrame(() => heading.current?.focus());
          })}
          onEmail={() => action(async () => {
            const result = await api.post(base + '/workers/' + worker.id + '/pin/email', {});
            setMessage('PIN enviado a ' + result.data.email + '.');
            requestAnimationFrame(() => heading.current?.focus());
          })}
          onPin={() => action(async () => {
            if (!window.confirm('¿Sustituir el PIN en todas sus tiendas?')) return;
            const nextPin = (await api.post(base + '/workers/' + worker.id + '/pin', {})).data.pin;
            setPin(nextPin);
            setData((current) => ({ ...current, workers: current.workers.map((w) => w.id === worker.id ? { ...w, pin: nextPin } : w) }));
          })}
        />
        {worker.assignment?.active && <details className="staff-deactivate">
          <summary>Baja de la persona</summary>
          <p>Para quitarla solo de esta tienda, desmarca su asignación en la ficha y guarda los cambios.</p>
          <button type="button" disabled={busy} onClick={() => action(async () => {
            if (!window.confirm('¿Dar de baja a ' + worker.name + ' en todas las tiendas de la empresa? Se conservarán sus fichajes.')) return;
            await api.post(base + '/workers/' + worker.id + '/deactivate', {});
            setSelected(''); setPin(''); setMessage('Persona dada de baja en la empresa.'); reload();
          })}>Dar de baja en toda la empresa</button>
        </details>}
      </div>}
      {kind === 'plantilla' && data && <details className="staff-settings">
        <summary>Horario de apertura y zona horaria</summary>
        <p>Los turnos deben quedar dentro del horario de apertura de esta tienda.</p>
        {data.hours.map((h, i) => <p key={i}>{days[h.dayOfWeek]} · {clock(h.openTime)}–{clock(h.closeTime)}</p>)}
        <form onSubmit={(e) => { e.preventDefault(); action(async () => {
          await api.put(base + '/zone', { zone }); setMessage('Zona horaria guardada.'); reload();
        }); }}>
          <label>Zona horaria de la tienda<input required placeholder="Europe/Madrid" value={zone} onChange={(e) => setZone(e.target.value)} /></label>
          <button disabled={busy}>Guardar zona horaria</button>
        </form>
      </details>}
      {tab === 'historial' && <AttendanceHistory key={store.id} store={store} />}
    </section>
  );
}
