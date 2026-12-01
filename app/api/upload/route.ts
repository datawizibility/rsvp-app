import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { ValidationError } from "@/lib/errors";
import { saveUpload } from "@/lib/storage/media";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }

  try {
    // Type, extension and size are all decided from the file's magic bytes —
    // never from the client-supplied name or MIME type.
    const url = await saveUpload(file, { allow: ["image", "video"] });
    return NextResponse.json({ url });
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    const message = error instanceof Error ? error.message : "Upload failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
