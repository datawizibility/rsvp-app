-- DropIndex
DROP INDEX "GalleryItem_eventId_idx";

-- CreateIndex
CREATE INDEX "GalleryItem_eventId_approved_idx" ON "GalleryItem"("eventId", "approved");

-- CreateIndex
CREATE INDEX "InvitationMedia_invitationId_idx" ON "InvitationMedia"("invitationId");
