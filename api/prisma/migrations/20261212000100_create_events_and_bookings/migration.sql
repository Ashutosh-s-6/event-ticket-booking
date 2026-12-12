CREATE TYPE "EventCategory" AS ENUM ('CONCERT', 'CONFERENCE', 'SPORTS', 'THEATRE', 'OTHER');
CREATE TYPE "BookingStatus" AS ENUM ('CONFIRMED', 'CANCELLED');

CREATE TABLE "events" (
    "id" UUID NOT NULL,
    "code" VARCHAR(255) NOT NULL,
    "name" TEXT NOT NULL,
    "venue" TEXT NOT NULL,
    "category" "EventCategory" NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ticket_price_paise" INTEGER NOT NULL,
    "available_seats" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "events_price_nonnegative" CHECK ("ticket_price_paise" >= 0),
    CONSTRAINT "events_seats_nonnegative" CHECK ("available_seats" >= 0)
);

CREATE TABLE "bookings" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "ticket_count" INTEGER NOT NULL,
    "total_price_paise" BIGINT NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'CONFIRMED',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "bookings_ticket_count_positive" CHECK ("ticket_count" > 0),
    CONSTRAINT "bookings_total_nonnegative" CHECK ("total_price_paise" >= 0),
    CONSTRAINT "bookings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "bookings_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "events_code_key" ON "events" ("code");
CREATE INDEX "events_starts_at_idx" ON "events" ("starts_at");
CREATE INDEX "events_category_starts_at_idx" ON "events" ("category", "starts_at");
CREATE INDEX "events_ticket_price_paise_idx" ON "events" ("ticket_price_paise");
CREATE INDEX "bookings_user_id_created_at_idx" ON "bookings" ("user_id", "created_at");
CREATE INDEX "bookings_event_id_status_idx" ON "bookings" ("event_id", "status");
