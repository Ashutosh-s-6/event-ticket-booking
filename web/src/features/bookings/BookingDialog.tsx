import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ApiError, api, errorMessage } from "../../api/client";
import { Dialog } from "../../components/Dialog";
import { formatEventDate, formatPaise } from "../../format";
import type { Booking, EventRecord } from "../../types";

export function BookingDialog({ event, now, onClose, onInventoryChanged }: {
  event: EventRecord; now: number; onClose: () => void; onInventoryChanged: () => void;
}) {
  const [quantity, setQuantity] = useState("1");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState<Booking>();
  const count = Number(quantity);
  const started = Date.parse(event.startsAt) <= now;
  const validCount = Number.isInteger(count) && count >= 1 && count <= event.availableSeats;

  async function confirm(submission: FormEvent<HTMLFormElement>) {
    submission.preventDefault();
    if (busy || !validCount || Date.parse(event.startsAt) <= Date.now()) return;
    setBusy(true);
    setError("");
    try {
      const booking = await api<Booking>(`/api/events/${event.id}/book`, { method: "POST", body: { tickets: count } });
      setConfirmed(booking);
      onInventoryChanged();
    } catch (failure) {
      setError(errorMessage(failure));
      if (failure instanceof ApiError && failure.status === 409) onInventoryChanged();
    } finally {
      setBusy(false);
    }
  }

  if (confirmed) return (
    <Dialog key="confirmed" title="Booking confirmed" onClose={onClose}>
      <p className="confirmation-copy">You booked <strong>{confirmed.ticketCount} {confirmed.ticketCount === 1 ? "ticket" : "tickets"}</strong> for <strong>{event.name}</strong>.</p>
      <div className="dialog-actions">
        <button type="button" className="button button--secondary" onClick={onClose}>Done</button>
        <Link className="button button--primary" to="/bookings">View my bookings</Link>
      </div>
    </Dialog>
  );

  return (
    <Dialog key="choose" title="Book tickets" onClose={onClose} busy={busy}>
      <form className="form-stack" onSubmit={confirm}>
        <div className="booking-summary">
          <strong>{event.name}</strong>
          <p>{formatEventDate(event.startsAt)}</p>
          <p>{event.venue}</p>
        </div>
        <div className="quantity-row">
          <div><label htmlFor="tickets">Tickets</label><small>{event.availableSeats} available</small></div>
          <div className="stepper">
            <button type="button" aria-label="Remove one ticket" disabled={busy || !Number.isInteger(count) || count <= 1} onClick={() => setQuantity(String(count - 1))}>−</button>
            <input id="tickets" type="number" min={1} max={Math.max(1, event.availableSeats)} step={1}
              value={quantity} disabled={busy} inputMode="numeric" onChange={(input) => setQuantity(input.target.value)} />
            <button type="button" aria-label="Add one ticket" disabled={busy || !validCount || count >= event.availableSeats} onClick={() => setQuantity(String(count + 1))}>+</button>
          </div>
        </div>
        <div className="booking-total">
          Total <strong>{validCount ? formatPaise(BigInt(event.ticketPricePaise) * BigInt(count)) : "—"}</strong>
        </div>
        {error && <p className="inline-error" role="alert">{error}</p>}
        {started && !error && <p className="inline-error" role="alert">This event has already started.</p>}
        <div className="dialog-actions">
          <button type="button" className="button button--secondary" onClick={onClose} disabled={busy}>Go back</button>
          <button className="button button--primary" disabled={busy || started || !validCount}>{busy ? "Booking…" : "Confirm booking"}</button>
        </div>
      </form>
    </Dialog>
  );
}
