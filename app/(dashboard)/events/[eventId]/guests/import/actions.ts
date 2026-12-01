"use server";

import { revalidatePath } from "next/cache";
import { requireUserId } from "@/lib/session";
import { getEventForUser } from "@/lib/services/events";
import { existingNormalizedMobiles } from "@/lib/services/contacts";
import { commitGuestImport } from "@/lib/services/import/commit";
import { analyzeImport, type ImportAnalysis, type ImportRow } from "@/lib/services/import/analyze";
import { mapColumns, type ColumnMapping } from "@/lib/services/import/map";
import { parseCsv } from "@/lib/services/import/parse";

export async function previewImportAction(
  eventId: string,
  csvText: string,
): Promise<{
  headers: string[];
  rows: Record<string, string>[];
  mapping: ColumnMapping;
  analysis: ImportAnalysis;
}> {
  const userId = await requireUserId();
  const event = await getEventForUser(userId, eventId);
  const { headers, rows } = parseCsv(csvText);
  const mapping = mapColumns(headers);
  const existing = await existingNormalizedMobiles(event.workspaceId);
  const analysis = analyzeImport(rows, mapping, existing);
  return { headers, rows, mapping, analysis };
}

export async function analyzeWithMappingAction(
  eventId: string,
  rows: Record<string, string>[],
  mapping: ColumnMapping,
): Promise<ImportAnalysis> {
  const userId = await requireUserId();
  const event = await getEventForUser(userId, eventId);
  const existing = await existingNormalizedMobiles(event.workspaceId);
  return analyzeImport(rows, mapping, existing);
}

export async function commitImportAction(
  eventId: string,
  rows: ImportRow[],
): Promise<{ imported: number }> {
  const userId = await requireUserId();
  const { imported } = await commitGuestImport(userId, eventId, rows);

  revalidatePath(`/events/${eventId}/guests`);
  return { imported };
}
