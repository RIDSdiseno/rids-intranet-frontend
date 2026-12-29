// src/components/modals-ticketera/TicketIaPanel.tsx
// Resumen del ticket generado por IA y aviso «posible no-ticket» (solo usuarios internos).
// Fuente: Ticket.aiSummary / aiNoTicket (los llena el backend al crear y al responder el cliente).
// Al abrir el ticket, si no tiene resumen o hay mensajes posteriores al resumen, se genera solo.
// Línea corta siempre visible + «Ver detalle» con problema, datos clave, lo hecho, pendiente y adjuntos,
// más «Posible solución» y «Soluciones anteriores» (tickets parecidos ya cerrados, con enlace).

import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Popconfirm, Tooltip, message } from "antd";
import { CloseCircleOutlined, DownOutlined, ExclamationCircleFilled, LoadingOutlined, ReloadOutlined, RobotOutlined, UpOutlined } from "@ant-design/icons";

import { api } from "../../api/api";

export type TicketIaCampos = {
    id: number;
    status: string;
    aiSummary?: string | null;
    aiSummaryAt?: string | null;
    aiSummaryDetalle?: unknown;
    aiNoTicket?: boolean | null;
    aiNoTicketTipo?: string | null;
    aiNoTicketMotivo?: string | null;
    messages?: Array<{ isInternal: boolean; createdAt: string }>;
};

const TIPO_NO_TICKET_LABEL: Record<string, string> = {
    RESPUESTA_AUTOMATICA: "Respuesta automática",
    BOLETIN_PUBLICIDAD: "Boletín o publicidad",
    NOTIFICACION_SISTEMA: "Notificación de sistema",
    AGRADECIMIENTO_CIERRE: "Agradecimiento / cierre",
    SPAM: "Spam",
    OTRO: "Otro",
};

type DetalleResumen = {
    problema: string;
    datosClave: string[];
    acciones: string[];
    pendiente: string;
    adjuntos: string[];
    solucionesAnteriores: Array<{ ticketId: number; solucion: string }>;
    posibleSolucion: string;
    ticketsRevisados: number | null;
};

/** Lee el JSON guardado sin confiar en su forma (resúmenes antiguos no lo tienen). */
function leerDetalle(valor: unknown): DetalleResumen | null {
    if (!valor || typeof valor !== "object") return null;
    const v = valor as Record<string, unknown>;
    const texto = (x: unknown) => (typeof x === "string" ? x.trim() : "");
    const lista = (x: unknown) => (Array.isArray(x) ? x.map(texto).filter(Boolean) : []);
    const soluciones = (Array.isArray(v.solucionesAnteriores) ? v.solucionesAnteriores : [])
        .map((s) => {
            const o = (s ?? {}) as Record<string, unknown>;
            return { ticketId: Number(o.ticketId), solucion: texto(o.solucion) };
        })
        .filter((s) => Number.isInteger(s.ticketId) && s.ticketId > 0 && s.solucion);
    const d = {
        problema: texto(v.problema),
        datosClave: lista(v.datosClave),
        acciones: lista(v.acciones),
        pendiente: texto(v.pendiente),
        adjuntos: lista(v.adjuntos),
        solucionesAnteriores: soluciones,
        posibleSolucion: texto(v.posibleSolucion),
        /** null en resúmenes generados antes de esta versión */
        ticketsRevisados: typeof v.ticketsRevisados === "number" ? v.ticketsRevisados : null,
    };
    return d.problema || d.pendiente || d.datosClave.length || d.acciones.length || d.adjuntos.length || soluciones.length
        ? d
        : null;
}

/** Si el último mensaje es más nuevo que esto, el backend ya está preparando el resumen: no se pide de nuevo. */
const MS_BACKEND_EN_CURSO = 30_000;

function hace(fecha?: string | null) {
    if (!fecha) return "";
    const minutos = Math.max(0, Math.round((Date.now() - new Date(fecha).getTime()) / 60_000));
    if (minutos < 1) return "recién";
    if (minutos < 60) return `hace ${minutos} min`;
    const horas = Math.round(minutos / 60);
    if (horas < 24) return `hace ${horas} h`;
    const dias = Math.round(horas / 24);
    return dias === 1 ? "hace 1 día" : `hace ${dias} días`;
}

type Props = {
    ticket: TicketIaCampos;
    /** Recarga el detalle del ticket. */
    onActualizado: () => void | Promise<void>;
    /** Cierra el ticket (usa la misma acción que el botón de estado). */
    onCerrar: () => void | Promise<void>;
};

export default function TicketIaPanel({ ticket, onActualizado, onCerrar }: Props) {
    const [generando, setGenerando] = useState(false);
    const [marcando, setMarcando] = useState(false);
    const [errorAuto, setErrorAuto] = useState<string | null>(null);
    /* Visible por defecto; si el usuario lo oculta, queda oculto en sus próximos tickets (este navegador) */
    const [verDetalle, setVerDetalle] = useState(() => {
        try {
            return localStorage.getItem("ticketIaDetalleOculto") !== "1";
        } catch {
            return false;
        }
    });

    const alternarDetalle = () =>
        setVerDetalle((v) => {
            try {
                localStorage.setItem("ticketIaDetalleOculto", v ? "1" : "0");
            } catch {
                /* sin almacenamiento: solo cambia en esta vista */
            }
            return !v;
        });

    const detalle = useMemo(() => leerDetalle(ticket.aiSummaryDetalle), [ticket.aiSummaryDetalle]);

    /* Una sola generación automática por ticket y por último mensaje */
    const intentadosRef = useRef<Set<string>>(new Set());

    const cerrado = ticket.status === "CLOSED" || ticket.status === "RESOLVED";
    const mostrarNoTicket = Boolean(ticket.aiNoTicket) && !cerrado;

    const ultimoMensajeAt = useMemo(() => {
        const fechas = (ticket.messages ?? []).filter((m) => !m.isInternal).map((m) => new Date(m.createdAt).getTime());
        return fechas.length ? Math.max(...fechas) : null;
    }, [ticket.messages]);

    const resumenAt = ticket.aiSummaryAt ? new Date(ticket.aiSummaryAt).getTime() : null;
    const desactualizado = ultimoMensajeAt !== null && (!ticket.aiSummary || resumenAt === null || ultimoMensajeAt > resumenAt + 5_000);

    const regenerar = async (automatico = false) => {
        setGenerando(true);
        setErrorAuto(null);
        try {
            await api.post(`/helpdesk/tickets/${ticket.id}/ia/resumen`);
            await onActualizado();
        } catch (err: any) {
            const texto = err?.response?.data?.message ?? "No se pudo generar el resumen.";
            if (automatico) setErrorAuto(texto);
            else message.error(texto);
        } finally {
            setGenerando(false);
        }
    };

    /* Al abrir: sin resumen o con mensajes nuevos → se genera solo */
    useEffect(() => {
        if (!desactualizado || ultimoMensajeAt === null) return;

        // En los no-ticket el resumen es solo manual (botón ⟳).
        if (ticket.aiNoTicket) return;

        // Mensaje recién llegado: el backend lo está resumiendo (espera 15 s); el detalle se recarga solo.
        if (Date.now() - ultimoMensajeAt < MS_BACKEND_EN_CURSO) return;

        const clave = `${ticket.id}-${ultimoMensajeAt}`;
        if (intentadosRef.current.has(clave)) return;
        intentadosRef.current.add(clave);

        void regenerar(true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ticket.id, desactualizado, ultimoMensajeAt, ticket.aiNoTicket]);

    const esTicket = async () => {
        setMarcando(true);
        try {
            await api.post(`/helpdesk/tickets/${ticket.id}/ia/es-ticket`);
            message.success("Marcado como ticket.");
            await onActualizado();
        } catch (err: any) {
            message.error(err?.response?.data?.message ?? "No se pudo actualizar el ticket.");
        } finally {
            setMarcando(false);
        }
    };

    return (
        <div className="mt-3 space-y-2">
            {mostrarNoTicket && (
                <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[13px]">
                    <ExclamationCircleFilled className="shrink-0 text-amber-500" />
                    <Tooltip title={ticket.aiNoTicketMotivo || "La IA cree que este correo no necesita atención de soporte."}>
                        <span className="min-w-0 flex-1 truncate text-slate-700">
                            <span className="font-semibold text-amber-800">
                                Posible no-ticket
                                {ticket.aiNoTicketTipo ? ` · ${TIPO_NO_TICKET_LABEL[ticket.aiNoTicketTipo] ?? ticket.aiNoTicketTipo}` : ""}
                            </span>
                            {ticket.aiNoTicketMotivo && <span className="text-slate-500"> — {ticket.aiNoTicketMotivo}</span>}
                        </span>
                    </Tooltip>
                    <div className="flex shrink-0 items-center gap-1">
                        <Popconfirm
                            title="Cerrar ticket"
                            description="Se cierra sin responder al cliente."
                            okText="Cerrar"
                            cancelText="Cancelar"
                            onConfirm={() => void onCerrar()}
                        >
                            <Button size="small" type="link" danger icon={<CloseCircleOutlined />} className="px-1">
                                Cerrar
                            </Button>
                        </Popconfirm>
                        <Button size="small" type="link" loading={marcando} onClick={() => void esTicket()} className="px-1">
                            Sí es un ticket
                        </Button>
                    </div>
                </div>
            )}

            <div className="rounded-xl border border-blue-200 border-l-4 border-l-blue-500 bg-gradient-to-r from-blue-50 to-white px-4 py-3 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-blue-700">
                        <RobotOutlined className="text-base" />
                        Resumen IA
                        {ticket.aiSummary && !generando && (
                            <span className="font-normal normal-case tracking-normal text-blue-400">· {hace(ticket.aiSummaryAt)}</span>
                        )}
                        {ticket.aiSummary && desactualizado && !generando && !ticket.aiNoTicket && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-amber-700">
                                hay mensajes nuevos
                            </span>
                        )}
                    </div>
                    <Tooltip title={ticket.aiSummary ? "Actualizar resumen" : "Generar resumen"}>
                        <Button size="small" type="text" icon={<ReloadOutlined />} disabled={generando} onClick={() => void regenerar()} />
                    </Tooltip>
                </div>

                <div className="mt-1.5 text-[15px] font-medium leading-relaxed text-slate-800">
                    {generando ? (
                        <span className="inline-flex items-center gap-2 text-sm font-normal text-blue-500">
                            <LoadingOutlined /> {ticket.aiSummary ? "Actualizando resumen…" : "Generando resumen…"}
                        </span>
                    ) : ticket.aiSummary ? (
                        ticket.aiSummary
                    ) : errorAuto ? (
                        <span className="text-sm font-normal text-slate-500">{errorAuto}</span>
                    ) : (
                        <span className="text-sm font-normal text-slate-400">
                            {ticket.aiNoTicket
                                ? "Posible no-ticket: el resumen no se genera solo. Pulsa ⟳ si lo necesitas."
                                : "Sin resumen todavía."}
                        </span>
                    )}
                </div>

                {detalle && !generando && (
                    <>
                        <button
                            type="button"
                            onClick={alternarDetalle}
                            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900"
                        >
                            {verDetalle ? <UpOutlined /> : <DownOutlined />}
                            {verDetalle ? "Ocultar detalle" : "Ver detalle"}
                        </button>

                        {verDetalle && (
                            <div className="mt-2 grid gap-3 border-t border-blue-100 pt-3 text-sm text-slate-700 md:grid-cols-2">
                                {detalle.problema && <SeccionDetalle titulo="Problema" texto={detalle.problema} />}
                                {detalle.pendiente && <SeccionDetalle titulo="Pendiente" texto={detalle.pendiente} destacado />}
                                {detalle.datosClave.length > 0 && <SeccionDetalle titulo="Datos clave" items={detalle.datosClave} />}
                                {detalle.acciones.length > 0 && <SeccionDetalle titulo="Lo que se ha hecho" items={detalle.acciones} />}
                                {detalle.adjuntos.length > 0 && <SeccionDetalle titulo="Adjuntos" items={detalle.adjuntos} />}

                                {detalle.solucionesAnteriores.length === 0 && detalle.ticketsRevisados !== null && (
                                    <p className="text-xs text-slate-400 md:col-span-2">
                                        {detalle.ticketsRevisados === 0
                                            ? "Soluciones anteriores: no hay tickets cerrados parecidos en los últimos 6 meses."
                                            : `Soluciones anteriores: se revisaron ${detalle.ticketsRevisados} ticket(s) parecido(s), pero ninguno trata del mismo problema.`}
                                    </p>
                                )}
                                {detalle.solucionesAnteriores.length > 0 && (
                                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2 md:col-span-2">
                                        {detalle.posibleSolucion && (
                                            <div className="mb-2">
                                                <div className="mb-1 text-[11px] font-bold uppercase tracking-wide text-emerald-700">
                                                    Posible solución
                                                    <span className="ml-1 font-normal normal-case tracking-normal text-emerald-600">
                                                        · según tickets anteriores, verifícala antes de aplicarla
                                                    </span>
                                                </div>
                                                <p className="leading-relaxed">{detalle.posibleSolucion}</p>
                                            </div>
                                        )}
                                        <div className="mb-1 text-[11px] font-bold uppercase tracking-wide text-emerald-700">
                                            Soluciones anteriores
                                        </div>
                                        <ul className="space-y-0.5 leading-relaxed">
                                            {detalle.solucionesAnteriores.map((s) => (
                                                <li key={s.ticketId}>
                                                    <a
                                                        href={`/helpdesk/tickets/${s.ticketId}`}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="mr-1 font-semibold text-emerald-700 hover:underline"
                                                        title="Abrir ese ticket en otra pestaña"
                                                    >
                                                        #{s.ticketId}
                                                    </a>
                                                    — {s.solucion}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}

function SeccionDetalle({ titulo, texto, items, destacado }: { titulo: string; texto?: string; items?: string[]; destacado?: boolean }) {
    return (
        <div className={destacado ? "rounded-lg bg-amber-50 px-3 py-2" : ""}>
            <div className={`mb-1 text-[11px] font-bold uppercase tracking-wide ${destacado ? "text-amber-700" : "text-blue-600"}`}>{titulo}</div>
            {texto && <p className="leading-relaxed">{texto}</p>}
            {items && (
                <ul className="list-disc space-y-0.5 pl-4 leading-relaxed">
                    {items.map((item, i) => (
                        <li key={i}>{item}</li>
                    ))}
                </ul>
            )}
        </div>
    );
}
