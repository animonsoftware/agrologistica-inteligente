import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

async function cerrarSesion(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const { origin } = new URL(request.url);
  return NextResponse.redirect(`${origin}/login`);
}

export async function POST(request: NextRequest) {
  return cerrarSesion(request);
}

export async function GET(request: NextRequest) {
  return cerrarSesion(request);
}
