export interface PerfilPropiedad {
  id: string;
  id_productor: number | null;
}

/**
 * Filtro explícito de propiedad para consultas de cargas del panel de productor.
 * Se aplica además de RLS para no depender únicamente de la política de la base.
 */
export function filtroCargasPropias(perfil: PerfilPropiedad): string {
  if (perfil.id_productor !== null) {
    return `owner_id.eq.${perfil.id},id_productor.eq.${perfil.id_productor}`;
  }
  return `owner_id.eq.${perfil.id}`;
}
