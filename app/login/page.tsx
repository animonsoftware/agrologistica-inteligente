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
    <main className="flex min-h-screen items-center justify-center bg-cream p-4">
      <Suspense fallback={<EstadoCarga mensaje="Cargando acceso..." />}>
        <ContenidoLogin searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
