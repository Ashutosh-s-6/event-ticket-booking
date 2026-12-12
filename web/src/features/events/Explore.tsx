import { useRef, useState, type FormEvent } from "react";
import { useResource } from "../../api/use-resource";
import { Artwork } from "../../components/Artwork";
import { LoadError, PageState } from "../../components/States";
import { categories, type Category, type EventRecord } from "../../types";
import { useNow } from "../../use-now";
import { attemptStorageKey, readBookingAttempt } from "../bookings/booking-attempt";
import { BookingDialog } from "../bookings/BookingDialog";
import { EventCard } from "./EventCard";
import { EventFilters, type Filters } from "./Filters";

function eventPath(filters: Filters) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== "") query.set(key, String(value));
  }
  return query.size ? `/api/events/search?${query}` : "/api/events";
}

export function Explore({ userId }: { userId: string }) {
  const [filters, setFilters] = useState<Filters>({});
  const [search, setSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [bookingEvent, setBookingEvent] = useState<EventRecord>();
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const { state, reload } = useResource<EventRecord[]>(eventPath(filters));
  const now = useNow();
  const selectedEvent = bookingEvent && (state.status === "ready"
    ? state.data.find((event) => event.id === bookingEvent.id) ?? bookingEvent
    : bookingEvent);
  const categoryOptions = Object.entries(categories) as [Category, string][];
  const filterCount = [filters.venue, filters.startDate, filters.endDate, filters.minPricePaise, filters.maxPricePaise]
    .filter((value) => value !== undefined).length;
  const isFiltered = Boolean(filterCount || filters.category || filters.name);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFilters((value) => ({ ...value, name: search.trim() || undefined }));
  }

  return (
    <main className="shell explore" id="main-content">
      <section className="hero">
        <div className="hero-art"><Artwork category="HERO" /></div>
        <div className="hero-content">
          <h1>Find your next<br />great night out.</h1>
          <p>Discover live music, theatre, sports and more.</p>
          <form className="hero-search" onSubmit={submitSearch}>
            <input aria-label="Search events" type="search" placeholder="Search by event name" value={search} onChange={(event) => setSearch(event.target.value)} />
            <button className="button button--primary" type="submit">Search</button>
          </form>
        </div>
      </section>
      <div className="filter-bar">
        <div className="category-rail" aria-label="Event categories">
          <button type="button" className="filter-pill" aria-pressed={!filters.category} onClick={() => setFilters({ ...filters, category: undefined })}>All events</button>
          {categoryOptions.map(([value, label]) => (
            <button key={value} type="button" className="filter-pill" aria-pressed={filters.category === value}
              onClick={() => setFilters({ ...filters, category: value })}>{label}</button>
          ))}
        </div>
        <button type="button" className="button button--secondary filter-toggle" onClick={() => setShowFilters(true)}>
          <span className="filter-symbol" aria-hidden="true">☷</span> Filters{filterCount > 0 && ` (${filterCount})`}
        </button>
      </div>
      <section className="results" aria-labelledby="results-heading">
        <div className="section-header">
          <h2 id="results-heading" tabIndex={-1} ref={resultsHeading}>Upcoming events</h2>
          {state.status === "ready" && <span className="result-count">{state.data.length} {state.data.length === 1 ? "event" : "events"}</span>}
        </div>
        {state.status === "loading" && (
          <>
            <p className="sr-only" role="status">Loading events…</p>
            <div className="event-grid" aria-hidden="true">{[0, 1, 2].map((index) => <div key={index} className="card-skeleton" />)}</div>
          </>
        )}
        {state.status === "error" && <LoadError message={state.message} retry={reload} />}
        {state.status === "ready" && (state.data.length > 0
          ? <div className="event-grid">{state.data.map((event) => <EventCard key={event.id} event={event} now={now}
              hasPendingBooking={Boolean(readBookingAttempt(attemptStorageKey(userId, event.id)))}
              book={() => setBookingEvent(event)} />)}</div>
          : <PageState title={isFiltered ? "No matching events" : "No upcoming events"}
              action={isFiltered && <button className="button button--secondary" onClick={() => { setSearch(""); setFilters({}); }}>Clear search and filters</button>}>
              {isFiltered ? "Try a different search or adjust your filters." : "Check back for new events."}
            </PageState>)}
      </section>
      {showFilters && <EventFilters filters={filters} onClose={() => setShowFilters(false)}
        onApply={(value) => { setFilters(value); setShowFilters(false); }} />}
      {selectedEvent && <BookingDialog event={selectedEvent} now={now}
        storageKey={attemptStorageKey(userId, selectedEvent.id)} fallbackFocus={resultsHeading}
        onClose={() => setBookingEvent(undefined)} onInventoryChanged={reload} />}
    </main>
  );
}
