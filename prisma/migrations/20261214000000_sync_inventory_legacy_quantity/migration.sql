-- Keep the legacy quantity alias aligned with the authoritative available quantity.
UPDATE "Inventory"
SET "quantity" = "quantityAvailable"
WHERE "quantity" IS DISTINCT FROM "quantityAvailable";
