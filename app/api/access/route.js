import { NextResponse } from "next/server";
import { accessCode, accessCookie, accessLifetime, hasAccess } from "./access-code";

function reply(body, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function setAccess(request, response, duration) {
  response.cookies.set(accessCookie, duration ? accessCode : "", {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "strict",
    path: "/",
    maxAge: duration,
  });
  return response;
}

export function GET(request) {
  return reply({ unlocked: hasAccess(request) });
}

export async function POST(request) {
  const body = await request.json().catch(() => null);
  if (body?.code !== accessCode) return reply({ error: "Неверный код доступа" }, 401);
  return setAccess(request, reply({ unlocked: true }), accessLifetime);
}

export function DELETE(request) {
  return setAccess(request, reply({ unlocked: false }), 0);
}
