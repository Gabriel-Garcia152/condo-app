import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  return NextResponse.next();
}

export const config = {
  // Aplicar o middleware em todas as rotas exceto arquivos estáticos
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|public/).*)",
  ],
};
