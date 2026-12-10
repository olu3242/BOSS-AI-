import { NextResponse } from "next/server";
import { requireActiveTenant } from "../../../../src/server/auth";

export async function GET() {
  try {
    const { organization, accessToken } = await requireActiveTenant("/auth/sign-in");
    return NextResponse.json({ token: accessToken, orgId: organization.id }, { headers: { "Cache-Control": "no-store, private" } });
  } catch {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
}
