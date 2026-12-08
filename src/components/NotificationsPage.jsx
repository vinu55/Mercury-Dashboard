
import React, { useMemo } from 'react';
import {
  Bell,
  CalendarDays,
  ChevronRight,
  Flame,
  Inbox,
} from 'lucide-react';

const parseDay = (value) => {
  if (!value || value === '—') return null;

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const formatDay = (value) =>
  parseDay(value)?.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }) || 'Date unavailable';

const getToday = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

export default function NotificationsPage({
  rows = [],
  events = [],
  onOpenService,
  onOpenCalendar,
}) {
  const notifications = useMemo(() => {
    const enquiryItems = rows
      .filter((row) => row.status === 'New' || row.urgency === 'High')
      .map((row) => ({
        id: `enquiry-${row.dbId}`,
        type: row.urgency === 'High' ? 'urgent' : 'enquiry',
        title:
          row.urgency === 'High'
            ? 'High priority enquiry'
            : 'New enquiry received',
        description: `${row.client} · ${row.job}`,
        detail: `${row.area} · ${row.id}`,
        date: row.date,
        action: () => onOpenService?.(row.area),
        actionLabel: 'View service area',
      }));

    const calendarItems = events
      .filter((event) => event.date && event.date >= getToday())
      .map((event) => ({
        id: `calendar-${event.id}`,
        type: 'calendar',
        title: event.title,
        description: event.notes || 'Scheduled calendar reminder',
        detail: event.location || 'Calendar reminder',
        date: event.date,
        action: onOpenCalendar,
        actionLabel: 'Open calendar',
      }));

    return [...enquiryItems, ...calendarItems].sort(
      (a, b) =>
        (parseDay(b.date)?.getTime() || 0) -
        (parseDay(a.date)?.getTime() || 0)
    );
  }, [rows, events, onOpenService, onOpenCalendar]);

  return (
    <section className="notifications-page">
      <div className="panel notifications-summary">
        <span className="notifications-summary-icon">
          <Bell size={18} />
        </span>

        <div>
          <h2>Notifications</h2>
          <p>
            High priority enquiries, new requests, and upcoming calendar
            reminders.
          </p>
        </div>

        <b>{notifications.length}</b>
      </div>

      <section className="panel notifications-list">
        <div className="notifications-list-heading">
          <div>
            <h3>Recent activity</h3>
            <p>
              {notifications.length} items need your attention or are coming
              up.
            </p>
          </div>
        </div>

        {notifications.length ? (
          notifications.map((item) => (
            <article
              className={`notification-item ${item.type}`}
              key={item.id}
            >
              <span className="notification-icon">
                {item.type === 'calendar' ? (
                  <CalendarDays size={17} />
                ) : item.type === 'urgent' ? (
                  <Flame size={17} />
                ) : (
                  <Inbox size={17} />
                )}
              </span>

              <div className="notification-copy">
                <div className="notification-title-row">
                  <b>{item.title}</b>
                  <span>{formatDay(item.date)}</span>
                </div>

                <p>{item.description}</p>
                <small>{item.detail}</small>
              </div>

              <button
                className="notification-action"
                onClick={item.action}
                disabled={!item.action}
                type="button"
              >
                {item.actionLabel}
                <ChevronRight size={14} />
              </button>
            </article>
          ))
        ) : (
          <div className="notifications-empty">
            <span>
              <Bell size={18} />
            </span>
            <b>You’re all caught up</b>
            <p>
              New enquiries and upcoming calendar reminders will appear here.
            </p>
          </div>
        )}
      </section>
    </section>
  );
}
