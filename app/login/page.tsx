import { Suspense } from "react";
import { FormularioAuthBase } from "@/components/auth/FormularioAuthBase";
import { EstadoCarga } from "@/components/ui/EstadoCarga";

interface LoginPageProps {
  searchParams: Promise<{ next?: string; error?: string }>;
}

async function ContenidoLogin({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  return (
    <FormularioAuthBase
      modo="login"
      nextUrl={params.next}
      errorInicial={params.error}
    />
  );
}

export default function LoginPage({ searchParams }: LoginPageProps) {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden p-4">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: "url('/login.png')" }}
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-forest-dark/75 via-forest-dark/55 to-forest-dark/80"
      />
      <div className="relative z-10 w-full max-w-md">
        <Suspense fallback={<EstadoCarga mensaje="Cargando acceso..." />}>
          <ContenidoLogin searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
