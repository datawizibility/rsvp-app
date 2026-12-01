"use server";

import { revalidatePath } from "next/cache";
import { addGuestGalleryItem } from "@/lib/services/gallery";
import { rateLimit } from "@/lib/utils/rateLimit";

export type GalleryState = { error?: string; success?: string } | null;

export async function uploadGuestPhotoAction(
  _prev: GalleryState,
  formData: FormData,
): Promise<GalleryState> {
  const eventSlug = String(formData.get("eventSlug"));
  const guestToken = String(formData.get("guestToken"));

  if (!rateLimit(`gallery:${guestToken}`, 5, 60_000).ok) {
    return { error: "Too many uploads. Please try again in a minute." };
  }

  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Please choose a photo." };
  }

  try {
    await addGuestGalleryItem(eventSlug, guestToken, file);
  } catch (error) {
    if (error instanceof Error && error.message.length < 100) {
      return { error: error.message };
    }
    throw error;
  }

  revalidatePath(`/e/${eventSlug}/${guestToken}`);
  return { success: "Thanks! Your photo was shared with the hosts for approval." };
}
