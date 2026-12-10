-- AlterTable
ALTER TABLE "Rsvp" ADD COLUMN     "attendees" JSONB,
ADD COLUMN     "plannerNote" TEXT,
ADD COLUMN     "travelLegs" JSONB;
