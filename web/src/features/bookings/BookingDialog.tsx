import { useState, type FormEvent, type RefObject } from "react";
import { Link } from "react-router-dom";
import { ApiError, api, errorMessage } from "../../api/client";
import { Dialog } from "../../components/Dialog";
import { formatEventDate, formatPaise } from "../../format";
import type { Booking, EventRecord } from "../../types";
import { readBookingAttempt, saveBookingAttempt } from "./booking-attempt";

export function BookingDialog({ event, now, onClose, onInventoryChanged, storageKey, fallbackFocus }: {
  event: EventRecord; now: number; onClose: () => void; onInventoryChanged: () => void;
  storageKey: string; fallbackFocus: RefObject<HTMLElement | null>;
}) {
  const [pending, setPending] = useState(() => readBookingAttempt(storageKey));
  const [quantity, setQuantity] = useState(() => String(pending?.tickets ?? 1));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState<Booking>();
  const count = Number(quantity);
  const started = Date.parse(event.startsAt) <= now;
  const validCount = Number.isInteger(count) && count >= 1 && count <= event.availableSeats;

  function clearAttempt() {
    saveBookingAttempt(storageKey);
    setPending(undefined);
  }

  async function confirm(submission: FormEvent<HTMLFormElement>) {
    submission.preventDefault();
    if (busy || (!pending && (!validCount || Date.parse(event.startsAt) <= Date.now()))) return;
    setBusy(true);
    setError("");
    try {
      const attempt = pending ?? { key: crypto.randomUUID(), tickets: count };
      saveBookingAttempt(storageKey, attempt);
      setPending(attempt);
      const booking = await api<Booking>(`/api/events/${event.id}/book`, {
        method: "POST", body: { tickets: attempt.tickets }, idempotencyKey: attempt.key,
      });
      clearAttempt();
      setConfirmed(booking);
      onInventoryChanged();
    } catch (failure) {
      if (failure instanceof ApiError && [400, 404, 409].includes(failure.status)) {
        clearAttempt();
        setError(errorMessage(failure));
        if (failure.status === 409) onInventoryChanged();
      } else {
        setError("We couldn't confirm your booking. Retry this attempt or check My Bookings.");
      }
    } finally {
      setBusy(false);
    }
  }

  if (confirmed) return (
    <Dialog key="confirmed" title={confirmed.status === "CANCELLED" ? "Booking already cancelled" : "Booking confirmed"}
      onClose={onClose} fallbackFocus={fallbackFocus}>
      <p className="confirmation-copy">{confirmed.status === "CANCELLED"
        ? <>This booking for <strong>{event.name}</strong> was already cancelled.</>
        : <>You booked <strong>{confirmed.ticketCount} {confirmed.ticketCount === 1 ? "ticket" : "tickets"}</strong> for <strong>{event.name}</strong>.</>}
      </p>
      <div className="dialog-actions">
        <button type="button" className="button button--secondary" onClick={onClose}>Done</button>
        <Link className="button button--primary" to="/bookings">View my bookings</Link>
      </div>
    </Dialog>
  );

  return (
    <Dialog key="choose" title={pending && !busy ? "Retry booking" : "Book tickets"}
      onClose={onClose} busy={busy} fallbackFocus={fallbackFocus}>
      <form className="form-stack" onSubmit={confirm}>
        <div className="booking-summary">
          <strong>{event.name}</strong>
          <p>{formatEventDate(event.startsAt)}</p>
          <p>{event.venue}</p>
        </div>
        {pending ? <p className="confirmation-copy">
          This attempt was for {pending.tickets} {pending.tickets === 1 ? "ticket" : "tickets"}. Check <Link to="/bookings">My Bookings</Link> before starting a new booking.
        </p> : <><div className="quantity-row">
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
        </div></>}
        {error && <p className="inline-error" role="alert">{error}</p>}
        {started && !pending && !error && <p className="inline-error" role="alert">This event has already started.</p>}
        <div className="dialog-actions">
          {pending && !started && event.availableSeats > 0
            ? <button type="button" className="button button--secondary" disabled={busy} onClick={() => {
                clearAttempt();
                setQuantity("1");
                setError("");
              }}>Start a new booking</button>
            : <button type="button" className="button button--secondary" onClick={onClose} disabled={busy}>Go back</button>}
          <button className="button button--primary" disabled={busy || (!pending && (started || !validCount))}>
            {busy ? "Booking…" : pending ? "Retry booking" : "Confirm booking"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
