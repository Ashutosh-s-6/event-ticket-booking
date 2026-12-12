ALTER TABLE "bookings" ADD COLUMN "idempotency_key" UUID NOT NULL DEFAULT gen_random_uuid();

CREATE UNIQUE INDEX "bookings_user_id_idempotency_key_key" ON "bookings"("user_id", "idempotency_key");
