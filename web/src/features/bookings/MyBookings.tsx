import { useState } from "react";
import { Link } from "react-router-dom";
import { api, errorMessage } from "../../api/client";
import { useResource } from "../../api/use-resource";
import { Dialog } from "../../components/Dialog";
import { LoadError, Loading, PageState } from "../../components/States";
import { formatEventDate, formatPaise } from "../../format";
import type { Booking } from "../../types";
import { useNow } from "../../use-now";

function CancelDialog({ booking, onClose, onCancelled }: {
  booking: Booking; onClose: () => void; onCancelled: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function cancel() {
    setBusy(true);
    setError("");
    try {
      await api<Booking>(`/api/bookings/${booking.id}/cancel`, { method: "POST" });
      onCancelled();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title="Cancel booking?" onClose={onClose} busy={busy}>
      <p className="confirmation-copy">Your {booking.ticketCount === 1 ? "ticket" : "tickets"} for <strong>{booking.event.name}</strong> will be released.</p>
      {error && <p className="inline-error" role="alert">{error}</p>}
      <div className="dialog-actions">
        <button type="button" className="button button--secondary" disabled={busy} onClick={onClose}>Keep booking</button>
        <button type="button" className="button button--danger" disabled={busy} onClick={cancel}>{busy ? "Cancelling…" : "Confirm cancellation"}</button>
      </div>
    </Dialog>
  );
}

export function MyBookings() {
  const { state, reload } = useResource<Booking[]>("/api/bookings/me");
  const [selected, setSelected] = useState<Booking>();
  const [notice, setNotice] = useState("");
  const now = useNow();

  return (
    <main id="main-content" className="shell workspace-page">
      <header className="page-heading">
        <div><h1>My bookings</h1><p>View your tickets and manage upcoming bookings.</p></div>
        {state.status === "ready" && state.data.length > 0 && <Link className="button button--secondary" to="/">Browse events</Link>}
      </header>
      {notice && <p className="inline-success page-notice" role="status">{notice}</p>}
      {state.status === "loading" && <Loading label="Loading your bookings…" />}
      {state.status === "error" && <LoadError message={state.message} retry={reload} />}
      {state.status === "ready" && (state.data.length === 0 ? (
        <PageState title="No bookings yet" action={<Link className="button button--primary" to="/">Browse events</Link>}>
          Tickets you book will appear here.
        </PageState>
      ) : (
        <div className="booking-list">
          {state.data.map((booking) => {
            const cancelled = booking.status === "CANCELLED";
            const canCancel = !cancelled && Date.parse(booking.event.startsAt) > now;
            return (
              <article className="booking-card" key={booking.id}>
                <span className="ticket-stamp" aria-hidden="true">w</span>
                <div className="booking-event">
                  <time className="event-date" dateTime={booking.event.startsAt}>{formatEventDate(booking.event.startsAt)}</time>
                  <h2>{booking.event.name}</h2>
                  <p>{booking.event.venue}</p>
                </div>
                <div className="booking-meta">
                  <span className={`status-tag ${cancelled ? "status-tag--muted" : "status-tag--success"}`}>{cancelled ? "Cancelled" : "Confirmed"}</span>
                  <p>{booking.ticketCount} {booking.ticketCount === 1 ? "ticket" : "tickets"} · <strong>{formatPaise(booking.totalPricePaise)}</strong></p>
                </div>
                {canCancel && <button className="button button--secondary" type="button" onClick={() => { setSelected(booking); setNotice(""); }}>Cancel booking</button>}
              </article>
            );
          })}
        </div>
      ))}
      {selected && <CancelDialog booking={selected} onClose={() => setSelected(undefined)}
        onCancelled={() => { setSelected(undefined); setNotice("Booking cancelled."); reload(); }} />}
    </main>
  );
}
