import Link from "next/link";
import { ArrowRight, LogIn } from "lucide-react";
import { EmblemaCastana } from "@/components/ui/EmblemaCastana";

export default function HomePage() {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: "url('/fondo.png')" }}
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-forest-dark/80 via-forest-dark/60 to-forest-dark/85"
      />

      <header className="relative z-10 border-b border-white/15">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <EmblemaCastana className="h-9 w-9 shrink-0" />
            <span className="block break-words text-sm font-bold leading-tight text-white sm:text-base">
              AgroLogística Inteligente
            </span>
          </div>
          <Link
            href="/login"
            className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-forest-dark transition-colors hover:bg-cream focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>Iniciar sesión</span>
          </Link>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-4 py-16 text-center sm:px-6">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold text-cream backdrop-blur">
          Castaña Amazónica · Riberalta, Bolivia
        </span>
        <h1 className="mt-6 text-3xl font-bold tracking-tight text-white sm:text-5xl">
          Bienvenido a AgroLogística Inteligente
        </h1>
        <p className="mt-5 max-w-2xl text-base leading-relaxed text-cream/90 sm:text-lg">
          AgroLogística Inteligente es un sistema web para organizar la
          recolección y el transporte de almendra desde las comunidades
          productoras hasta el centro de acopio.
        </p>
        <Link
          href="/login"
          className="mt-9 inline-flex items-center justify-center gap-2 rounded-lg bg-forest px-7 py-3.5 text-base font-semibold text-white shadow-lg transition-colors hover:bg-forest-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <span>Ingresar al sistema</span>
          <ArrowRight className="h-5 w-5" aria-hidden="true" />
        </Link>
      </main>
    </div>
  );
}
