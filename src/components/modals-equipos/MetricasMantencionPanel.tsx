// src/components/modals-equipos/MetricasMantencionPanel.tsx
// Métricas estructuradas de una mantención de RIDS-Mant.General (EquipoMantencion.metricas).
// Umbrales «estándar» (decisión 02-12-2026):
//   rojo:     disco libre < 10 %, firmas de Defender > 7 días, Defender o tiempo real apagado,
//             Windows sin activar, batería < 50 %
//   amarillo: disco libre < 20 %, firmas > 3 días, reinicio pendiente, encendido > 14 días,
//             batería < 70 %, actualizaciones de Windows o Winget pendientes
import { clsx } from "./equipos.helpers";
import type { MetricasMantencionGeneral, MetricasMantencionFoto } from "./equipos.types";

type Tono = "ok" | "aviso" | "alerta" | "neutro";

type Indicador = {
    clave: string;
    texto: string;
    tono: Tono;
    detalle?: string;
};

const TONO_CLASES: Record<Tono, string> = {
    ok: "border-emerald-200 bg-emerald-50 text-emerald-700",
    aviso: "border-amber-200 bg-amber-50 text-amber-800",
    alerta: "border-rose-200 bg-rose-50 text-rose-700",
    neutro: "border-slate-200 bg-white text-slate-700",
};

function numero(valor: unknown): number | null {
    return typeof valor === "number" && Number.isFinite(valor) ? valor : null;
}

function booleano(valor: unknown): boolean | null {
    return typeof valor === "boolean" ? valor : null;
}

function fmt(valor: number, decimales = 1): string {
    return valor.toLocaleString("es-CL", { maximumFractionDigits: decimales });
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
    return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function indicadoresDisco(
    inicio: MetricasMantencionFoto | null,
    final: MetricasMantencionFoto | null
): Indicador[] {
    const foto = final ?? inicio;
    const libreGB = numero(foto?.discoLibreGB);
    const librePct = numero(foto?.discoLibrePct);

    if (libreGB === null || librePct === null) {
        return [];
    }

    const tono: Tono = librePct < 10 ? "alerta" : librePct < 20 ? "aviso" : "ok";
    const inicioGB = numero(inicio?.discoLibreGB);
    const diferencia = final && inicioGB !== null ? libreGB - inicioGB : null;

    return [
        {
            clave: "disco",
            texto: `Disco: ${fmt(libreGB)} GB libres (${fmt(librePct)} %)`,
            tono,
            ...(diferencia !== null && Math.abs(diferencia) >= 0.1
                ? { detalle: `${diferencia > 0 ? "+" : ""}${fmt(diferencia)} GB en la mantención` }
                : {}),
        },
    ];
}

function indicadoresFinal(final: MetricasMantencionFoto | null): Indicador[] {
    if (!final) {
        return [];
    }

    const lista: Indicador[] = [];

    const defenderActivo = booleano(final.defenderActivo);
    const tiempoReal = booleano(final.defenderTiempoReal);
    const firmasDias = numero(final.defenderFirmasDias);

    if (defenderActivo === false) {
        lista.push({ clave: "defender", texto: "Defender apagado", tono: "alerta" });
    } else if (tiempoReal === false) {
        lista.push({ clave: "defender", texto: "Protección en tiempo real apagada", tono: "alerta" });
    }

    if (firmasDias !== null) {
        lista.push({
            clave: "firmas",
            texto:
                firmasDias < 1
                    ? "Firmas de Defender al día"
                    : `Firmas de Defender: hace ${fmt(firmasDias, 0)} días`,
            tono: firmasDias > 7 ? "alerta" : firmasDias > 3 ? "aviso" : "ok",
        });
    }

    const activado = booleano(final.windowsActivado);

    if (activado !== null) {
        lista.push({
            clave: "windows",
            texto: activado ? "Windows activado" : "Windows sin activar",
            tono: activado ? "ok" : "alerta",
        });
    }

    const reinicio = booleano(final.reinicioPendiente);

    if (reinicio !== null) {
        lista.push({
            clave: "reinicio",
            texto: reinicio ? "Reinicio pendiente" : "Sin reinicio pendiente",
            tono: reinicio ? "aviso" : "ok",
        });
    }

    const dias = numero(final.diasEncendido);

    if (dias !== null && dias > 14) {
        lista.push({
            clave: "encendido",
            texto: `Encendido hace ${fmt(dias, 0)} días`,
            tono: "aviso",
        });
    }

    const salud = numero(final.bateriaSaludPct);

    if (booleano(final.bateriaPresente) && salud !== null) {
        lista.push({
            clave: "bateria",
            texto: `Batería: ${fmt(salud, 0)} % de salud`,
            tono: salud < 50 ? "alerta" : salud < 70 ? "aviso" : "ok",
        });
    }

    return lista;
}

function indicadorPendientes(clave: string, etiqueta: string, valor: unknown): Indicador[] {
    const cantidad = numero(valor);

    if (cantidad === null) {
        return [];
    }

    return [
        {
            clave,
            texto: cantidad === 0 ? `${etiqueta}: al día` : `${etiqueta}: ${cantidad} pendientes`,
            tono: cantidad === 0 ? "ok" : "aviso",
        },
    ];
}

export default function MetricasMantencionPanel({
    metricas,
    mantencionId,
}: {
    metricas: MetricasMantencionGeneral | null | undefined;
    mantencionId: number;
}) {
    if (!esObjeto(metricas)) {
        return null;
    }

    const inicio = esObjeto(metricas.inicio) ? (metricas.inicio as MetricasMantencionFoto) : null;
    const final = esObjeto(metricas.final) ? (metricas.final as MetricasMantencionFoto) : null;
    const actualizaciones = esObjeto(metricas.actualizaciones) ? metricas.actualizaciones : null;
    const temporales = esObjeto(metricas.temporales) ? metricas.temporales : null;
    const tareas = Array.isArray(metricas.tareas) ? metricas.tareas.filter(esObjeto) : [];

    const indicadores: Indicador[] = [
        ...indicadoresDisco(inicio, final),
        ...indicadoresFinal(final),
        ...indicadorPendientes("wu", "Windows Update", actualizaciones?.windowsUpdate),
        ...indicadorPendientes("winget", "Programas (Winget)", actualizaciones?.winget),
    ];

    const liberadoMB = numero(temporales?.liberadoMB);
    const eliminados = numero(temporales?.eliminados);

    if (liberadoMB !== null || eliminados !== null) {
        indicadores.push({
            clave: "temporales",
            texto: `Temporales: ${eliminados !== null ? `${fmt(eliminados, 0)} eliminados` : "—"}${liberadoMB !== null ? ` · ${fmt(liberadoMB)} MB` : ""
                }`,
            tono: "neutro",
        });
    }

    if (indicadores.length === 0 && tareas.length === 0) {
        return null;
    }

    const alertas = indicadores.filter((i) => i.tono === "alerta").length;
    const tareasConError = tareas.filter((tarea) => {
        const codigo = numero(tarea.codigo);
        return codigo !== null && codigo !== 0;
    }).length;
    const avisos = indicadores.filter((i) => i.tono === "aviso").length;

    return (
        <div className="mt-4 rounded-xl border border-slate-200 bg-white px-3 py-3">
            <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Estado del equipo
                </span>

                {alertas > 0 ? (
                    <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                        {alertas} {alertas === 1 ? "alerta" : "alertas"}
                    </span>
                ) : null}

                {avisos > 0 ? (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        {avisos} {avisos === 1 ? "aviso" : "avisos"}
                    </span>
                ) : null}

                {tareasConError > 0 ? (
                    <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                        {tareasConError} {tareasConError === 1 ? "tarea con error" : "tareas con error"}
                    </span>
                ) : null}

                {!final ? (
                    <span className="text-[11px] text-slate-400">
                        (sin medición final: mantención cancelada)
                    </span>
                ) : null}
            </div>

            {indicadores.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                    {indicadores.map((indicador) => (
                        <span
                            key={`${mantencionId}-${indicador.clave}`}
                            title={indicador.detalle}
                            className={clsx(
                                "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium",
                                TONO_CLASES[indicador.tono]
                            )}
                        >
                            {indicador.texto}
                            {indicador.detalle ? (
                                <span className="text-[11px] font-normal opacity-75">
                                    ({indicador.detalle})
                                </span>
                            ) : null}
                        </span>
                    ))}
                </div>
            ) : null}

            {tareas.length > 0 ? (
                <details className="mt-3" open={tareasConError > 0}>
                    <summary className="cursor-pointer text-sm font-semibold text-slate-700">
                        Ver detalle por tarea ({tareas.length})
                    </summary>

                    <div className="mt-2 overflow-x-auto">
                        <table className="w-full text-left text-xs">
                            <thead>
                                <tr className="border-b border-slate-200 text-slate-500">
                                    <th className="py-1.5 pr-3 font-medium">Tarea</th>
                                    <th className="py-1.5 pr-3 font-medium">Resultado</th>
                                    <th className="py-1.5 text-right font-medium">Duración</th>
                                </tr>
                            </thead>
                            <tbody>
                                {tareas.map((tarea, index) => {
                                    const codigo = numero(tarea.codigo);
                                    const segundos = numero(tarea.segundos);

                                    return (
                                        <tr
                                            key={`${mantencionId}-tarea-${index}`}
                                            className="border-b border-slate-100 last:border-0"
                                        >
                                            <td className="py-1.5 pr-3 text-slate-700">
                                                {typeof tarea.titulo === "string" ? tarea.titulo : "—"}
                                            </td>
                                            <td className="py-1.5 pr-3">
                                                {codigo === null ? (
                                                    <span className="text-slate-400">—</span>
                                                ) : codigo === 0 ? (
                                                    <span className="font-semibold text-emerald-700">OK</span>
                                                ) : (
                                                    <span className="font-semibold text-rose-700">
                                                        Error (código {codigo})
                                                    </span>
                                                )}
                                            </td>
                                            <td className="py-1.5 text-right text-slate-600">
                                                {segundos === null ? "—" : `${fmt(segundos)} s`}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </details>
            ) : null}
        </div>
    );
}