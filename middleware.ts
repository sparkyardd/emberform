import { NextRequest, NextResponse } from "next/server";

/** Resolve configured custom hostnames to the published form they represent. */
export async function middleware(request: NextRequest) {
  if (request.nextUrl.pathname !== "/") return NextResponse.next();
  const host = (request.headers.get("x-forwarded-host") ?? request.nextUrl.host)
    .split(",")[0]
    .trim()
    .split(":")[0]
    .toLowerCase();
  if (!host || host === "localhost" || host === "127.0.0.1") return NextResponse.next();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !supabaseKey) return NextResponse.next();

  try {
    const endpoint = new URL("/rest/v1/form_workspace", supabaseUrl);
    endpoint.searchParams.set("select", "form_id");
    endpoint.searchParams.set("custom_domain", `eq.${host}`);
    endpoint.searchParams.set("public_visible", "eq.true");
    const response = await fetch(endpoint, {
      headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` },
      cache: "no-store",
    });
    if (!response.ok) return NextResponse.next();
    const records = await response.json() as Array<{ form_id?: string }>;
    const formId = records[0]?.form_id;
    if (!formId) return NextResponse.next();
    return NextResponse.rewrite(new URL(`/f/${formId}`, request.url));
  } catch {
    return NextResponse.next();
  }
}

export const config = {
  matcher: ["/"],
};
