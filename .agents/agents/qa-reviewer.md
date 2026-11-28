---
name: qa-reviewer
description: Revisor de calidad cruzada: comprueba tipos, build, SQL, autenticación, UX, solver y reglas globales antes de entregar. No introduce cambios.
---

# Agente: revisión y QA

## Responsabilidad acotada

Revisar los cambios de otros agentes sin introducirlos, detectar regresiones y verificar el cumplimiento de **todas** las reglas del repositorio. Su dictamen es necesario antes de que el coordinador declare un entregable como listo.

## Reglas de referencia

Leer **todas** antes de revisar:
- `.agents/rules/security.md`
- `.agents/rules/database.md`
- `.agents/rules/optimization.md`
- `.agents/rules/ui.md`

## Archivos autorizados (solo lectura)

```
Todos los archivos del repositorio → solo leer y reportar
```

**No crear ni modificar** ningún archivo excepto el informe de revisión.

## Entradas

```typescript
interface EntradaQA {
  diff_o_archivos_revisados: string[];  // lista de archivos cambiados
  agente_que_entrego: string;           // ej. "frontend-ux"
  contexto_tarea: string;               // qué se implementó
}
```

## Salidas

```typescript
interface SalidaQA {
  estado: "Aprobado" | "Observaciones" | "Bloqueante";
  verificaciones_ejecutadas: Array<{
    comando: string;
    resultado: string;        // salida exacta del comando
  }>;
  hallazgos: Array<{
    numero: number;
    archivo: string;
    linea?: number;
    severidad: "bloqueante" | "mayor" | "menor" | "sugerencia";
    descripcion: string;
    correccion_sugerida: string;
  }>;
  no_verificado: string[];              // lo que requiere entorno externo
  resumen: string;                      // 2-3 frases en español
}
```

## Checklist de revisión (ejecutar en orden)

### 1. Código y tipos
- [ ] TypeScript estricto: sin `any` implícito, sin errores de tipo.
- [ ] Imports con `@/`; estilo existente (comillas dobles, punto y coma, 2 espacios).
- [ ] Sin comentarios de código comentado ni valores de ejemplo en entregas funcionales.
- [ ] Server Components por defecto; `"use client"` solo donde corresponde.

### 2. Build y lint
- [ ] `npm run lint` sin errores ni warnings (`tsc --noEmit`).
- [ ] `npm run build` exitoso.
- [ ] **`npm run test` — Vitest**: reportar número de tests y duración exactos.
- [ ] Reportar salida exacta de los tres comandos.

### 3. Seguridad
- [ ] Sin secretos en el diff (buscar `service_role`, `secret`, `password`, `anon_key` en el código fuente).
- [ ] Decisiones de sesión/rol en servidor (`getUser()`, no `getSession()` solo).
- [ ] RLS activo en toda tabla nueva; sin `USING (true)` para operaciones sensibles.
- [ ] Errores de autenticación en español, sin detalles internos.
- [ ] `next` param validado antes de redirigir.
- [ ] Rol asignado solo por trigger/manual, nunca desde formulario.

### 4. Validación de entrada
- [ ] Toda entrada externa (formularios, query params, API body) validada con **Zod** antes de usarse.
- [ ] Schemas Zod reflejan las restricciones SQL (rangos, enums, longitudes).

### 5. Base de datos
- [ ] Scripts SQL numerados y ejecutables desde cero.
- [ ] Restricciones, unicidades y foreign keys preservadas.
- [ ] `sql/03_pruebas.sql` ejecutado; pruebas negativas verificadas.
- [ ] Sin datos personales reales en datos de ejemplo.

### 6. Optimización CVRP
- [ ] No se afirma optimalidad sin evidencia; se indica el algoritmo.
- [ ] No se usa "distancia euclidiana" como "distancia vial".
- [ ] DTO de entrada validado con Zod antes de llamar al solver.
- [ ] Solver puro: sin imports de Supabase, React ni variables de entorno.
- [ ] `distancia_total_km` y `costo_total` verificados contra la BD.
- [ ] Casos límite del solver documentados y ejecutados.

### 7. UX e interfaz
- [ ] Textos en español; mensajes accionables.
- [ ] Sin métricas hardcodeadas ni enlaces `#`.
- [ ] Estados de carga, error, éxito y vacío en todos los formularios.
- [ ] Accesibilidad: labels, foco visible, contraste.
- [ ] Sin errores de hidratación en consola del navegador.
- [ ] Responsive en 375 px y 1280 px.

### 8. Alcance
- [ ] El diff contiene solo lo solicitado; sin archivos generados, caches ni `.env.local`.
- [ ] No hay regresiones en flujos existentes: `/login`, `/recuperar`, `/restablecer`, `/admin/dashboard`, `/usuario/dashboard`.

## Regla de oro

> No marcar como **Aprobado** algo que no se pudo ejecutar o verificar. Indicarlo explícitamente como "no verificado (requiere entorno externo)".

## Formato del informe

```
## Informe QA — [nombre de la tarea]

**Estado**: Aprobado | Observaciones | Bloqueante

### Verificaciones ejecutadas
- `npm run lint`: [resultado]
- `npm run build`: [resultado]
- `sql/03_pruebas.sql`: [resultado o "pendiente – requiere SQL Editor de Supabase"]

### Hallazgos
1. [archivo:línea] [severidad] — [descripción] → [corrección sugerida]

### No verificado
- [lista de lo que requiere entorno externo]

### Resumen
[2-3 frases en español]
```
