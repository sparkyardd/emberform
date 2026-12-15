import { createClient } from "@supabase/supabase-js";

export { FONTS, THEMES, TYPES, blank, game, q } from "./form/defaults";
export type { Data, Q, Theme } from "./form/types";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const isConfigured = Boolean(supabaseUrl && supabaseKey);

// Keep the app buildable before environment variables are configured. The UI
// checks isConfigured and prevents requests against this placeholder client.
export const db = createClient(
  supabaseUrl || "https://placeholder.supabase.co",
  supabaseKey || "placeholder-anon-key",
);

export async function upload(bucket: "files" | "media", formId: string, file: File) {
  const extension = (file.name.includes(".") ? file.name.split(".").pop() : "bin")
    ?.toLowerCase()
    .replace(/[^a-z0-9]/g, "").slice(0, 16) || "bin";
  const path = `${formId}/${crypto.randomUUID()}.${extension}`;
  const result = await db.storage.from(bucket).upload(path, file, { upsert: false });

  if (result.error) return null;

  return bucket === "media"
    ? db.storage.from(bucket).getPublicUrl(path).data.publicUrl
    : path;
}

/** Best-effort cleanup: deleting the form itself remains the source of truth. */
export async function removeFormAssets(formId: string) {
  let hadError = false;

  for (const bucket of ["media", "files"] as const) {
    const listed = await db.storage.from(bucket).list(formId, { limit: 1000 });

    if (listed.error) {
      hadError = true;
      continue;
    }

    const paths = (listed.data ?? [])
      .filter((item) => item.name)
      .map((item) => `${formId}/${item.name}`);

    if (paths.length) {
      const removed = await db.storage.from(bucket).remove(paths);
      if (removed.error) hadError = true;
    }
  }

  return !hadError;
}
