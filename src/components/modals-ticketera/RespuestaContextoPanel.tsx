// src/components/modals-ticketera/RespuestaContextoPanel.tsx
// Columna de contexto del «Modo respuesta»: resumen IA, último mensaje del cliente (completo) e hilo compacto.
// No muestra notas internas. El cuerpo de cada mensaje lo dibuja TicketDetalle (renderCuerpo), que ya sabe
// resolver imágenes inline, el iframe del correo y los adjuntos.
import { useMemo, useState } from "react";
import { DownOutlined, RightOutlined, RobotOutlined } from "@ant-design/icons";
import type { ReactNode } from "react";

export type MensajeContexto = {
    id: number;
    bodyText: string | null;
    bodyHtml?: string | null;
    isInternal: boolean;
    direction: "INBOUND" | "OUTBOUND";
    createdAt: string;
    attachments?: Array<{ isInline?: boolean }>;
};

type Props<M extends MensajeContexto> = {
    aiSummary?: string | null;
    aiSummaryDetalle?: unknown;
    /** Mensajes del ticket en cualquier orden; las notas internas se descartan aquí. */
    mensajes: M[];
    renderCuerpo: (m: M) => ReactNode;
    autor: (m: M) => { name: string; role: string };
    formatFecha: (fecha: string) => string;
};

function leerTexto(valor: unknown, campo: string): string {
    if (!valor || typeof valor !== "object") return "";
    const v = (valor as Record<string, unknown>)[campo];
    return typeof v === "string" ? v.trim() : "";
}

/** Primera línea útil del mensaje para la vista plegada. */
function extracto(m: MensajeContexto): string {
    const base = m.bodyText?.trim()
        ? m.bodyText
        : (m.bodyHtml ?? "").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ");
    const limpio = base
        .replace(/&nbsp;/gi, " ")
        .replace(/\s+/g, " ")
        .trim();
    return limpio.length > 140 ? `${limpio.slice(0, 140)}…` : limpio || "(sin texto)";
}

function cantidadAdjuntos(m: MensajeContexto): number {
    return (m.attachments ?? []).filter((a) => !a.isInline).length;
}

export default function RespuestaContextoPanel<M extends MensajeContexto>({
    aiSummary,
    aiSummaryDetalle,
    mensajes,
    renderCuerpo,
    autor,
    formatFecha,
}: Props<M>) {
    const visibles = useMemo(
        () =>
            mensajes
                .filter((m) => !m.isInternal)
                .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()),
        [mensajes],
    );

    const ultimoCliente = useMemo(() => {
        for (let i = visibles.length - 1; i >= 0; i--) {
            const m = visibles[i];
            if (m && m.direction === "INBOUND") return m;
        }
        return null;
    }, [visibles]);

    const hilo = useMemo(() => visibles.filter((m) => m.id !== ultimoCliente?.id), [visibles, ultimoCliente]);

    const [abiertos, setAbiertos] = useState<Set<number>>(() => new Set());

    const alternar = (id: number) =>
        setAbiertos((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });

    const pendiente = leerTexto(aiSummaryDetalle, "pendiente");
    const posibleSolucion = leerTexto(aiSummaryDetalle, "posibleSolucion");

    return (
        <div className="space-y-5">
            {(aiSummary || pendiente || posibleSolucion) && (
                <section className="rounded-xl border border-blue-200 bg-blue-50/60 p-3">
                    <div className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-blue-700">
                        <RobotOutlined /> Resumen IA
                    </div>
                    {aiSummary && <p className="text-sm leading-relaxed text-gray-800">{aiSummary}</p>}
                    {pendiente && (
                        <p className="mt-2 text-xs leading-relaxed text-gray-700">
                            <span className="font-semibold text-amber-700">Pendiente: </span>
                            {pendiente}
                        </p>
                    )}
                    {posibleSolucion && (
                        <p className="mt-2 text-xs leading-relaxed text-gray-700">
                            <span className="font-semibold text-emerald-700">Posible solución: </span>
                            {posibleSolucion}
                        </p>
                    )}
                </section>
            )}

            {ultimoCliente && (
                <section>
                    <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                        Último mensaje del cliente
                    </div>
                    <div className="rounded-xl border border-l-4 border-blue-200 border-l-blue-500 bg-white">
                        <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-3 py-2">
                            <span className="truncate text-sm font-semibold text-gray-800">
                                {autor(ultimoCliente).name}
                            </span>
                            <span className="shrink-0 text-xs text-gray-500">{formatFecha(ultimoCliente.createdAt)}</span>
                        </div>
                        <div className="px-3 py-2">{renderCuerpo(ultimoCliente)}</div>
                    </div>
                </section>
            )}

            {hilo.length > 0 && (
                <section>
                    <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                        Hilo ({hilo.length} mensaje{hilo.length === 1 ? "" : "s"})
                    </div>
                    <div className="space-y-2">
                        {hilo.map((m) => {
                            const abierto = abiertos.has(m.id);
                            const esSoporte = m.direction === "OUTBOUND";
                            const adjuntos = cantidadAdjuntos(m);
                            return (
                                <div
                                    key={m.id}
                                    className={`rounded-lg border border-l-4 bg-white ${esSoporte ? "border-l-emerald-400" : "border-l-blue-300"
                                        } border-gray-200`}
                                >
                                    <button
                                        type="button"
                                        onClick={() => alternar(m.id)}
                                        className="flex w-full items-start gap-2 px-3 py-2 text-left hover:bg-gray-50"
                                    >
                                        <span className="mt-0.5 text-[10px] text-gray-400">
                                            {abierto ? <DownOutlined /> : <RightOutlined />}
                                        </span>
                                        <span className="min-w-0 flex-1">
                                            <span className="flex items-center justify-between gap-2">
                                                <span className="truncate text-xs font-semibold text-gray-700">
                                                    {esSoporte ? "Soporte" : "Cliente"} · {autor(m).name}
                                                </span>
                                                <span className="shrink-0 text-[11px] text-gray-400">
                                                    {formatFecha(m.createdAt)}
                                                </span>
                                            </span>
                                            {!abierto && (
                                                <span className="mt-0.5 block truncate text-xs text-gray-500">
                                                    {adjuntos > 0 ? `📎${adjuntos} · ` : ""}
                                                    {extracto(m)}
                                                </span>
                                            )}
                                        </span>
                                    </button>
                                    {abierto && <div className="border-t border-gray-100 px-3 py-2">{renderCuerpo(m)}</div>}
                                </div>
                            );
                        })}
                    </div>
                </section>
            )}

            {!ultimoCliente && hilo.length === 0 && (
                <p className="text-sm text-gray-400">Este ticket aún no tiene mensajes visibles para el cliente.</p>
            )}
        </div>
    );
}