// src/components/modals-visitas/visitaSospechosa.ts
//
// Reglas para marcar una visita «a revisar». Son las mismas del backend
// (src/utils/visitas/visita-revisar.ts):
//  - dura UMBRAL_HORAS_VISITA (9) horas o más;
//  - se cerró otro día (hora de Chile);
//  - la hora de cierre está en el futuro;
//  - sin duración: COMPLETADA con menos de 1 minuto (p. ej. agenda cerrada en bloque);
//  - fuera de horario: empieza o termina fuera de lunes a sábado 08:00–18:00
//    (con MARGEN_HORARIO_MIN de tolerancia) o en domingo; solo desde FUERA_HORARIO_DESDE;
//  - posible duplicada: la calcula SOLO el backend (necesita las otras visitas) y
//    llega en `motivosServidor` (campo `revisar` del listado).
// Solo es un aviso: no cambia ningún dato ni el cálculo de horas.

export const UMBRAL_HORAS_VISITA = 9;

/* Horario laboral (hora de Chile): mismos valores que el backend */
export const HORARIO_LABORAL_INICIO = "08:00";
export const HORARIO_LABORAL_FIN = "18:00";
export const MARGEN_HORARIO_MIN = 30;
/** Primer día que se revisa (las horas corridas de ene–abr ya se corrigieron). */
export const FUERA_HORARIO_DESDE = "2026-01-01";

/* Mismo texto que el backend (TEXTO_SIN_DURACION) para no mostrarlo dos veces */
export const TEXTO_SIN_DURACION = "Sin duración (cerrada en menos de 1 min)";

export type ResultadoVisitaSospechosa = {
    sospechosa: boolean;
    motivos: string[];
    horas: number | null;
};

const ZONA = "America/Santiago";

function diaChile(fecha: Date) {
    // "2026-12-23" en hora de Chile
    return fecha.toLocaleDateString("sv-SE", { timeZone: ZONA });
}

function diaMesChile(fecha: Date) {
    return fecha.toLocaleDateString("es-CL", { timeZone: ZONA, day: "2-digit", month: "2-digit" });
}

function aMinutos(hhmm: string) {
    const [h, m] = hhmm.split(":").map(Number);
    return (h ?? 0) * 60 + (m ?? 0);
}

const LIMITE_TEMPRANO_MIN = aMinutos(HORARIO_LABORAL_INICIO) - MARGEN_HORARIO_MIN;
const LIMITE_TARDE_MIN = aMinutos(HORARIO_LABORAL_FIN) + MARGEN_HORARIO_MIN;

/** Hora "HH:mm" (24 h) y si es domingo, en hora de Chile */
function horaChile(fecha: Date) {
    const partes = new Intl.DateTimeFormat("en-GB", {
        timeZone: ZONA,
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
        weekday: "short",
    }).formatToParts(fecha);
    const valor = (t: string) => partes.find((p) => p.type === t)?.value ?? "";
    const hhmm = `${valor("hour")}:${valor("minute")}`;
    return { hhmm, minutos: aMinutos(hhmm), domingo: valor("weekday") === "Sun" };
}

/** Detalle de por qué está fuera de horario, o null si está dentro */
function fueraDeHorario(ini: Date, end: Date | null): string | null {
    if (diaChile(ini) < FUERA_HORARIO_DESDE) return null;

    const detalles: string[] = [];
    const hi = horaChile(ini);
    if (hi.minutos < LIMITE_TEMPRANO_MIN || hi.minutos >= LIMITE_TARDE_MIN) {
        detalles.push(`empezó ${hi.hhmm}`);
    }
    let domingo = hi.domingo;

    if (end) {
        const hf = horaChile(end);
        if (hf.minutos > LIMITE_TARDE_MIN || hf.minutos < LIMITE_TEMPRANO_MIN) {
            detalles.push(`terminó ${hf.hhmm}`);
        }
        domingo = domingo || hf.domingo;
    }
    if (domingo) detalles.push("en domingo");

    return detalles.length > 0 ? `Fuera de horario laboral (${detalles.join(", ")})` : null;
}

export function evaluarVisitaSospechosa(
    inicio?: string | Date | null,
    fin?: string | Date | null,
    opciones: { status?: string | null; motivosServidor?: string[] | null } = {}
): ResultadoVisitaSospechosa {
    const motivos: string[] = [];
    let horas: number | null = null;

    const ini = inicio ? new Date(inicio) : null;
    const end = fin ? new Date(fin) : null;

    const iniValido = ini !== null && !Number.isNaN(ini.getTime());
    const endValido = end !== null && !Number.isNaN(end.getTime());

    if (ini && end && iniValido && endValido) {
        const ms = end.getTime() - ini.getTime();
        horas = Math.max(0, ms / 3_600_000);

        if (horas >= UMBRAL_HORAS_VISITA) {
            motivos.push(`Dura ${horas.toFixed(1)} h (${UMBRAL_HORAS_VISITA} h o más)`);
        }
        if (diaChile(ini) !== diaChile(end)) {
            motivos.push(`Se cerró otro día (${diaMesChile(end)})`);
        }
        if (end.getTime() > Date.now() + 5 * 60 * 1000) {
            motivos.push("La hora de cierre está en el futuro");
        }
        if (String(opciones.status ?? "").toUpperCase() === "COMPLETADA" && ms < 60_000) {
            motivos.push(TEXTO_SIN_DURACION);
        }
    }

    if (ini && iniValido) {
        const fuera = fueraDeHorario(ini, end && endValido ? end : null);
        if (fuera) motivos.push(fuera);
    }

    // Motivos del servidor (posible duplicada / sin duración), sin repetir
    for (const m of opciones.motivosServidor ?? []) {
        if (m && !motivos.includes(m)) motivos.push(m);
    }

    return { sospechosa: motivos.length > 0, motivos, horas };
}