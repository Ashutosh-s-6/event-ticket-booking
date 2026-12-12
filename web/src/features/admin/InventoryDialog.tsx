import { useState, type FormEvent } from "react";
import { api, errorMessage } from "../../api/client";
import { Dialog } from "../../components/Dialog";
import type { EventRecord } from "../../types";

export function InventoryDialog({ event, action, onClose, onSaved }: {
  event: EventRecord; action: "seats" | "delete"; onClose: () => void; onSaved: (notice: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const deleting = action === "delete";

  async function submit(submission: FormEvent<HTMLFormElement>) {
    submission.preventDefault();
    const seats = Number(new FormData(submission.currentTarget).get("seats"));
    setFailure("");
    if (!deleting && (!Number.isInteger(seats) || seats < 1 || seats > 2_147_483_647)) {
      setFailure("Enter a positive whole number of seats.");
      return;
    }

    setBusy(true);
    try {
      if (deleting) await api<void>(`/api/events/${event.id}`, { method: "DELETE" });
      else await api<EventRecord>(`/api/events/${event.id}/add-seats`, { method: "POST", body: { seats } });
      onSaved(deleting ? "Event deleted." : "Seats added.");
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={deleting ? "Delete event?" : "Add seats"} onClose={onClose} busy={busy}>
      <form className="form-stack" onSubmit={submit}>
        <p className="confirmation-copy">{deleting
          ? <>Delete <strong>{event.name}</strong> from the event inventory?</>
          : <><strong>{event.name}</strong> has {event.availableSeats} seats available.</>}</p>
        {!deleting && <label className="field">Seats to add
          <input name="seats" type="number" inputMode="numeric" min={1} max={2_147_483_647} step={1} required />
        </label>}
        {failure && <p className="inline-error" role="alert">{failure}</p>}
        <div className="dialog-actions">
          <button type="button" className="button button--secondary" onClick={onClose} disabled={busy}>
            {deleting ? "Keep event" : "Go back"}
          </button>
          <button type="submit" className={`button ${deleting ? "button--danger" : "button--primary"}`} disabled={busy}>
            {busy ? "Saving…" : deleting ? "Delete event" : "Add seats"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
