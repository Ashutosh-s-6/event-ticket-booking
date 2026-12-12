export type User = { id: string; email: string; role: "USER" | "ADMIN" };

export const categories = {
  CONCERT: "Concerts",
  CONFERENCE: "Conferences",
  SPORTS: "Sports",
  THEATRE: "Theatre",
  OTHER: "Other",
} as const;

export type Category = keyof typeof categories;
export type EventRecord = {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: Category;
  startsAt: string;
  ticketPricePaise: number;
  availableSeats: number;
};

export type Booking = {
  id: string;
  eventId: string;
  ticketCount: number;
  totalPricePaise: string;
  status: "CONFIRMED" | "CANCELLED";
  createdAt: string;
  event: Pick<EventRecord, "id" | "code" | "name" | "venue" | "startsAt">;
};
