import Link from "next/link";
import { ArrowRight, Compass, Route, ShieldCheck, Truck } from "lucide-react";
import { EmblemaCastana } from "@/components/ui/EmblemaCastana";

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-cream">
      <header className="border-b border-castana/15 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <EmblemaCastana className="h-9 w-9 shrink-0" />
            <div className="min-w-0">
              <span className="block break-words text-sm font-bold leading-tight text-forest-dark sm:text-base">
                AgroLogística Inteligente
              </span>
              <span className="block break-words text-[11px] font-medium text-castana">
                Castaña Amazónica · Riberalta, Bolivia
              </span>
            </div>
          </div>
          <Link
            href="/login"
            className="shrink-0 rounded-lg bg-forest-dark px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-castana"
          >
            Iniciar sesión
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-8 sm:px-6 sm:py-12">
        <section className="grid gap-8 rounded-2xl border border-castana/20 bg-white p-6 shadow-sm sm:p-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-castana/25 bg-castana/10 px-3 py-1 text-xs font-semibold text-castana">
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              Zafra Amazónica · Cuenca Beni–Riberalta
            </span>
            <h1 className="mt-4 text-3xl font-bold tracking-tight text-forest-dark sm:text-4xl">
              Planificación logística para la recolección de castaña amazónica
            </h1>
            <p className="mt-3 text-base leading-relaxed text-forest-dark/80">
              Plataforma operativa para coordinar comunidades barraca–productoras,
              centros de acopio en Riberalta, declaraciones de carga en kilogramos y
              ruteo vehicular capacitado (CVRP) sobre matriz vial auditable.
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Link
                href="/login"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-forest-dark px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-forest"
              >
                <span>Ingresar al sistema</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/usuario/dashboard"
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-castana/30 bg-cream px-5 py-3 text-sm font-semibold text-castana transition-colors hover:bg-castana/10"
              >
                <span>Portal Productor</span>
              </Link>
              <Link
                href="/admin/dashboard"
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-forest/25 bg-white px-5 py-3 text-sm font-semibold text-forest-dark transition-colors hover:bg-forest/5"
              >
                <span>Portal Administrador</span>
              </Link>
            </div>
          </div>

          <div className="rounded-xl border border-forest/15 bg-forest-dark p-6 text-cream lg:col-span-5">
            <div className="flex items-center gap-3">
              <EmblemaCastana className="h-12 w-12 shrink-0" />
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-almendra">
                  Modelo Operativo
                </p>
                <p className="text-base font-bold text-white">
                  Bertholletia excelsa · Acopio Regional
                </p>
              </div>
            </div>
            <dl className="mt-5 space-y-3 border-t border-white/15 pt-4 text-sm">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-cream/75">Unidad de carga</dt>
                <dd className="font-semibold text-white">Kilogramos (kg)</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-cream/75">Moneda operativa</dt>
                <dd className="font-semibold text-white">Bolivianos (Bs)</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-cream/75">Motor de ruteo</dt>
                <dd className="font-semibold text-white">HiGHS MILP + Clarke-Wright</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-cream/75">Nodos</dt>
                <dd className="font-semibold text-white">DEPOT / COMMUNITY</dd>
              </div>
            </dl>
          </div>
        </section>

        <section
          aria-label="Pilares del sistema"
          className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          <article className="rounded-xl border border-castana/15 bg-white p-5 shadow-sm">
            <Truck className="h-6 w-6 text-castana" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-forest-dark">
              Costos reales en Bolivianos
            </h2>
            <p className="mt-1 text-sm text-forest-dark/75">
              Combustible y mantenimiento por kilómetro recorrido más chofer y
              ayudantes por viaje, auditables por vehículo.
            </p>
          </article>

          <article className="rounded-xl border border-castana/15 bg-white p-5 shadow-sm">
            <Route className="h-6 w-6 text-leaf" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-forest-dark">
              Ruteo vial auditable
            </h2>
            <p className="mt-1 text-sm text-forest-dark/75">
              Distancia vial real entre comunidades y centros de acopio; cota
              Haversine solo como verificación de consistencia.
            </p>
          </article>

          <article className="rounded-xl border border-castana/15 bg-white p-5 shadow-sm">
            <ShieldCheck className="h-6 w-6 text-forest" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-forest-dark">
              Seguridad por rol en servidor
            </h2>
            <p className="mt-1 text-sm text-forest-dark/75">
              Row-Level Security por usuario propietario y acceso administrativo
              verificado exclusivamente desde servidor.
            </p>
          </article>
        </section>
      </main>
    </div>
  );
}
