// src/components/modals-facturasBaseapi/finanzas/EnviarDocumentosMasivoModal.tsx
// Envío de varias facturas del mismo cliente (listado de Facturas y estado de cuenta de la ficha).
//   factura      → un correo por factura (plantilla de siempre, con su PDF)
//   recordatorio → un correo por destinatario con todas las facturas (correo consolidado de la cobranza)
// Fuente: GET /baseapi/finanzas/cxc/envios/contactos · POST /baseapi/finanzas/cxc/envios/masivo

import React, { useEffect, useMemo, useState } from "react";

import { Tooltip } from "antd";
import { AlertTriangle, BellRing, CheckCircle2, ListChecks, Mail, Plus, Send, ShieldAlert, X, XCircle } from "lucide-react";

import { api } from "../../../api/api";
import type { EmpresaKey } from "../types";

import type { ContactosEnvioCxc, DocumentoCxc, ResultadoEnvioMasivoCxc, TipoEnvioCxc } from "./cxc.types";

/* =========================================================
   HELPERS
========================================================= */

function formatCLP(value: number) {
    return new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 0 }).format(value);
}

function formatFecha(value: string | null | undefined) {
    const m = String(value ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}-${m[2]}-${m[1]}` : "—";
}

function mensajeError(err: any, porDefecto: string) {
    return String(err?.response?.data?.error ?? err?.response?.data?.message ?? err?.message ?? porDefecto);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_DESTINATARIOS = 10;
export const MAX_DOCUMENTOS_MASIVO = 50;

/** Facturas que se pueden marcar para un envío masivo. */
export function seleccionableEnvioMasivo(doc: DocumentoCxc) {
    return (doc.tipoDoc === "33" || doc.tipoDoc === "34") && doc.estado !== "COMPENSADO";
}

/** El recordatorio solo aplica a facturas con saldo y vencimiento. */
export function admiteRecordatorio(doc: DocumentoCxc) {
    return (doc.estado === "VENCIDO" || doc.estado === "PENDIENTE") && Boolean(doc.fechaVencimiento);
}

/** Texto para el aviso de la pantalla que abrió el modal. */
export function resumenEnvioMasivo(tipo: TipoEnvioCxc, documentos: number, r: ResultadoEnvioMasivoCxc) {
    const que = tipo === "factura" ? `Reenvío de ${documentos} factura(s)` : `Recordatorio de ${documentos} factura(s)`;
    const errores = r.errores ? `, ${r.errores} con error` : "";
    const omitidas = r.omitidos.length ? `, ${r.omitidos.length} factura(s) no enviada(s)` : "";
    const prueba = r.modo === "PRUEBA" ? " (modo prueba)" : "";

    return `${que}: ${r.enviados} correo(s) enviado(s)${errores}${omitidas}${prueba}.`;
}

const TEXTOS: Record<TipoEnvioCxc, { titulo: string; boton: string; receptor: string; detalle: string }> = {
    factura: {
        titulo: "Reenviar facturas",
        boton: "Reenviar facturas",
        receptor: "facturación",
        detalle: "Se envía un correo por factura, cada uno con su PDF. Antes de enviar se valida cada DTE en BaseAPI.",
    },
    recordatorio: {
        titulo: "Enviar recordatorio",
        boton: "Enviar recordatorio",
        receptor: "cobranza",
        detalle:
            "Cada destinatario recibe un solo correo con todas las facturas, el saldo total del cliente y hasta 10 PDF (2,5 MB). Antes de enviar se valida cada DTE en BaseAPI.",
    },
};

/* =========================================================
   BARRA DE SELECCIÓN (se usa en el listado y en la ficha)
========================================================= */

type BarraProps = {
    seleccion: DocumentoCxc[];
    /** null = se puede; texto = motivo por el que no se puede. */
    motivoSinVencidas: string | null;
    onSeleccionarVencidas: () => void;
    onLimpiar: () => void;
    onEnviar: (tipo: TipoEnvioCxc) => void;
};

export const BarraEnvioMasivo: React.FC<BarraProps> = ({ seleccion, motivoSinVencidas, onSeleccionarVencidas, onLimpiar, onEnviar }) => {
    const saldo = seleccion.reduce((s, d) => s + (d.estado === "VENCIDO" || d.estado === "PENDIENTE" ? d.saldo : 0), 0);
    const sinRecordatorio = seleccion.filter((d) => !admiteRecordatorio(d)).length;
    const excede = seleccion.length > MAX_DOCUMENTOS_MASIVO;

    return (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50/60 px-4 py-2 text-xs">
            <Tooltip title={motivoSinVencidas ?? "Marca todas las facturas vencidas del cliente que pasan los filtros."}>
                <span>
                    <button
                        type="button"
                        onClick={onSeleccionarVencidas}
                        disabled={motivoSinVencidas !== null}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                    >
                        <ListChecks size={13} /> Seleccionar vencidas
                    </button>
                </span>
            </Tooltip>

            {seleccion.length > 0 && (
                <>
                    <span className="font-semibold text-slate-700">
                        {seleccion.length} seleccionada{seleccion.length === 1 ? "" : "s"}
                        {saldo > 0 && <span className="font-normal text-slate-500"> · saldo {formatCLP(saldo)}</span>}
                    </span>
                    {excede && <span className="font-semibold text-red-600">Máximo {MAX_DOCUMENTOS_MASIVO} por envío</span>}

                    <div className="ml-auto flex flex-wrap gap-2">
                        <button
                            type="button"
                            onClick={() => onEnviar("factura")}
                            disabled={excede}
                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-200 bg-white px-2.5 py-1 font-bold text-cyan-700 hover:bg-cyan-50 disabled:opacity-50"
                        >
                            <Send size={13} /> Reenviar facturas
                        </button>
                        <Tooltip title={sinRecordatorio > 0 ? `${sinRecordatorio} seleccionada(s) sin saldo o sin vencimiento: quítalas para enviar el recordatorio.` : undefined}>
                            <span>
                                <button
                                    type="button"
                                    onClick={() => onEnviar("recordatorio")}
                                    disabled={excede || sinRecordatorio > 0}
                                    className="inline-flex items-center gap-1 rounded-lg bg-cyan-600 px-2.5 py-1 font-bold text-white hover:bg-cyan-500 disabled:opacity-50"
                                >
                                    <BellRing size={13} /> Enviar recordatorio
                                </button>
                            </span>
                        </Tooltip>
                        <button type="button" onClick={onLimpiar} className="rounded-lg px-2 py-1 font-semibold text-slate-500 hover:bg-slate-100">
                            Quitar selección
                        </button>
                    </div>
                </>
            )}
        </div>
    );
};

/* =========================================================
   MODAL
========================================================= */

type Props = {
    tipo: TipoEnvioCxc;
    empresa: EmpresaKey;
    documentos: DocumentoCxc[];
    onClose: () => void;
    onEnviado: (resultado: ResultadoEnvioMasivoCxc) => void;
};

const EnviarDocumentosMasivoModal: React.FC<Props> = ({ tipo, empresa, documentos, onClose, onEnviado }) => {
    const [opciones, setOpciones] = useState<ContactosEnvioCxc | null>(null);
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState("");

    const [seleccion, setSeleccion] = useState<string[]>([]);
    const [extras, setExtras] = useState<string[]>([]);
    const [nuevoEmail, setNuevoEmail] = useState("");
    const [errorEmail, setErrorEmail] = useState("");

    const [enviando, setEnviando] = useState(false);
    const [resultado, setResultado] = useState<ResultadoEnvioMasivoCxc | null>(null);

    const textos = TEXTOS[tipo];
    const rut = documentos[0]?.rutContraparte ?? "";
    const razonSocial = documentos.find((d) => d.razonSocial)?.razonSocial ?? "—";

    const ordenados = useMemo(
        () => [...documentos].sort((a, b) => String(a.fechaVencimiento ?? a.fechaEmision).localeCompare(String(b.fechaVencimiento ?? b.fechaEmision))),
        [documentos],
    );

    const total = documentos.reduce((s, d) => s + (tipo === "factura" ? d.montoOriginal : d.saldo), 0);

    /* ---------- Carga ---------- */

    useEffect(() => {
        let activo = true;
        setCargando(true);
        setError("");

        api.get<{ ok: boolean; data: ContactosEnvioCxc }>("/baseapi/finanzas/cxc/envios/contactos", { params: { tipo, rutContraparte: rut } })
            .then((response) => {
                if (!activo) return;
                const data = response.data.data;
                setOpciones(data);
                setSeleccion(data.contactos.filter((c) => c.habilitado).map((c) => c.email));
            })
            .catch((err) => activo && setError(mensajeError(err, "No se pudieron cargar los destinatarios.")))
            .finally(() => activo && setCargando(false));

        return () => {
            activo = false;
        };
    }, [tipo, rut]);

    /* ---------- Destinatarios ---------- */

    const destinatarios = useMemo(() => [...seleccion, ...extras], [seleccion, extras]);
    const bloqueado = opciones?.modo.modo === "BLOQUEADO";

    const toggleContacto = (email: string) =>
        setSeleccion((actual) => (actual.includes(email) ? actual.filter((e) => e !== email) : [...actual, email]));

    const agregarExtra = () => {
        const email = nuevoEmail.trim().toLowerCase();
        if (!email) return;

        if (!EMAIL_RE.test(email)) {
            setErrorEmail("Correo inválido.");
            return;
        }

        if (destinatarios.includes(email)) {
            setErrorEmail("Ya está en la lista.");
            return;
        }

        const contacto = opciones?.contactos.find((c) => c.email === email);
        if (contacto) setSeleccion((actual) => [...actual, email]);
        else setExtras((actual) => [...actual, email]);

        setNuevoEmail("");
        setErrorEmail("");
    };

    /* ---------- Envío ---------- */

    const enviar = async () => {
        setEnviando(true);
        setError("");
        try {
            const response = await api.post<{ ok: boolean; data: ResultadoEnvioMasivoCxc }>("/baseapi/finanzas/cxc/envios/masivo", {
                tipo,
                empresa,
                documentos: documentos.map((d) => ({ tipoDoc: d.tipoDoc, folio: d.folio, rutContraparte: d.rutContraparte })),
                emails: destinatarios,
            });
            setResultado(response.data.data);
            onEnviado(response.data.data);
        } catch (err: any) {
            setError(mensajeError(err, "No se pudo enviar."));
        } finally {
            setEnviando(false);
        }
    };

    /* ---------- Render ---------- */

    const inputClase =
        "h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-700 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100";

    return (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/40 p-4" onClick={enviando ? undefined : onClose}>
            <div className="flex max-h-[90vh] w-full max-w-xl flex-col rounded-3xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
                {/* Cabecera */}
                <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                    <h3 className="text-sm font-black text-slate-900">
                        {textos.titulo} · {documentos.length} factura{documentos.length === 1 ? "" : "s"}
                    </h3>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={enviando}
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-40"
                        aria-label="Cerrar"
                    >
                        <X size={16} />
                    </button>
                </div>

                <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-sm">
                    {/* Facturas */}
                    <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                        <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-800">{razonSocial}</span>
                            <span>
                                {tipo === "factura" ? "Total" : "Saldo"} <strong className="text-slate-900">{formatCLP(total)}</strong>
                            </span>
                        </div>
                        <ul className="mt-2 max-h-40 divide-y divide-slate-200 overflow-y-auto rounded-lg border border-slate-200 bg-white">
                            {ordenados.map((d) => (
                                <li key={d.key} className="flex items-center justify-between gap-2 px-2 py-1">
                                    <span className="font-semibold text-slate-700">
                                        {d.tipoDoc}-{d.folio}
                                    </span>
                                    <span className="text-slate-500">
                                        {tipo === "factura" ? (
                                            <>emitida {formatFecha(d.fechaEmision)}</>
                                        ) : (
                                            <>
                                                vence {formatFecha(d.fechaVencimiento)}
                                                {d.diasDiferencia !== null && d.diasDiferencia > 0 && (
                                                    <span className="ml-1 font-bold text-red-600">({d.diasDiferencia} días)</span>
                                                )}
                                            </>
                                        )}
                                    </span>
                                    <span className="font-bold text-slate-900">{formatCLP(tipo === "factura" ? d.montoOriginal : d.saldo)}</span>
                                </li>
                            ))}
                        </ul>
                        <div className="mt-2 text-[11px] text-slate-500">{textos.detalle}</div>
                    </div>

                    {cargando && <div className="py-6 text-center text-xs text-slate-400">Cargando destinatarios...</div>}

                    {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">{error}</div>}

                    {/* Resultado */}
                    {resultado && (
                        <div className="space-y-2">
                            <div
                                className={`rounded-xl border p-3 text-xs font-semibold ${resultado.errores === 0 && resultado.omitidos.length === 0
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                    : "border-amber-200 bg-amber-50 text-amber-700"
                                    }`}
                            >
                                {resultado.enviados} correo{resultado.enviados === 1 ? "" : "s"} enviado{resultado.enviados === 1 ? "" : "s"}
                                {resultado.errores > 0 ? ` · ${resultado.errores} con error` : ""}
                                {resultado.omitidos.length > 0 ? ` · ${resultado.omitidos.length} factura(s) no enviada(s)` : ""}
                                {resultado.modo === "PRUEBA" ? " (modo prueba: llegaron a la casilla de pruebas)" : ""}
                            </div>

                            {resultado.omitidos.length > 0 && (
                                <ul className="divide-y divide-amber-100 rounded-xl border border-amber-200 bg-amber-50/50">
                                    {resultado.omitidos.map((o) => (
                                        <li key={o.documento} className="flex items-start gap-2 px-3 py-2 text-xs">
                                            <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-600" />
                                            <span>
                                                <strong className="text-slate-800">{o.documento}:</strong> {o.motivo}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}

                            {resultado.sinAdjunto.length > 0 && (
                                <div className="text-[11px] text-slate-500">Sin PDF adjunto (tope de tamaño o error): {resultado.sinAdjunto.join(", ")}.</div>
                            )}

                            <ul className="max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
                                {resultado.resultados.map((r, i) => (
                                    <li key={`${r.documento ?? "todas"}-${r.email}-${i}`} className="flex items-start gap-2 px-3 py-2 text-xs">
                                        {r.ok ? <CheckCircle2 size={14} className="mt-0.5 text-emerald-600" /> : <XCircle size={14} className="mt-0.5 text-red-600" />}
                                        <div className="min-w-0 flex-1">
                                            <div className="font-semibold text-slate-800">
                                                {r.documento ? `${r.documento} → ` : ""}
                                                {r.email}
                                            </div>
                                            {r.error && <div className="text-[11px] text-red-600">{r.error}</div>}
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {opciones && !resultado && (
                        <>
                            {opciones.modo.modo === "REAL" && (
                                <div className="flex gap-2 rounded-xl border border-cyan-200 bg-cyan-50 p-3 text-xs text-cyan-800">
                                    <Mail size={16} className="shrink-0" />
                                    <span>
                                        <strong>Envío real:</strong> el correo llega a los destinatarios marcados.
                                    </span>
                                </div>
                            )}
                            {opciones.modo.modo === "PRUEBA" && (
                                <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                                    <Mail size={16} className="shrink-0" />
                                    <span>
                                        <strong>Modo prueba:</strong> los correos llegan a {opciones.modo.destinoPrueba}, no al cliente, y no quedan registrados.
                                    </span>
                                </div>
                            )}
                            {bloqueado && (
                                <div className="flex gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                                    <ShieldAlert size={16} className="shrink-0" />
                                    <span>
                                        <strong>Envío bloqueado:</strong> falta configurar {opciones.modo.variables} en el servidor.
                                    </span>
                                </div>
                            )}

                            {/* Contactos */}
                            <div>
                                <div className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">Contactos de {textos.receptor}</div>

                                {!opciones.receptor.configurado || opciones.contactos.length === 0 ? (
                                    <div className="flex gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                                        <AlertTriangle size={14} className="shrink-0 text-amber-500" />
                                        El cliente no tiene contactos de {textos.receptor} activos. Agrega un correo abajo.
                                    </div>
                                ) : (
                                    <div className="space-y-1">
                                        {opciones.contactos.map((c) => (
                                            <label key={c.email} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-slate-50">
                                                <input type="checkbox" checked={seleccion.includes(c.email)} onChange={() => toggleContacto(c.email)} />
                                                <span className="min-w-0 flex-1">
                                                    <span className="font-semibold text-slate-800">{c.email}</span>
                                                    {c.nombre && <span className="ml-1 text-slate-400">· {c.nombre}</span>}
                                                </span>
                                                {c.principal && <span className="rounded-full bg-cyan-50 px-2 py-0.5 text-[10px] font-bold text-cyan-700">principal</span>}
                                                {!c.habilitado && (
                                                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">no recibe automáticos</span>
                                                )}
                                            </label>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Correo adicional */}
                            <div>
                                <div className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">Correo adicional (solo este envío)</div>
                                <div className="flex gap-2">
                                    <input
                                        value={nuevoEmail}
                                        onChange={(e) => {
                                            setNuevoEmail(e.target.value);
                                            setErrorEmail("");
                                        }}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter") {
                                                e.preventDefault();
                                                agregarExtra();
                                            }
                                        }}
                                        placeholder="correo@cliente.cl"
                                        className={inputClase}
                                    />
                                    <button
                                        type="button"
                                        onClick={agregarExtra}
                                        className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-600 hover:bg-slate-50"
                                    >
                                        <Plus size={14} /> Agregar
                                    </button>
                                </div>
                                {errorEmail && <div className="mt-1 text-[11px] font-semibold text-red-600">{errorEmail}</div>}
                                {extras.length > 0 && (
                                    <div className="mt-2 flex flex-wrap gap-1">
                                        {extras.map((email) => (
                                            <span key={email} className="inline-flex items-center gap-1 rounded-full bg-cyan-50 px-2 py-0.5 text-[11px] font-semibold text-cyan-800">
                                                {email}
                                                <button type="button" onClick={() => setExtras((a) => a.filter((e) => e !== email))} aria-label={`Quitar ${email}`}>
                                                    <X size={12} />
                                                </button>
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </>
                    )}
                </div>

                {/* Pie */}
                <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-5 py-3">
                    <span className="text-[11px] text-slate-400">
                        {!resultado && opciones
                            ? tipo === "factura"
                                ? `${documentos.length} factura(s) × ${destinatarios.length} destinatario(s)`
                                : `${destinatarios.length} destinatario${destinatarios.length === 1 ? "" : "s"}`
                            : ""}
                    </span>
                    <div className="flex gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={enviando}
                            className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 disabled:opacity-60"
                        >
                            {resultado ? "Cerrar" : "Cancelar"}
                        </button>
                        {!resultado && (
                            <button
                                type="button"
                                onClick={() => void enviar()}
                                disabled={enviando || cargando || !opciones || bloqueado || destinatarios.length === 0 || destinatarios.length > MAX_DESTINATARIOS}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 px-4 py-2 text-xs font-bold text-white hover:bg-cyan-500 disabled:opacity-60"
                            >
                                <Send size={14} />
                                {enviando ? "Enviando..." : textos.boton}
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default EnviarDocumentosMasivoModal;