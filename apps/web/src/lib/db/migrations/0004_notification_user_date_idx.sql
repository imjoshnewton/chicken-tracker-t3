CREATE INDEX IF NOT EXISTS "Notification_userId_date_idx" ON "flocknerd_Notification" USING btree ("userId","date" DESC);
