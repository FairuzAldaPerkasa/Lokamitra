import { NextResponse } from "next/server";
import {
  createSessionToken,
  getSessionCookieOptions,
  isAdminAuthenticated,
  isHttpsRequest,
  SESSION_COOKIE_NAME,
  verifyPassword,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const authenticated = await isAdminAuthenticated();
  return NextResponse.json({ authenticated });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const password = typeof body?.password === "string" ? body.password : "";

    if (!password || !verifyPassword(password)) {
      return NextResponse.json(
        { authenticated: false, error: "Invalid admin password." },
        { status: 401 }
      );
    }

    const token = createSessionToken();
    const response = NextResponse.json({ authenticated: true });
    response.cookies.set(
      SESSION_COOKIE_NAME,
      token,
      getSessionCookieOptions(isHttpsRequest(request))
    );
    return response;
  } catch {
    return NextResponse.json(
      { authenticated: false, error: "Malformed request payload." },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request) {
  const response = NextResponse.json({ authenticated: false });
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    ...getSessionCookieOptions(isHttpsRequest(request)),
    maxAge: 0,
  });
  return response;
}
