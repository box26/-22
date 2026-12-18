import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export async function POST(request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return NextResponse.json({ error: "Синхронизация не настроена" }, { status: 503 });

  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return NextResponse.json({ error: "Войдите в аккаунт" }, { status: 401 });
  }
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: authorization } },
  });

  const body = await request.json().catch(() => null);
  const cursor = body?.cursor ?? null;
  if (!Array.isArray(body?.changes) || body.changes.length > 100 ||
      (cursor !== null && (typeof cursor !== "string" || cursor.length > 120))) {
    return NextResponse.json({ error: "Некорректный запрос" }, { status: 400 });
  }
  if (body.changes.length) {
    const { error } = await supabase.rpc("planner_merge", { records: body.changes });
    if (error) return syncError(error);
  }
  let query = supabase.from("planner_records").select("id,stamp,data")
    .order("id").limit(500);
  if (cursor) query = query.gt("id", cursor);
  const { data, error } = await query;
  if (error) return syncError(error);
  return NextResponse.json({ records: data, next: data.length === 500 ? data.at(-1).id : null });
}

function syncError(error) {
  const status = ["PGRST301", "PGRST303", "42501"].includes(error.code) ? 401 : 502;
  return NextResponse.json({ error: status === 401 ? "Проверьте вход в аккаунт" : "Проверьте схему Supabase и подключение" }, { status });
}
