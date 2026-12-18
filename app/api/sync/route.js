import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { accessCode, hasAccess } from "../access/access-code";

export async function POST(request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return NextResponse.json({ error: "Синхронизация не настроена" }, { status: 503 });

  if (!hasAccess(request)) {
    return NextResponse.json({ error: "Введите код доступа" }, { status: 401 });
  }
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  const body = await request.json().catch(() => null);
  const cursor = body?.cursor ?? null;
  if (!Array.isArray(body?.changes) || body.changes.length > 100 ||
      (cursor !== null && (typeof cursor !== "string" || cursor.length > 120))) {
    return NextResponse.json({ error: "Некорректный запрос" }, { status: 400 });
  }
  const { data, error } = await supabase.rpc("planner_shared_sync", {
    access_code: accessCode, changes: body.changes, after_id: cursor,
  });
  if (error) {
    return NextResponse.json({ error: "Проверьте схему Supabase и подключение" }, { status: 502 });
  }
  return NextResponse.json({ records: data, next: data.length === 500 ? data.at(-1).id : null });
}
