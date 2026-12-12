import { useState } from "react";
import { Link } from "react-router-dom";
import { useResource } from "../../api/use-resource";
import { Artwork } from "../../components/Artwork";
import { LoadError, Loading, PageState } from "../../components/States";
import { formatEventDate, formatPaise } from "../../format";
import { categories, type EventRecord } from "../../types";
import { useNow } from "../../use-now";
import { EventForm } from "./EventForm";
import { InventoryDialog } from "./InventoryDialog";

type InventoryAction = { type: "create" } | { type: "edit" | "delete" | "seats"; event: EventRecord };

export function AdminDenied() {
  return <main className="shell workspace-page" id="main-content"><PageState title="Administrator access required"
    action={<Link className="button button--primary" to="/">Browse events</Link>}>
    Sign in with an administrator account to manage events.
  </PageState></main>;
}

export function AdminDashboard() {
  const { state, reload } = useResource<EventRecord[]>("/api/events/manage");
  const [action, setAction] = useState<InventoryAction>();
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const now = useNow();
  const query = search.trim().toLowerCase();
  const allEvents = state.status === "ready" ? state.data : [];
  const upcoming = allEvents.filter((event) => Date.parse(event.startsAt) > now);
  const past = allEvents.filter((event) => Date.parse(event.startsAt) <= now).reverse();
  const visible = [...upcoming, ...past].filter((event) =>
    [event.name, event.code, event.venue].some((value) => value.toLowerCase().includes(query)));

  function open(next: InventoryAction) {
    setNotice("");
    setAction(next);
  }

  function saved(message: string) {
    setNotice(message);
    setAction(undefined);
    reload();
  }

  return (
    <main id="main-content" className="shell workspace-page">
      <header className="page-heading">
        <div><h1>Manage events</h1><p>Manage event schedules and ticket inventory.</p></div>
        <button type="button" className="button button--primary" onClick={() => open({ type: "create" })}>
          <span aria-hidden="true">+</span> Create event
        </button>
      </header>
      {notice && <p className="inline-success page-notice" role="status">{notice}</p>}
      {state.status === "loading" && <Loading label="Loading event inventory…" />}
      {state.status === "error" && <LoadError message={state.message} retry={reload} />}
      {state.status === "ready" && (
        <>
          <dl className="inventory-stats">
            <div><dt>Total events</dt><dd>{allEvents.length}</dd></div>
            <div><dt>Upcoming</dt><dd>{upcoming.length}</dd></div>
            <div><dt>Seats available</dt><dd>{upcoming.reduce((sum, event) => sum + event.availableSeats, 0).toLocaleString("en-IN")}</dd></div>
          </dl>
          <section className="inventory" aria-labelledby="inventory-heading">
            <div className="inventory-heading">
              <h2 id="inventory-heading">Event inventory</h2>
              <input type="search" aria-label="Search inventory" placeholder="Search name, code or venue" value={search} onChange={(input) => setSearch(input.target.value)} />
            </div>
            {visible.length === 0
              ? <PageState title={allEvents.length ? "No matching events" : "No events yet"}
                  action={query && <button type="button" className="button button--secondary" onClick={() => setSearch("")}>Clear search</button>}>
                  {allEvents.length ? "Try a different event name, code, or venue." : "Create your first event to start selling tickets."}
                </PageState>
              : <table className="inventory-table" role="table">
                  <thead role="rowgroup"><tr role="row">
                    <th scope="col">Event</th><th scope="col">Starts</th><th scope="col">Price</th><th scope="col">Seats</th><th scope="col">Actions</th>
                  </tr></thead>
                  <tbody role="rowgroup">
                    {visible.map((event) => (
                      <tr key={event.id} role="row">
                        <td className="inventory-event" role="cell">
                          <div className="inventory-identity">
                            <div className="inventory-art"><Artwork category={event.category} /></div>
                            <div><strong>{event.name}</strong><small>{event.code} · {categories[event.category]}</small><small>{event.venue}</small></div>
                          </div>
                        </td>
                        <td data-label="Starts" role="cell"><time dateTime={event.startsAt}>{formatEventDate(event.startsAt)}</time>
                          {Date.parse(event.startsAt) <= now && <span className="status-tag status-tag--muted past-tag">Past</span>}
                        </td>
                        <td data-label="Price" role="cell">{event.ticketPricePaise === 0 ? "Free" : formatPaise(event.ticketPricePaise)}</td>
                        <td data-label="Seats" role="cell"><span className={`status-tag ${event.availableSeats ? "status-tag--success" : "status-tag--muted"}`}>{event.availableSeats}</span></td>
                        <td className="inventory-actions" role="cell">
                          <button type="button" className="button button--secondary" onClick={() => open({ type: "edit", event })}>Edit</button>
                          <button type="button" className="button button--secondary" onClick={() => open({ type: "seats", event })}>Add seats</button>
                          <button type="button" className="button button--secondary inventory-delete" onClick={() => open({ type: "delete", event })}>Delete</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>}
          </section>
        </>
      )}
      {(action?.type === "create" || action?.type === "edit") && <EventForm
        event={action.type === "edit" ? action.event : undefined} onClose={() => setAction(undefined)} onSaved={saved} />}
      {(action?.type === "delete" || action?.type === "seats") && <InventoryDialog
        event={action.event} action={action.type} onClose={() => setAction(undefined)} onSaved={saved} />}
    </main>
  );
}
