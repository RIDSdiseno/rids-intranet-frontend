// src/components/modals-ticketera/TicketIaPanel.tsx
// Resumen del ticket generado por IA y aviso «posible no-ticket» (solo usuarios internos).
// Fuente: Ticket.aiSummary / aiNoTicket (los llena el backend al crear y al responder el cliente).
// Al abrir el ticket, si no tiene resumen o hay mensajes posteriores al resumen, se genera solo.
// Línea corta siempre visible + «Ver detalle» con problema, datos clave, lo hecho, pendiente y adjuntos.

import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Button, Popconfirm, Tooltip, message } from "antd";
import { CloseCircleOutlined, DownOutlined, LoadingOutlined, ReloadOutlined, RobotOutlined, UpOutlined } from "@ant-design/icons";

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
};

/** Lee el JSON guardado sin confiar en su forma (resúmenes antiguos no lo tienen). */
function leerDetalle(valor: unknown): DetalleResumen | null {
    if (!valor || typeof valor !== "object") return null;
    const v = valor as Record<string, unknown>;
    const texto = (x: unknown) => (typeof x === "string" ? x.trim() : "");
    const lista = (x: unknown) => (Array.isArray(x) ? x.map(texto).filter(Boolean) : []);
    const d = {
        problema: texto(v.problema),
        datosClave: lista(v.datosClave),
        acciones: lista(v.acciones),
        pendiente: texto(v.pendiente),
        adjuntos: lista(v.adjuntos),
    };
    return d.problema || d.pendiente || d.datosClave.length || d.acciones.length || d.adjuntos.length ? d : null;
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
            return true;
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

        // Mensaje recién llegado: el backend lo está resumiendo (espera 15 s); el detalle se recarga solo.
        if (Date.now() - ultimoMensajeAt < MS_BACKEND_EN_CURSO) return;

        const clave = `${ticket.id}-${ultimoMensajeAt}`;
        if (intentadosRef.current.has(clave)) return;
        intentadosRef.current.add(clave);

        void regenerar(true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ticket.id, desactualizado, ultimoMensajeAt]);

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
                <Alert
                    type="warning"
                    showIcon
                    message={
                        <span className="font-semibold">
                            Posiblemente no es un ticket
                            {ticket.aiNoTicketTipo ? ` · ${TIPO_NO_TICKET_LABEL[ticket.aiNoTicketTipo] ?? ticket.aiNoTicketTipo}` : ""}
                        </span>
                    }
                    description={ticket.aiNoTicketMotivo || "La IA cree que este correo no necesita atención de soporte."}
                    action={
                        <div className="flex flex-col gap-1">
                            <Popconfirm
                                title="Cerrar ticket"
                                description="Se cierra sin responder al cliente."
                                okText="Cerrar"
                                cancelText="Cancelar"
                                onConfirm={() => void onCerrar()}
                            >
                                <Button size="small" danger icon={<CloseCircleOutlined />}>
                                    Cerrar ticket
                                </Button>
                            </Popconfirm>
                            <Button size="small" loading={marcando} onClick={() => void esTicket()}>
                                Sí es un ticket
                            </Button>
                        </div>
                    }
                />
            )}

            <div className="rounded-xl border border-blue-200 border-l-4 border-l-blue-500 bg-gradient-to-r from-blue-50 to-white px-4 py-3 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-blue-700">
                        <RobotOutlined className="text-base" />
                        Resumen IA
                        {ticket.aiSummary && !generando && (
                            <span className="font-normal normal-case tracking-normal text-blue-400">· {hace(ticket.aiSummaryAt)}</span>
                        )}
                        {ticket.aiSummary && desactualizado && !generando && (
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
                        <span className="text-sm font-normal text-slate-400">Sin resumen todavía.</span>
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
