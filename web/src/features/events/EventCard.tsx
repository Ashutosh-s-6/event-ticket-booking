import { Artwork } from "../../components/Artwork";
import { formatEventDate, formatPaise } from "../../format";
import { categories, type EventRecord } from "../../types";

export function EventCard({ event, now, book, hasPendingBooking }: {
  event: EventRecord; now: number; book: () => void; hasPendingBooking: boolean;
}) {
  const started = Date.parse(event.startsAt) <= now;
  const available = !started && event.availableSeats > 0;
  const action = hasPendingBooking ? "Retry booking" : started ? "Event started" : available ? "Book tickets" : "Sold out";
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
            {available && <p className="availability">
              {event.availableSeats} {event.availableSeats === 1 ? "seat" : "seats"} available
            </p>}
          </div>
          <button type="button" className="button button--primary card-book" aria-label={`${action} for ${event.name}`}
            disabled={!available && !hasPendingBooking} onClick={book}>
            {action}
          </button>
        </div>
      </div>
    </article>
  );
}
