import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!token) {
    return NextResponse.json({ error: "Authorization: Bearer <token> is required" }, { status: 401 });
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ error: "Invalid form id" }, { status: 400 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  }

  const supabase = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await supabase.rpc("api_list_form_responses", {
    p_form_id: id,
    p_token: token,
  });

  if (error) {
    const unauthorized = error.code === "42501" || /invalid api token/i.test(error.message);
    return NextResponse.json(
      { error: unauthorized ? "Invalid API token" : "Unable to read responses" },
      { status: unauthorized ? 401 : 400 },
    );
  }

  return NextResponse.json({ form_id: id, responses: data ?? [] }, {
    headers: { "Cache-Control": "no-store" },
  });
}
