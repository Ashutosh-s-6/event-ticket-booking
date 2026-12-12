import { useState, type FormEvent } from "react";
import { ApiError, api, errorMessage } from "../../api/client";
import { Dialog } from "../../components/Dialog";
import { rupeesToPaise } from "../../format";
import { categories, type EventRecord } from "../../types";

const istOffsetMilliseconds = 330 * 60 * 1000;
const maxSeats = 2_147_483_647;

function dateInput(value: string) {
  return new Date(Date.parse(value) + istOffsetMilliseconds).toISOString().slice(0, 16);
}

export function EventForm({ event, onClose, onSaved }: {
  event?: EventRecord; onClose: () => void; onSaved: (notice: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [fields, setFields] = useState<Record<string, string[]>>();
  const initialTime = event ? dateInput(event.startsAt) : "";
  const title = event ? "Edit event" : "Create event";

  async function submit(submission: FormEvent<HTMLFormElement>) {
    submission.preventDefault();
    setFailure("");
    setFields(undefined);
    const values = new FormData(submission.currentTarget);
    const get = (name: string) => String(values.get(name) ?? "").trim();
    const ticketPricePaise = rupeesToPaise(get("ticketPricePaise"));
    const start = get("startsAt");
    const timestamp = new Date(start + "+05:30");
    const seats = Number(get("availableSeats"));
    if (ticketPricePaise === null || Number.isNaN(timestamp.getTime())) {
      setFailure("Enter a valid start time and INR price with up to two decimal places.");
      return;
    }
    if (!event && (!get("availableSeats") || !Number.isInteger(seats) || seats < 0 || seats > maxSeats)) {
      setFailure("Enter a whole number of available seats between zero and 2,147,483,647.");
      return;
    }

    const details = { code: get("code").toUpperCase(), name: get("name"), venue: get("venue"), category: get("category"), ticketPricePaise };
    const body = event
      ? { ...Object.fromEntries(Object.entries(details).filter(([key, value]) => event[key as keyof typeof details] !== value)),
          ...(start !== initialTime && { startsAt: timestamp.toISOString() }) }
      : { ...details, startsAt: timestamp.toISOString(), availableSeats: seats };
    if (!Object.keys(body).length) { onClose(); return; }

    setBusy(true);
    try {
      await api<EventRecord>(event ? `/api/events/${event.id}` : "/api/events", { method: event ? "PUT" : "POST", body });
      onSaved(event ? "Event updated." : "Event created.");
    } catch (error) {
      setFailure(errorMessage(error));
      if (error instanceof ApiError) setFields(error.details);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={title} onClose={onClose} busy={busy}>
      <form className="form-stack" onSubmit={submit}>
        {failure && <p className="inline-error" role="alert">{failure}</p>}
        <label className="field">Event name<input name="name" required defaultValue={event?.name} aria-invalid={Boolean(fields?.name)} />
          {fields?.name && <small className="field-error">{fields.name[0]}</small>}</label>
        <div className="form-grid admin-form-grid">
          <label className="field">Event code<input name="code" required maxLength={255} defaultValue={event?.code} aria-invalid={Boolean(fields?.code)} />
            {fields?.code && <small className="field-error">{fields.code[0]}</small>}</label>
          <label className="field">Category<select name="category" required defaultValue={event?.category ?? ""}>
            <option value="" disabled>Select a category</option>
            {Object.entries(categories).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
          </select></label>
        </div>
        <label className="field">Venue<input name="venue" required defaultValue={event?.venue} aria-invalid={Boolean(fields?.venue)} />
          {fields?.venue && <small className="field-error">{fields.venue[0]}</small>}</label>
        <div className="form-grid admin-form-grid">
          <label className="field">Starts at (IST)<input name="startsAt" type="datetime-local" required defaultValue={initialTime} aria-invalid={Boolean(fields?.startsAt)} />
            {fields?.startsAt && <small className="field-error">{fields.startsAt[0]}</small>}</label>
          <label className="field">Ticket price (INR)<input name="ticketPricePaise" inputMode="decimal" required defaultValue={event ? String(event.ticketPricePaise / 100) : ""} placeholder="0 for free events" aria-invalid={Boolean(fields?.ticketPricePaise)} />
            {fields?.ticketPricePaise && <small className="field-error">{fields.ticketPricePaise[0]}</small>}</label>
        </div>
        {!event && <label className="field">Available seats<input name="availableSeats" type="number" inputMode="numeric" min={0} max={maxSeats} step={1} required aria-invalid={Boolean(fields?.availableSeats)} />
          {fields?.availableSeats && <small className="field-error">{fields.availableSeats[0]}</small>}</label>}
        <div className="dialog-actions">
          <button type="button" className="button button--secondary" onClick={onClose} disabled={busy}>Go back</button>
          <button type="submit" className="button button--primary" disabled={busy}>
            {busy ? "Saving…" : event ? "Save changes" : "Create event"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
