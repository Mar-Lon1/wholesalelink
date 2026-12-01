-- ============================================================================
-- Farm2Vendor — Demand-Driven Produce Request & Supply Offer Module Migration
-- ============================================================================
-- Includes:
--   1. ProduceRequestStatus & SupplyOfferStatus enums
--   2. ProduceRequest, SupplyOffer, OfferAllocation, OfferMessage,
--      RequestAttachment, and Notification tables with FKs, indexes & CHECKs
--   3. Backwards-compatible Order/OrderItem provenance columns
--   4. Default-deny Row-Level Security (RLS) + anon/authenticated REVOKEs
--
-- How to apply:
--   Option A: Paste and run in Supabase Dashboard -> SQL Editor.
--   Option B: From `backend/`, run: npm run db:migrate-requests
-- ============================================================================

-- 1. Create new enums safely
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'ProduceRequestStatus' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public."ProduceRequestStatus" AS ENUM (
      'DRAFT', 'OPEN', 'PARTIALLY_FULFILLED', 'FULFILLED', 'EXPIRED', 'CANCELLED'
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'SupplyOfferStatus' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public."SupplyOfferStatus" AS ENUM (
      'PENDING', 'UNDER_NEGOTIATION', 'ACCEPTED', 'REJECTED', 'WITHDRAWN', 'EXPIRED'
    );
  END IF;
END
$$;

-- 2. ProduceRequest table
CREATE TABLE IF NOT EXISTS public."ProduceRequest" (
  "id"                  TEXT NOT NULL,
  "reference"           TEXT NOT NULL,
  "vendorId"            TEXT NOT NULL,
  "catalogProductId"    TEXT,
  "produceName"         TEXT NOT NULL,
  "category"            TEXT NOT NULL,
  "requestedQuantity"   INTEGER NOT NULL,
  "allocatedQuantity"   INTEGER NOT NULL DEFAULT 0,
  "unit"                TEXT NOT NULL,
  "preferredPrice"      DECIMAL(10, 2),
  "deliveryLocation"    TEXT NOT NULL,
  "deliveryDate"        TIMESTAMP(3) NOT NULL,
  "qualityRequirements" TEXT,
  "instructions"        TEXT,
  "offerDeadline"       TIMESTAMP(3) NOT NULL,
  "status"              public."ProduceRequestStatus" NOT NULL DEFAULT 'OPEN',
  "createdAt"           TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"           TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ProduceRequest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ProduceRequest_reference_key" UNIQUE ("reference"),
  CONSTRAINT "ProduceRequest_vendorId_fkey" FOREIGN KEY ("vendorId")
    REFERENCES public."User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ProduceRequest_catalogProductId_fkey" FOREIGN KEY ("catalogProductId")
    REFERENCES public."Product"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "ProduceRequest_requestedQuantity_check" CHECK ("requestedQuantity" > 0),
  CONSTRAINT "ProduceRequest_allocatedQuantity_check" CHECK (
    "allocatedQuantity" >= 0 AND "allocatedQuantity" <= "requestedQuantity"
  ),
  CONSTRAINT "ProduceRequest_preferredPrice_check" CHECK (
    "preferredPrice" IS NULL OR "preferredPrice" > 0
  )
);

CREATE INDEX IF NOT EXISTS "ProduceRequest_vendorId_status_idx"
  ON public."ProduceRequest" ("vendorId", "status");
CREATE INDEX IF NOT EXISTS "ProduceRequest_status_offerDeadline_idx"
  ON public."ProduceRequest" ("status", "offerDeadline");
CREATE INDEX IF NOT EXISTS "ProduceRequest_category_idx"
  ON public."ProduceRequest" ("category");
CREATE INDEX IF NOT EXISTS "ProduceRequest_deliveryDate_idx"
  ON public."ProduceRequest" ("deliveryDate");

-- 3. Backwards-compatible provenance columns on Order & nullable OrderItem.productId
ALTER TABLE public."Order"
  ADD COLUMN IF NOT EXISTS "produceRequestId" TEXT,
  ADD COLUMN IF NOT EXISTS "supplyOfferId" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Order_supplyOfferId_key'
  ) THEN
    ALTER TABLE public."Order" ADD CONSTRAINT "Order_supplyOfferId_key" UNIQUE ("supplyOfferId");
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Order_produceRequestId_fkey'
  ) THEN
    ALTER TABLE public."Order"
      ADD CONSTRAINT "Order_produceRequestId_fkey"
      FOREIGN KEY ("produceRequestId") REFERENCES public."ProduceRequest"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS "Order_produceRequestId_idx" ON public."Order" ("produceRequestId");

ALTER TABLE public."OrderItem"
  ALTER COLUMN "productId" DROP NOT NULL;

-- 4. SupplyOffer table
CREATE TABLE IF NOT EXISTS public."SupplyOffer" (
  "id"                    TEXT NOT NULL,
  "requestId"             TEXT NOT NULL,
  "farmerId"              TEXT NOT NULL,
  "offeredQuantity"       INTEGER NOT NULL,
  "pricePerUnit"          DECIMAL(10, 2) NOT NULL,
  "totalValue"            DECIMAL(12, 2) NOT NULL,
  "qualityGrade"          TEXT NOT NULL,
  "farmLocation"          TEXT NOT NULL,
  "deliveryMethod"        public."DeliveryMethod" NOT NULL DEFAULT 'DELIVERY',
  "deliveryArrangements"  TEXT NOT NULL,
  "estimatedDeliveryDate" TIMESTAMP(3) NOT NULL,
  "notes"                 TEXT,
  "status"                public."SupplyOfferStatus" NOT NULL DEFAULT 'PENDING',
  "createdAt"             TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"             TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "SupplyOffer_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SupplyOffer_requestId_fkey" FOREIGN KEY ("requestId")
    REFERENCES public."ProduceRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "SupplyOffer_farmerId_fkey" FOREIGN KEY ("farmerId")
    REFERENCES public."User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "SupplyOffer_offeredQuantity_check" CHECK ("offeredQuantity" > 0),
  CONSTRAINT "SupplyOffer_pricePerUnit_check" CHECK ("pricePerUnit" > 0),
  CONSTRAINT "SupplyOffer_totalValue_check" CHECK ("totalValue" > 0)
);

CREATE INDEX IF NOT EXISTS "SupplyOffer_requestId_status_idx"
  ON public."SupplyOffer" ("requestId", "status");
CREATE INDEX IF NOT EXISTS "SupplyOffer_farmerId_status_idx"
  ON public."SupplyOffer" ("farmerId", "status");

-- 5. OfferAllocation table (unique offerId & orderId prevent duplicate procurement orders)
CREATE TABLE IF NOT EXISTS public."OfferAllocation" (
  "id"                TEXT NOT NULL,
  "requestId"         TEXT NOT NULL,
  "offerId"           TEXT NOT NULL,
  "orderId"           TEXT NOT NULL,
  "allocatedQuantity" INTEGER NOT NULL,
  "unitPrice"         DECIMAL(10, 2) NOT NULL,
  "totalValue"        DECIMAL(12, 2) NOT NULL,
  "acceptedById"      TEXT NOT NULL,
  "createdAt"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "OfferAllocation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OfferAllocation_offerId_key" UNIQUE ("offerId"),
  CONSTRAINT "OfferAllocation_orderId_key" UNIQUE ("orderId"),
  CONSTRAINT "OfferAllocation_requestId_fkey" FOREIGN KEY ("requestId")
    REFERENCES public."ProduceRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "OfferAllocation_offerId_fkey" FOREIGN KEY ("offerId")
    REFERENCES public."SupplyOffer"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "OfferAllocation_orderId_fkey" FOREIGN KEY ("orderId")
    REFERENCES public."Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "OfferAllocation_acceptedById_fkey" FOREIGN KEY ("acceptedById")
    REFERENCES public."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "OfferAllocation_allocatedQuantity_check" CHECK ("allocatedQuantity" > 0),
  CONSTRAINT "OfferAllocation_unitPrice_check" CHECK ("unitPrice" > 0)
);

CREATE INDEX IF NOT EXISTS "OfferAllocation_requestId_idx" ON public."OfferAllocation" ("requestId");

-- 6. OfferMessage table (negotiation threads)
CREATE TABLE IF NOT EXISTS public."OfferMessage" (
  "id"               TEXT NOT NULL,
  "requestId"        TEXT NOT NULL,
  "offerId"          TEXT NOT NULL,
  "senderId"         TEXT NOT NULL,
  "message"          TEXT NOT NULL,
  "proposedPrice"    DECIMAL(10, 2),
  "proposedQuantity" INTEGER,
  "createdAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "OfferMessage_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OfferMessage_requestId_fkey" FOREIGN KEY ("requestId")
    REFERENCES public."ProduceRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "OfferMessage_offerId_fkey" FOREIGN KEY ("offerId")
    REFERENCES public."SupplyOffer"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "OfferMessage_senderId_fkey" FOREIGN KEY ("senderId")
    REFERENCES public."User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "OfferMessage_proposedPrice_check" CHECK ("proposedPrice" IS NULL OR "proposedPrice" > 0),
  CONSTRAINT "OfferMessage_proposedQuantity_check" CHECK ("proposedQuantity" IS NULL OR "proposedQuantity" > 0)
);

CREATE INDEX IF NOT EXISTS "OfferMessage_offerId_createdAt_idx"
  ON public."OfferMessage" ("offerId", "createdAt");
CREATE INDEX IF NOT EXISTS "OfferMessage_requestId_idx" ON public."OfferMessage" ("requestId");

-- 7. RequestAttachment table (validated reference & produce photos)
CREATE TABLE IF NOT EXISTS public."RequestAttachment" (
  "id"           TEXT NOT NULL,
  "requestId"    TEXT,
  "offerId"      TEXT,
  "uploadedById" TEXT NOT NULL,
  "fileName"     TEXT NOT NULL,
  "mimeType"     TEXT NOT NULL,
  "sizeBytes"    INTEGER NOT NULL,
  "dataUrl"      TEXT NOT NULL,
  "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "RequestAttachment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RequestAttachment_requestId_fkey" FOREIGN KEY ("requestId")
    REFERENCES public."ProduceRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "RequestAttachment_offerId_fkey" FOREIGN KEY ("offerId")
    REFERENCES public."SupplyOffer"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "RequestAttachment_uploadedById_fkey" FOREIGN KEY ("uploadedById")
    REFERENCES public."User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "RequestAttachment_sizeBytes_check" CHECK ("sizeBytes" > 0 AND "sizeBytes" <= 1048576)
);

CREATE INDEX IF NOT EXISTS "RequestAttachment_requestId_idx" ON public."RequestAttachment" ("requestId");
CREATE INDEX IF NOT EXISTS "RequestAttachment_offerId_idx" ON public."RequestAttachment" ("offerId");

-- 8. Notification table
CREATE TABLE IF NOT EXISTS public."Notification" (
  "id"        TEXT NOT NULL,
  "userId"    TEXT NOT NULL,
  "type"      TEXT NOT NULL,
  "title"     TEXT NOT NULL,
  "message"   TEXT NOT NULL,
  "link"      TEXT,
  "read"      BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "Notification_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId")
    REFERENCES public."User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "Notification_userId_read_createdAt_idx"
  ON public."Notification" ("userId", "read", "createdAt");

-- 9. Enable Row-Level Security & Revoke direct Supabase PostgREST privileges
ALTER TABLE public."ProduceRequest"    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."SupplyOffer"       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."OfferAllocation"   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."OfferMessage"      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."RequestAttachment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."Notification"      ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public."ProduceRequest"    FROM anon, authenticated;
REVOKE ALL ON TABLE public."SupplyOffer"       FROM anon, authenticated;
REVOKE ALL ON TABLE public."OfferAllocation"   FROM anon, authenticated;
REVOKE ALL ON TABLE public."OfferMessage"      FROM anon, authenticated;
REVOKE ALL ON TABLE public."RequestAttachment" FROM anon, authenticated;
REVOKE ALL ON TABLE public."Notification"      FROM anon, authenticated;
