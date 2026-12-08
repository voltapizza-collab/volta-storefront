import { useState } from 'react';

const week = [1, 2, 3, 4, 5, 6, 0];
const names = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const defaultRow = (day, source) => ({
  dayOfWeek: day, openTime: source?.openTime ?? 540, closeTime: source?.closeTime ?? 1020,
});

function TimeControl({ value, label, context, end, onChange, disabled }) {
  const hour = Math.floor(value / 60), minute = value % 60;
  const minuteOptions = hour === 24 ? [0] : [...new Set([0, 15, 30, 45, minute])].sort((a, b) => a - b);
  return <div className="sc-hoursTimeGroup">
    <span className="sc-hoursTimeLabel">{label}</span>
    <div className="sc-hoursTimeControls">
      <select aria-label={context + ': ' + label.toLowerCase() + ', hora'} value={hour} disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value) * 60 + (Number(e.target.value) === 24 ? 0 : minute))}>
        {Array.from({ length: end ? 25 : 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')}</option>)}
      </select>
      <span aria-hidden="true">:</span>
      <select aria-label={context + ': ' + label.toLowerCase() + ', minutos'} value={minute} disabled={disabled}
        onChange={(e) => onChange(hour * 60 + Number(e.target.value))}>
        {minuteOptions.map((m) => <option key={m} value={m}>{String(m).padStart(2, '0')}</option>)}
      </select>
    </div>
  </div>;
}

export function ScheduleDay({ label, rows, onChange, createRow, startLabel = 'Entrada', endLabel = 'Salida',
  addLabel = '+ Añadir bloque', removeLabel = 'Eliminar bloque', emptyLabel = 'Sin turno',
  overnightLabel = 'Termina al día siguiente', disabled = false }) {
  return <section className="sc-hoursDay" aria-label={label}>
    <div className="sc-hoursDayHead">
      <strong>{label}</strong>
      <button className="table-btn edit" type="button" disabled={disabled} onClick={() => onChange([...rows, createRow()])}>{addLabel}</button>
    </div>
    {!rows.length && <div className="sc-hoursEmpty">{emptyLabel}</div>}
    {rows.map((row, i) => {
      const context = label + ', bloque ' + (i + 1);
      const change = (field, value) => onChange(rows.map((r, index) => index === i ? { ...r, [field]: value } : r));
      return <div className="sc-hoursRow" key={row.id ?? i}>
        <TimeControl label={startLabel} value={row.openTime} context={context} onChange={(v) => change('openTime', v)} disabled={disabled} />
        <span className="sc-hoursArrow" aria-hidden="true">→</span>
        <TimeControl label={endLabel} value={row.closeTime} context={context} end onChange={(v) => change('closeTime', v)} disabled={disabled} />
        <button className="table-btn table-btn-icon danger" type="button" disabled={disabled}
          aria-label={removeLabel + ': ' + context} onClick={() => onChange(rows.filter((_, index) => index !== i))}>×</button>
        {(row.closeTime === 1440 || row.closeTime <= row.openTime) && <small className="sc-hoursOvernight">{overnightLabel}</small>}
      </div>;
    })}
  </section>;
}

export default function WeeklyScheduleEditor({ rows, onChange, createRow = defaultRow,
  dayLabel = (day) => names[day], applyLabel = 'Aplicar a todos los días',
  applyHint = 'Copia los bloques del lunes al resto de días.', disabled = false, ...labels }) {
  const [copied, setCopied] = useState(false);
  const monday = rows.filter((r) => r.dayOfWeek === 1);
  function copyMonday() {
    onChange(week.flatMap((day) => day === 1 ? monday : monday.map((row) => createRow(day, row))));
    setCopied(true);
  }
  return <div className="sc-weeklyEditor">
    <div className="sc-modalToolbar sc-weeklyToolbar">
      <button className={'sc-btn ghost' + (copied ? ' sc-btn-active' : '')} type="button" disabled={disabled || !monday.length} onClick={copyMonday}>{applyLabel}</button>
      {applyHint && <small>{applyHint}</small>}
    </div>
    <div className="sc-hoursGrid">
      {week.map((day) => <ScheduleDay key={day} label={dayLabel(day)} rows={rows.filter((r) => r.dayOfWeek === day)}
        onChange={(next) => { setCopied(false); onChange([...rows.filter((r) => r.dayOfWeek !== day), ...next]); }}
        createRow={() => createRow(day)} disabled={disabled} {...labels} />)}
    </div>
  </div>;
}
