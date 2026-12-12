import { Artwork } from "../../components/Artwork";
import { formatEventDate, formatPaise } from "../../format";
import { categories, type EventRecord } from "../../types";

export function EventCard({ event, now, book }: { event: EventRecord; now: number; book: () => void }) {
  const started = Date.parse(event.startsAt) <= now;
  const available = !started && event.availableSeats > 0;
  return (
    <article className="event-card">
      <div className="card-image">
        <Artwork category={event.category} />
        <span className="category-tag">{categories[event.category]}</span>
      </div>
      <div className="card-body">
        <time className="event-date" dateTime={event.startsAt}>{formatEventDate(event.startsAt)}</time>
        <h3>{event.name}</h3>
        <p className="event-venue">{event.venue}</p>
        <div className="card-footer">
          <div><span className="card-price">{event.ticketPricePaise === 0 ? "Free" : formatPaise(event.ticketPricePaise)}</span>
            <p className={available ? "availability" : "availability availability--closed"}>
              {available ? `${event.availableSeats} ${event.availableSeats === 1 ? "seat" : "seats"} available` : "Booking closed"}
            </p>
          </div>
          <button type="button" className="button button--primary card-book" disabled={!available} onClick={book}>
            {started ? "Event started" : available ? "Book tickets" : "Sold out"}
          </button>
        </div>
      </div>
    </article>
  );
}
