import { FormularioAuthBase } from "@/components/auth/FormularioAuthBase";

export default function RecuperarPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-cream p-4">
      <FormularioAuthBase modo="recuperar" />
    </main>
  );
}
