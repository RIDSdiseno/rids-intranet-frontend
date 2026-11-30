// src/components/modals-equipos/equipos.helpers.ts
import { TipoEquipo, type TipoEquipoValue } from "../modals-gestioo/types";
import type {
    ActorLite,
    EquipoHistorialItem,
    EstadoEquipo,
    RequiredEquipoFields,
    EquipoAgentFull,
} from "./equipos.types";

export type AgentEventMetadata = {

    source?: string | null;
    platform?: string | null;
    ejecutadoPor?: string | null;


    tecnicoInstaladorId?:
    number | null;

    tecnicoInstaladorNombre?:
    string | null;

    tecnicoInstaladorEmail?:
    string | null;


    usuarioSistemaEjecutor?:
    string | null;

    usuarioWindowsEjecutor?:
    string | null;

    taskUserConfigurado?:
    string | null;


    usuarioMacEjecutor?:
    string | null;

    launchdLabel?:
    string | null;

    fileVaultEstado?:
    string | null;


    agenteVersion?:
    string | null;

    lastBootAt?:
    string | null;

    uptimeText?:
    string | null;

    uptimeSeconds?:
    number | string | null;


    /*
     * =====================================================
     * IDENTIDAD / SOLICITANTE
     * =====================================================
     */

    solicitanteEmail?:
    string | null;

    solicitanteEmailFuente?:
    string | null;

    solicitanteDetectadoEmail?:
    string | null;

    solicitanteDetectadoId?:
    number | null;

    solicitanteActualId?:
    number | null;

    solicitanteIdFinal?:
    number | null;

    dominioEmpresa?:
    string | null;


    conflictoCorreos?:
    boolean | null;

    correoSeleccionadoPorTecnico?:
    boolean | null;

    seleccionManualPersistida?:
    boolean | null;

    fuenteConfiableParaAsignar?:
    boolean | null;


    requiereRevisionSolicitanteAgente?:
    boolean | null;

    requiereRevisionSolicitante?:
    boolean | null;

    motivoRevisionSolicitante?:
    string | null;
};

export const ESTADO_EQUIPO_OPTIONS: Array<{
    value: EstadoEquipo;
    label: string;
}> = [
        { value: "ACTIVO", label: "Activo" },
        { value: "EN_STOCK", label: "En stock" },
        { value: "DADO_DE_BAJA", label: "Dado de baja" },
        { value: "EN_RIDS", label: "En RIDS" },
        { value: "EN_GARANTIA", label: "En garantía" },
        { value: "EN_TALLER_EXTERNO", label: "En taller externo" },
        { value: "VENDIDO", label: "Vendido" },
    ];

export const REQUIRED_FIELDS_BY_TIPO: Record<TipoEquipoValue, RequiredEquipoFields> = {
    [TipoEquipo.GENERICO]: { procesador: true, ram: true, disco: true },
    [TipoEquipo.NOTEBOOK]: { procesador: true, ram: true, disco: true },
    [TipoEquipo.ALL_IN_ONE]: { procesador: true, ram: true, disco: true },
    [TipoEquipo.DESKTOP]: { procesador: true, ram: true, disco: true },
    [TipoEquipo.CPU]: { procesador: true, ram: true, disco: true },
    [TipoEquipo.EQUIPO_ARMADO]: { procesador: true, ram: true, disco: true },

    [TipoEquipo.IMPRESORA]: { procesador: false, ram: false, disco: false },
    [TipoEquipo.SCANNER]: { procesador: false, ram: false, disco: false },
    [TipoEquipo.LASER]: { procesador: false, ram: false, disco: false },
    [TipoEquipo.LED]: { procesador: false, ram: false, disco: false },
    [TipoEquipo.MONITOR]: { procesador: false, ram: false, disco: false },
    [TipoEquipo.ROUTER]: { procesador: false, ram: false, disco: false },
    [TipoEquipo.CARGADOR]: { procesador: false, ram: false, disco: false },
    [TipoEquipo.INSUMOS_COMPUTACIONALES]: { procesador: false, ram: false, disco: false },
    [TipoEquipo.RELOJ_CONTROL]: { procesador: false, ram: false, disco: false },
    [TipoEquipo.OTRO]: { procesador: false, ram: false, disco: false },

    [TipoEquipo.NAS]: { procesador: false, ram: false, disco: true },
    [TipoEquipo.DISCO_DURO_EXTERNO]: { procesador: false, ram: false, disco: true },
};

export const ADICIONAL_TIPOS = [
    "MONITOR",
    "IMPRESORA",
    "CARGADOR",
    "MOUSE",
    "TECLADO",
    "DOCKING",
    "ADAPTADOR",
    "BOLSO",
    "UPS",
    "AURICULARES",
    "OTRO",
] as const;

export const ADICIONAL_TIPO_LABEL: Record<string, string> = {
    MONITOR: "Monitor",
    IMPRESORA: "Impresora",
    CARGADOR: "Cargador",
    MOUSE: "Mouse",
    TECLADO: "Teclado",
    DOCKING: "Docking",
    ADAPTADOR: "Adaptador",
    BOLSO: "Bolso",
    UPS: "UPS",
    AURICULARES: "Auriculares",
    OTRO: "Otro",
};

export const fieldLabels: Record<string, string> = {
    serial: "Serial",
    marca: "Marca",
    modelo: "Modelo",
    anioPc: "Año PC",
    anioPcOrigen: "Origen Año PC",
    procesador: "CPU",
    ram: "RAM",
    disco: "Disco",
    propiedad: "Propiedad",
    propietarioExterno: "Dueño externo",
    observaciones: "Observaciones",
    estado: "Estado",
    empresaId: "Empresa",
    idSolicitante: "Solicitante",
    macWifi: "MAC WiFi",
    so: "Sistema Operativo",
    tipoDd: "Tipo Disco",
    estadoAlm: "Estado Almacenamiento",
    office: "Office",
    teamViewer: "TeamViewer",
    redEthernet: "Red Ethernet (MAC)",
    claveTv: "Clave TeamViewer",
    revisado: "Revisado",

    // Agente
    hostname: "Hostname",
    usuarioActual: "Usuario actual",
    localIp: "IP local",
    publicIp: "IP pública",
    macAddress: "MAC principal",
    lastBootAt: "Último arranque",
    estadoAgente: "Estado del agente",
    agenteVersion: "Versión del agente",

    solicitanteDetectadoEmail:
        "Correo detectado",

    solicitanteDetectadoId:
        "Solicitante detectado",

    requiereRevisionSolicitante:
        "Requiere revisión de solicitante",

    motivoRevisionSolicitante:
        "Motivo de revisión",

    // Disco
    diskTotalGb:
        "Capacidad de disco",

    diskFreeGb:
        "Espacio libre en disco",

    // OneDrive
    oneDriveEstado:
        "Estado OneDrive",

    oneDriveUsuario:
        "Usuario OneDrive",

    oneDriveOperativo:
        "OneDrive operativo",

    oneDriveInstalado:
        "OneDrive instalado",

    oneDriveEnEjecucion:
        "OneDrive en ejecución",

    oneDriveVersion:
        "Versión OneDrive",

    // Batería

    bateriaEstado:
        "Estado de batería",

    bateriaSaludPorcentaje:
        "Salud de batería",

    bateriaDesgastePorcentaje:
        "Desgaste de batería",

    bateriaCapacidadCompletaMWh:
        "Capacidad carga completa",

    bateriaCiclos:
        "Ciclos de batería",

    adicionalesResumen:
        "Adicionales",
};

export const HIDDEN_HISTORY_FIELDS =
    new Set([
        "origen",
        "accionAgente",
    ]);

export const actionLabels: Record<string, string> = {
    CREATE: "Equipo creado",
    UPDATE: "Equipo actualizado",
    DELETE: "Equipo eliminado",
};

export function clsx(...xs: Array<string | false | null | undefined>) {
    return xs.filter(Boolean).join(" ");
}

export function toUC(s?: string | null) {
    return s ? s.toUpperCase() : "";
}

export function formatRut(value?: string | null) {
    if (!value) return "Sin RUT";

    const clean = String(value).replace(/[^0-9kK]/g, "").toUpperCase();

    if (!clean) return "Sin RUT";
    if (clean.length <= 1) return clean;

    const cuerpo = clean.slice(0, -1);
    const dv = clean.slice(-1);

    return `${cuerpo.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}-${dv}`;
}

export function getEstadoEquipoLabel(value?: string | null) {
    return ESTADO_EQUIPO_OPTIONS.find((opt) => opt.value === value)?.label ?? "Activo";
}

export function getEstadoEquipoClass(value?: string | null) {
    switch (value) {
        case "ACTIVO":
            return "bg-emerald-50 text-emerald-700 border-emerald-200";
        case "EN_STOCK":
            return "bg-blue-50 text-blue-700 border-blue-200";
        case "EN_RIDS":
            return "bg-amber-50 text-amber-700 border-amber-200";
        case "EN_GARANTIA":
            return "bg-cyan-50 text-cyan-700 border-cyan-200";
        case "EN_TALLER_EXTERNO":
            return "bg-purple-50 text-purple-700 border-purple-200";
        case "DADO_DE_BAJA":
            return "bg-rose-50 text-rose-700 border-rose-200";
        case "VENDIDO":
            return "bg-slate-100 text-slate-700 border-slate-300";
        default:
            return "bg-slate-50 text-slate-700 border-slate-200";
    }
}

export function getAnioPcOrigenLabel(value?: string | null) {
    switch (value) {
        case "AUTO":
            return "Calculado automáticamente";
        case "MANUAL":
            return "Modificado manualmente";
        case "NO_DETERMINADO":
            return "No determinado";
        default:
            return "No determinado";
    }
}

export function actorName(actor: ActorLite | null | undefined) {
    if (!actor) return "Sistema";

    if (typeof actor === "string") {
        return actor.trim() || "Sistema";
    }

    return actor.nombre?.trim() || actor.email?.trim() || "Sistema";
}

export function getChanges(h: EquipoHistorialItem) {
    return h.changes ?? h.diff ?? null;
}

export function getAgentEventMetadata(
    metadata: unknown
): AgentEventMetadata {

    if (
        !metadata
    ) {
        return {};
    }


    if (
        typeof metadata ===
        "string"
    ) {

        try {

            const parsed =
                JSON.parse(
                    metadata
                );

            if (
                parsed &&
                typeof parsed ===
                "object" &&
                !Array.isArray(
                    parsed
                )
            ) {

                return parsed as
                    AgentEventMetadata;
            }

            return {};

        }
        catch {

            return {};
        }
    }


    if (
        typeof metadata !==
        "object" ||
        Array.isArray(
            metadata
        )
    ) {

        return {};
    }


    return metadata as
        AgentEventMetadata;
}

export function getTecnicoInstaladorLabel(metadata: unknown) {
    const meta = getAgentEventMetadata(metadata);

    return (
        meta.tecnicoInstaladorNombre?.trim() ||
        meta.tecnicoInstaladorEmail?.trim() ||
        null
    );
}

export function agenteEstadoClasses(estado?: string | null) {
    switch (estado) {
        case "ACTIVO":
            return "border-emerald-200 bg-emerald-50 text-emerald-800";
        case "ADVERTENCIA":
            return "border-amber-200 bg-amber-50 text-amber-800";
        case "CRITICO":
            return "border-rose-200 bg-rose-50 text-rose-800";
        case "SIN_CONEXION":
            return "border-slate-300 bg-slate-100 text-slate-700";
        case "DESINSTALADO":
            return "border-violet-200 bg-violet-50 text-violet-700";
        default:
            return "border-slate-200 bg-slate-50 text-slate-600";
    }
}

/* Etiqueta del estado del agente (mismos textos que el dashboard de agentes). */
export function agenteEstadoLabel(estado?: string | null) {
    const labels: Record<string, string> = {
        ACTIVO: "Activo",
        SIN_CONEXION: "Sin conexión",
        SIN_AGENTE: "Sin agente",
        DESINSTALADO: "Desinstalado",
        ADVERTENCIA: "Advertencia",
        CRITICO: "Crítico",
    };

    return labels[String(estado ?? "")] ?? String(estado ?? "—");
}

export function diskUsedPercent(equipo?: EquipoAgentFull | null) {
    if (
        !equipo?.diskTotalGb ||
        equipo.diskFreeGb === null ||
        equipo.diskFreeGb === undefined
    ) {
        return null;
    }

    const total = Number(equipo.diskTotalGb);
    const free = Number(equipo.diskFreeGb);

    if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(free)) {
        return null;
    }

    return Math.round(((total - free) / total) * 100);
}

export function getBatteryStatusLabel(
    estado?: string | null
) {
    switch (
    String(
        estado ?? ""
    ).toUpperCase()
    ) {
        case "BUENA":
            return "Buena";

        case "DESGASTADA":
            return "Desgastada";

        case "CRITICA":
            return "Crítica";

        case "SIN_DATOS":
            return "Sin datos";

        case "SIN_BATERIA":
            return "Sin batería";

        default:
            return "Sin información";
    }
}

export function getBatteryStatusClass(
    estado?: string | null
) {
    switch (
    String(
        estado ?? ""
    ).toUpperCase()
    ) {
        case "BUENA":
            return (
                "border-emerald-200 " +
                "bg-emerald-50 " +
                "text-emerald-700"
            );

        case "DESGASTADA":
            return (
                "border-amber-200 " +
                "bg-amber-50 " +
                "text-amber-700"
            );

        case "CRITICA":
            return (
                "border-rose-200 " +
                "bg-rose-50 " +
                "text-rose-700"
            );

        case "SIN_DATOS":
        case "SIN_BATERIA":
            return (
                "border-slate-200 " +
                "bg-slate-50 " +
                "text-slate-600"
            );

        default:
            return (
                "border-slate-200 " +
                "bg-slate-50 " +
                "text-slate-600"
            );
    }
}

export function getBatteryBarClass(
    health?: number | null
) {
    if (
        health === null ||
        health === undefined
    ) {
        return "bg-slate-300";
    }

    if (
        health < 60
    ) {
        return "bg-rose-500";
    }

    if (
        health < 80
    ) {
        return "bg-amber-500";
    }

    return "bg-emerald-500";
}

export function formatBatteryMWh(
    value?: number | null
) {
    if (
        value === null ||
        value === undefined
    ) {
        return "—";
    }

    return `${new Intl.NumberFormat(
        "es-CL"
    ).format(value)} mWh`;
}

export const PROPIEDAD_EQUIPO_OPTIONS = [
    { value: "Empresa", label: "Empresa" },
    { value: "Personal", label: "Personal" },
    { value: "Externo", label: "Externo" },
] as const;

export function getPropiedadEquipoLabel(
    propiedad?: string | null,
    propietarioExterno?: string | null
) {
    if (propiedad === "Externo") {
        return propietarioExterno
            ? `Externo: ${propietarioExterno}`
            : "Externo";
    }

    if (propiedad === "Personal") {
        return "Personal";
    }

    if (propiedad === "Empresa") {
        return "Empresa";
    }

    return "No definido";
}

export function getPropiedadEquipoClass(propiedad?: string | null) {
    switch (propiedad) {
        case "Empresa":
            return "border-emerald-200 bg-emerald-50 text-emerald-800";
        case "Personal":
            return "border-indigo-200 bg-indigo-50 text-indigo-800";
        case "Externo":
            return "border-amber-200 bg-amber-50 text-amber-800";
        default:
            return "border-slate-200 bg-slate-50 text-slate-600";
    }
}