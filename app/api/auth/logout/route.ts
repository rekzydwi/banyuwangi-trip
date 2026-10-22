
import { NextResponse } from "next/server";

const NAMA_COOKIE = "banyuwangi-trip-auth";

export async function POST() {
  const response = NextResponse.json({
    message: "Logout berhasil.",
  });

  response.cookies.set(NAMA_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    expires: new Date(0),
  });

  return response;
}
