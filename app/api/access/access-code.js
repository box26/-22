// Keep this code in sync with supabase/shared-access.sql.
export const accessCode = "55";
export const accessCookie = "planner22-access";
export const accessLifetime = 60 * 60 * 24 * 30;

export function hasAccess(request) {
  return request.cookies.get(accessCookie)?.value === accessCode;
}
