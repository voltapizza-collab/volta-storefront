import { useEffect, useState } from 'react';
import api from '../setupAxios';
import '../styles/StorePauseHistory.css';

const copy = {
  es: ['Historial de pausas', 'Volver', 'Actualizar', 'Cargando pausas…', 'No se pudo consultar el historial.', 'Todavía no hay pausas registradas.', 'Pausa', 'Reanudación', 'En pausa', 'Nuevos', 'Pagos previos', 'Pedidos online confirmados durante la pausa. Los pagos previos se iniciaron antes y se confirmaron después de pausar.', 'Creado', 'Confirmado', 'Efectivo', 'Pago previo', 'Nuevo pedido', 'Ver anteriores', 'Inicio desconocido. Datos desde', 'Sin pedidos confirmados', 'Última consulta', 'Registro incompleto. No se pueden verificar los pedidos.'],
  en: ['Pause history', 'Back', 'Refresh', 'Loading pauses…', 'Could not load history.', 'No pauses recorded yet.', 'Paused', 'Resumed', 'Paused now', 'New orders', 'Earlier payments', 'Online orders confirmed during the pause. Earlier payments started before the pause and were confirmed during it.', 'Created', 'Confirmed', 'Cash', 'Earlier payment', 'New order', 'Show older pauses', 'Start unknown. Records from', 'No confirmed orders', 'Last checked', 'Incomplete record. Orders cannot be verified.'],
  it: ['Cronologia pause', 'Indietro', 'Aggiorna', 'Caricamento…', 'Cronologia non disponibile.', 'Nessuna pausa registrata.', 'Pausa', 'Ripresa', 'In pausa', 'Nuovi', 'Pagamenti precedenti', 'Ordini online confermati durante la pausa. I pagamenti precedenti sono iniziati prima della pausa e confermati durante la pausa.', 'Creato', 'Confermato', 'Contanti', 'Pagamento precedente', 'Nuovo ordine', 'Mostra precedenti', 'Inizio sconosciuto. Dati dal', 'Nessun ordine confermato', 'Ultima verifica', 'Dati incompleti. Impossibile verificare gli ordini.'],
  fr: ['Historique des pauses', 'Retour', 'Actualiser', 'Chargement…', 'Historique indisponible.', 'Aucune pause enregistrée.', 'Pause', 'Reprise', 'En pause', 'Nouvelles commandes', 'Paiements antérieurs', 'Commandes en ligne confirmées pendant la pause. Les paiements antérieurs ont été lancés avant la pause puis confirmés pendant celle-ci.', 'Création', 'Confirmation', 'Espèces', 'Paiement antérieur', 'Nouvelle commande', 'Voir les précédentes', 'Début inconnu. Données depuis le', 'Aucune commande confirmée', 'Dernière consultation', 'Historique incomplet. Vérification des commandes impossible.'],
  pt: ['Histórico de pausas', 'Voltar', 'Atualizar', 'A carregar…', 'Histórico indisponível.', 'Ainda não há pausas registadas.', 'Pausa', 'Retoma', 'Em pausa', 'Novos', 'Pagamentos anteriores', 'Pedidos online confirmados durante a pausa. Os pagamentos anteriores começaram antes da pausa e foram confirmados durante a mesma.', 'Criado', 'Confirmado', 'Dinheiro', 'Pagamento anterior', 'Novo pedido', 'Ver anteriores', 'Início desconhecido. Dados desde', 'Sem pedidos confirmados', 'Última consulta', 'Registo incompleto. Não é possível verificar os pedidos.'],
};
const localeFor = language => String(language || 'es').toLowerCase().split('-')[0];
export const pauseHistoryTitle = language => (copy[localeFor(language)] || copy.es)[0];

export default function StorePauseHistory({ storeId, language, onBack }) {
  const locale = localeFor(language);
  const [title, back, refresh, loading, failure, empty, start, end, active, fresh, prior,
    help, created, confirmed, cash, previous, current, more, unknown, none, checked, gap] = copy[locale] || copy.es;
  const [request, setRequest] = useState({ before: null });
  const [history, setHistory] = useState(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    let live = true;
    setBusy(true);
    setError(false);
    api.get(`/api/stores/${storeId}/operations-pause/history`, {
      params: request.before ? { before: request.before } : {},
    }).then(({ data }) => {
      if (!live) return;
      if (data?.storeId !== Number(storeId) || !Array.isArray(data.pauses)) throw new Error('Invalid history');
      setHistory(old => request.before && old?.storeId === data.storeId
        ? { ...old, next: data.next, pauses: [...old.pauses, ...data.pauses] } : data);
    }).catch(() => { if (live) setError(true); }).finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
  }, [storeId, request]);
  const data = history?.storeId === Number(storeId) ? history : null;
  const clock = data && new Intl.DateTimeFormat(copy[locale] ? locale : 'es', {
    timeZone: data.timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  const stamp = value => <time dateTime={value}>{clock.format(new Date(value))}</time>;
  return <section className="pauseHistory" aria-label={title}>
    <div className="pauseHistory-tools">
      <button type="button" onClick={onBack} autoFocus>‹ {back}</button>
      <button type="button" disabled={busy} onClick={() => setRequest({ before: null })}>{refresh}</button>
    </div>
    <h3>{title}</h3>
    {busy && <p role="status">{loading}</p>}
    {error && <p role="alert">{failure}</p>}
    {data && <>
      <strong>{data.storeName}</strong>
      <p>{checked} · {stamp(data.asOf)} · {data.timeZone}</p>
      {!data.pauses.length ? <p>{empty}</p> : <p>{help}</p>}
      {data.pauses.map(pause => <article key={pause.id} className="pauseHistory-row">
        {!pause.incomplete && !pause.resumedAt && <strong className="pauseHistory-open">{active}</strong>}
        {(!pause.incomplete || pause.startKnown) && <div>{pause.startKnown ? start : unknown} · {stamp(pause.startedAt)}</div>}
        {pause.resumedAt && <div>{end} · {stamp(pause.resumedAt)}</div>}
        {pause.incomplete ? <p>{gap}</p> : pause.orders.length === 0 ? <p>{none}</p> : <>
          <div className="pauseHistory-counts">
            <strong className={pause.newOrders ? 'pauseHistory-alert' : ''}>{fresh} · {pause.newOrders}</strong>
            <strong>{prior} · {pause.prior}</strong>
          </div>
          {pause.orders.map(order => <div key={order.code} className="pauseHistory-order">
            <strong>{order.code} · {order.method === 'cash' ? cash : 'Stripe'}</strong>
            <span className={order.prior ? '' : 'pauseHistory-alert'}>{order.prior ? previous : current}</span>
            <div>{created} · {stamp(order.createdAt)}</div>
            <div>{confirmed} · {stamp(order.confirmedAt)}</div>
          </div>)}
        </>}
      </article>)}
      {data.next && <button type="button" disabled={busy} onClick={() => setRequest({before:data.next})}>{more}</button>}
    </>}
  </section>;
}
