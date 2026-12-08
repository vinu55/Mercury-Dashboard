import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, MapPin, Plus, Trash2, X } from 'lucide-react';

const colors = [
  { name: 'Blue', value: '#76a9f7', soft: '#e7f0ff' },
  { name: 'Mint', value: '#65d6a0', soft: '#e5f8ee' },
  { name: 'Violet', value: '#aa8cf0', soft: '#f0eaff' },
  { name: 'Amber', value: '#f3c45d', soft: '#fff4d6' },
  { name: 'Rose', value: '#ed8fc2', soft: '#fde9f3' },
  { name: 'Coral', value: '#f28d7b', soft: '#ffebe7' },
];
const pad = (n) => String(n).padStart(2, '0');
const iso = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const fromIso = (value) => { const [y, m, d] = value.split('-').map(Number); return new Date(y, m - 1, d); };
const sameDay = (a, b) => a === b;
const monthLabel = (date) => date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
const shortDate = (value) => fromIso(value).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const periodLabel = (date, view) => {
  if (view === 'Day') {
    return date.toLocaleDateString('en-US', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }

  if (view === 'Week') {
    const start = new Date(date);
    start.setDate(date.getDate() - date.getDay());

    const end = new Date(start);
    end.setDate(start.getDate() + 6);

    if (start.getMonth() === end.getMonth()) {
      return `${start.toLocaleDateString('en-US', { month: 'long' })} ${start.getDate()} – ${end.getDate()}, ${start.getFullYear()}`;
    }

    return `${shortDate(iso(start))} – ${shortDate(iso(end))}`;
  }

  return monthLabel(date);
};

function MonthGrid({ date, events, selected, onSelect, compact = false }) {
  const year = date.getFullYear();
  const month = date.getMonth();
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - first.getDay());
  const days = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  return <div className={`cal-month-grid ${compact ? 'compact' : ''}`}>
    {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div className="cal-weekday" key={d}>{compact ? d.slice(0, 1) : d}</div>)}
    {days.map((day) => {
      const key = iso(day); const dayEvents = events.filter((e) => sameDay(e.date, key));
      return <button key={key} aria-pressed={selected === key} className={`cal-day ${day.getMonth() !== month ? 'outside' : ''} ${selected === key ? 'selected' : ''} ${key === iso(new Date()) ? 'today' : ''}`} onClick={() => onSelect(key)}>
        <span className="cal-day-number">{day.getDate()}</span>
        {dayEvents.length > 0 && <span className="cal-day-events">{dayEvents.slice(0, compact ? 4 : 3).map((event) => compact
          ? <i key={event.id} style={{ background: event.color }} title={event.title} />
          : <span key={event.id} className="cal-event-chip" style={{ '--event-color': event.color, '--event-soft': event.soft }}>{event.title}</span>)}</span>}
      </button>;
    })}
  </div>;
}

export function HomeCalendarWidget({ events = [], onOpen }) {
  const now = new Date();
  const [calendarDate, setCalendarDate] = useState(new Date(now.getFullYear(), now.getMonth(), 1));
  return <section className="panel home-project-calendar">
    <div className="home-project-calendar-heading"><div><h2>Calendar</h2><p>Important days at a glance</p></div><button className="calendar-open-link" onClick={onOpen}>Open calendar <ChevronRight size={14}/></button></div>
    <div className="home-cal-month"><b>{monthLabel(calendarDate)}</b><span><button aria-label="Previous month" onClick={() => setCalendarDate((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))}><ChevronLeft size={15}/></button><button aria-label="Next month" onClick={() => setCalendarDate((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))}><ChevronRight size={15}/></button></span></div>
    <MonthGrid date={calendarDate} events={events} selected="" onSelect={onOpen} compact />
    <div className="home-calendar-key"><i/>Saved calendar notes</div>
  </section>;
}

export default function CalendarPage({ events, setEvents, isAdmin, notify }) {
  const [date, setDate] = useState(new Date());
  const [selected, setSelected] = useState(iso(new Date()));
  const [view, setView] = useState('Month');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState({ title: '', date: iso(new Date()), time: '09:00', location: '', notes: '', color: colors[0].value });
  useEffect(() => {
    const closeOnEscape = (event) => { if (event.key === 'Escape' && formOpen) setFormOpen(false); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [formOpen]);
  const shift = (delta) => {
  const next = new Date(date);

  if (view === 'Month') {
    next.setDate(1);
    next.setMonth(next.getMonth() + delta);
  } else {
    next.setDate(
      next.getDate() + delta * (view === 'Week' ? 7 : 1)
    );

    setSelected(iso(next));
  }

  setDate(next);
};
  const openForm = (day = selected) => { setForm({ title: '', date: day, time: '09:00', location: '', notes: '', color: colors[0].value }); setFormOpen(true); };
 const save = (event) => {
  event.preventDefault();

  const title = form.title.trim();
  if (!title || !form.date) return;

  const palette = colors.find((c) => c.value === form.color) || colors[0];

  const newEvent = {
    ...form,
    title,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    soft: palette.soft,
  };

  setEvents((current) =>
    [...current, newEvent].sort((a, b) =>
      `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)
    )
  );

  setSelected(form.date);
  setDate(fromIso(form.date));
  setFormOpen(false);
  notify?.('Calendar note saved');
};
  const remove = (id) => { setEvents((current) => current.filter((event) => event.id !== id)); notify?.('Calendar note removed'); };
const rangeDates = useMemo(() => {
  const start = new Date(date);

  if (view === 'Week') {
    start.setDate(start.getDate() - start.getDay());
  }

  if (view === 'Day') {
    return [start];
  }

  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(start);
    day.setDate(start.getDate() + i);
    return day;
  });
}, [date, view]);
  const visibleEvents = useMemo(() => {
  return events
    .filter((event) => {
      if (view === 'Month') {
        const eventDate = fromIso(event.date);

        return (
          eventDate.getMonth() === date.getMonth() &&
          eventDate.getFullYear() === date.getFullYear()
        );
      }

      return rangeDates.some((day) => iso(day) === event.date);
    })
    .sort((a, b) => {
      const dateCompare = a.date.localeCompare(b.date);

      if (dateCompare !== 0) return dateCompare;

      return (a.time || '').localeCompare(b.time || '');
    });
}, [events, date, view, rangeDates]);
  const setToday = () => {
  const today = new Date();
  setDate(today);
  setSelected(iso(today));
};
  return <div className="calendar-page">
    <section className="calendar-workspace panel">
      <div className="calendar-sidebar">
        <div className="calendar-profile"><span className="calendar-avatar">ME</span><span><b>Mercury Energy</b><small>Review planner</small></span><span className="calendar-count">{events.length}</span></div>
        <div className="mini-calendar"><div className="mini-calendar-heading"><b>{monthLabel(date)}</b><span><button aria-label="Previous month" onClick={() => shift(-1)}><ChevronLeft size={14}/></button><button aria-label="Next month" onClick={() => shift(1)}><ChevronRight size={14}/></button></span></div><MonthGrid date={date} events={events} selected={selected} onSelect={(day) => { setSelected(day); setDate(fromIso(day)); }} compact /></div>
        <div className="selected-day-card"><div className="selected-day-kicker">SELECTED DATE</div><h3>{shortDate(selected)}</h3><div className="selected-day-events">{events.filter((event) => event.date === selected).length ? events.filter((event) => event.date === selected).map((event) => <div className="selected-event" key={event.id}><i style={{ background: event.color }} /><span><b>{event.title}</b><small>{event.time || 'All day'}</small></span></div>) : <p>No notes for this date.</p>}</div></div>
        <div className="calendar-legend"><b>Note colors</b>{colors.slice(0, 4).map((color) => <span key={color.name}><i style={{ background: color.value }} />{color.name}</span>)}</div>
      </div>
      <div className="calendar-main">
        <div className="calendar-toolbar"><div><span className="calendar-toolbar-icon"><CalendarDays size={18}/></span><h2>{periodLabel(date, view)}</h2></div><div className="calendar-toolbar-controls"><div className="calendar-views">{['Month', 'Week', 'Day'].map((mode) => <button key={mode} aria-pressed={view === mode} className={view === mode ? 'active' : ''} onClick={() => {
  setView(mode);
  setDate(fromIso(selected));
}}>{mode}</button>)}</div><button className="calendar-arrow" aria-label="Previous period" onClick={() => shift(-1)}><ChevronLeft size={17}/></button><button className="calendar-today" onClick={setToday}>Today</button><button className="calendar-arrow" aria-label="Next period" onClick={() => shift(1)}><ChevronRight size={17}/></button>{isAdmin && <button className="button button-primary calendar-create" onClick={() => openForm()}><Plus size={15}/> New note</button>}</div></div>
        {view === 'Month' ? <MonthGrid date={date} events={events} selected={selected} onSelect={(day) => { setSelected(day); if (!day.startsWith(`${date.getFullYear()}-${pad(date.getMonth() + 1)}`)) setDate(fromIso(day)); }} /> : <div className={`calendar-time-grid ${view.toLowerCase()}`}>
          {rangeDates.map((day) => <div className={`time-day ${iso(day) === selected ? 'current' : ''}`} key={iso(day)}><button
  className="time-day-heading"
  onClick={() => {
    setSelected(iso(day));
    setDate(new Date(day));
  }}
><small>{day.toLocaleDateString('en-US', { weekday: 'short' })}</small><b>{day.getDate()}</b></button><div className="time-day-events">{events.filter((event) => event.date === iso(day)).map((event) => <article className="time-event" style={{ '--event-color': event.color, '--event-soft': event.soft }} key={event.id}><b>{event.title}</b><small>{event.time || 'All day'}</small></article>)}</div></div>)}
        </div>}
        <div className="calendar-agenda"><div className="agenda-title"><div><span className="selected-day-kicker">NOTES & REMINDERS</span><h3>{view === 'Month' ? 'This month' : shortDate(selected)}</h3></div><span>{visibleEvents.length} items</span></div>
          {visibleEvents.length ? <div className="agenda-list">{visibleEvents.map((event) => <article className="agenda-item" key={event.id}><span className="agenda-date" style={{ '--event-color': event.color }}>{shortDate(event.date).split(',')[0]}<b>{fromIso(event.date).getDate()}</b></span><i className="agenda-color" style={{ background: event.color }} /><div className="agenda-copy"><b>{event.title}</b><small><Clock3 size={12}/>{event.time || 'All day'}{event.location && <><MapPin size={12}/>{event.location}</>}</small>{event.notes && <p>{event.notes}</p>}</div>{isAdmin && <button className="agenda-delete" onClick={() => remove(event.id)} aria-label={`Delete ${event.title}`}><Trash2 size={15}/></button>}</article>)}</div> : <div className="agenda-empty">No calendar notes in this view. {isAdmin && <button onClick={() => openForm(selected)}>Add a reminder</button>}</div>}
        </div>
      </div>
    </section>
    {formOpen && <div className="calendar-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setFormOpen(false); }}><form className="calendar-modal" onSubmit={save}><div className="calendar-modal-head"><div><span className="selected-day-kicker">FUTURE REVIEW</span><h2>Add calendar note</h2></div><button type="button" className="modal-close" onClick={() => setFormOpen(false)} aria-label="Close"><X size={18}/></button></div><label>Title<input autoFocus value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="e.g. Review Q4 boiler proposal" required maxLength={100}/></label><div className="calendar-form-row"><label>Date<input type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} required/></label><label>Time<input type="time" value={form.time} onChange={(event) => setForm({ ...form, time: event.target.value })}/></label></div><label>Location <span className="optional-label">Optional</span><input value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} placeholder="Office, site, or online"/></label><label>Notes <span className="optional-label">Optional</span><textarea rows="3" value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} placeholder="Add context for the future review"/></label><fieldset className="color-field"><legend>Calendar color</legend><div className="calendar-color-options">{colors.map((color) => <button key={color.value} type="button" title={color.name} aria-label={`${color.name} color`} aria-pressed={form.color === color.value} className={form.color === color.value ? 'selected' : ''} style={{ '--swatch': color.value }} onClick={() => setForm({ ...form, color: color.value })}/>)}</div></fieldset><div className="calendar-modal-actions"><button type="button" className="button button-secondary" onClick={() => setFormOpen(false)}>Cancel</button><button className="button button-primary" type="submit"><Plus size={15}/> Save note</button></div></form></div>}
  </div>;
}
