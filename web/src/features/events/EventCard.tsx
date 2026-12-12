import { Artwork } from "../../components/Artwork";
import { formatEventDate, formatPaise } from "../../format";
import { categories, type EventRecord } from "../../types";

export function EventCard({ event }: { event: EventRecord }) {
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
            <p className={event.availableSeats ? "availability" : "availability availability--closed"}>
              {event.availableSeats ? `${event.availableSeats} seats available` : "Sold out"}
            </p>
          </div>
        </div>
      </div>
    </article>
  );
}
