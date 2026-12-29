import type {
  CSSProperties,
} from "react";

export interface Tecnico {
  id_tecnico:
  number;

  nombre:
  string;
}

export interface TecnicoRelacion {
  tecnico:
  Tecnico;
}

export interface Empresa {
  id_empresa:
  number;

  nombre:
  string;

  isActive?:
  boolean;
}

export interface Sucursal {
  id_sucursal:
  number;

  nombre:
  string;

  direccion?:
  string |
  null;

  latitud?:
  number |
  null;

  longitud?:
  number |
  null;
}

export type OrigenVisita =
  "MANUAL" |
  "AGENDA";

export interface FormularioVisitaAsociada {
  id_visita:
  number;

  agendaId?:
  number |
  null;

  status:
  string;

  origen:
  OrigenVisita |
  string;

  inicio?:
  string |
  null;

  fin?:
  string |
  null;
}

export type EstadoAgenda =
  | "PROGRAMADA"
  | "NOTIFICADA"
  | "EN_RUTA"
  | "INICIADA"
  | "COMPLETADA"
  | "CANCELADA";

export type TipoEmpresaAgenda =
  "INTERNA" |
  "EXTERNA";

export function getAgendaEstadoLabel(
  estado?:
    string |
    null
): string {
  const labels:
    Record<
      EstadoAgenda,
      string
    > = {
    PROGRAMADA:
      "Programada",

    NOTIFICADA:
      "Notificada",

    EN_RUTA:
      "En ruta",

    INICIADA:
      "Iniciada",

    COMPLETADA:
      "Completada",

    CANCELADA:
      "Cancelada",
  };

  const key =
    String(
      estado ??
      "PROGRAMADA"
    )
      .toUpperCase() as
    EstadoAgenda;

  return (
    labels[key] ??
    String(
      estado ??
      "Sin estado"
    ).replace(
      /_/g,
      " "
    )
  );
}

export function getAgendaEstadoBadgeStyle(
  estado?:
    string |
    null
): CSSProperties {
  const key =
    String(
      estado ??
      ""
    ).toUpperCase();

  if (
    key ===
    "INICIADA"
  ) {
    return {
      color:
        "var(--agenda-iniciada-text, #047857)",

      background:
        "var(--agenda-iniciada-bg, #ecfdf5)",

      border:
        "1px solid var(--agenda-iniciada-border, #a7f3d0)",
    };
  }

  if (
    key ===
    "EN_RUTA"
  ) {
    return {
      color:
        "var(--agenda-en-ruta-text, #1d4ed8)",

      background:
        "var(--agenda-en-ruta-bg, #eff6ff)",

      border:
        "1px solid var(--agenda-en-ruta-border, #bfdbfe)",
    };
  }

  if (
    key ===
    "COMPLETADA"
  ) {
    return {
      color:
        "var(--agenda-completada-text, #475569)",

      background:
        "var(--agenda-completada-bg, #f8fafc)",

      border:
        "1px solid var(--agenda-completada-border, #cbd5e1)",
    };
  }

  if (
    key ===
    "CANCELADA"
  ) {
    return {
      color:
        "var(--agenda-cancelada-text, #be123c)",

      background:
        "var(--agenda-cancelada-bg, #fff1f2)",

      border:
        "1px solid var(--agenda-cancelada-border, #fecdd3)",
    };
  }

  return {
    color:
      "var(--agenda-programada-text, #92400e)",

    background:
      "var(--agenda-programada-bg, #fffbeb)",

    border:
      "1px solid var(--agenda-programada-border, #fde68a)",
  };
}

export function getAgendaEstadoEventColor(
  estado?:
    string |
    null
): string {
  const key =
    String(
      estado ??
      ""
    ).toUpperCase();

  if (
    key ===
    "INICIADA"
  ) {
    return "#10b981";
  }

  if (
    key ===
    "EN_RUTA"
  ) {
    return "#2563eb";
  }

  if (
    key ===
    "COMPLETADA"
  ) {
    return "#64748b";
  }

  if (
    key ===
    "CANCELADA"
  ) {
    return "#e11d48";
  }

  return "#f59e0b";
}

export interface AgendaVisita {
  id:
  number;

  fecha:
  string;

  tipo:
  string;

  estado:
  EstadoAgenda |
  string;

  /*
   * Empresa interna del CRM.
   */
  empresaId?:
  number |
  null;

  empresa:
  Empresa |
  null;

  /*
   * Nombre utilizado cuando la agenda
   * corresponde a una empresa que no existe
   * en el CRM.
   *
   * También sigue siendo utilizado por el
   * flujo de sincronización con Outlook.
   */
  empresaExternaNombre?:
  string |
  null;

  /*
   * Finalidad opcional de la visita.
   */
  finalidad?:
  string |
  null;

  sucursalId?:
  number |
  null;

  sucursal?:
  Sucursal |
  null;

  destinoNombre?:
  string |
  null;

  destinoDireccion?:
  string |
  null;

  destinoLatitud?:
  number |
  null;

  destinoLongitud?:
  number |
  null;

  tecnicos:
  TecnicoRelacion[];

  horaInicio?:
  string |
  null;

  horaFin?:
  string |
  null;

  fechaInicioRuta?:
  string |
  null;

  fechaInicioVisita?:
  string |
  null;

  visitaId?:
  number |
  null;

  visitaStatus?:
  string |
  null;

  visitaOrigen?:
  OrigenVisita |
  string |
  null;

  visita?:
  FormularioVisitaAsociada |
  null;

  notas?:
  string |
  null;

  mensaje?:
  string |
  null;
}