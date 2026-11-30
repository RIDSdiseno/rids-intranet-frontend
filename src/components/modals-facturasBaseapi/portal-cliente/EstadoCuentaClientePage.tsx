// src/components/modals-facturasBaseapi/portal-cliente/EstadoCuentaClientePage.tsx
// Portal cliente: estado de cuenta (facturas por pagar y pagadas) por emisor (RIDS / ECONNET).
// Fuente: GET /baseapi/finanzas/cliente/estado-cuenta (núcleo CxC: NC y abonos ya aplicados).
// PDF: GET /baseapi/dte/folio/:folio (el backend valida que el documento sea del RUT del cliente).

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import {
    AlertTriangle,
    CalendarClock,
    CheckCircle2,
    Clock3,
    Download,
    FileText,
    Loader2,
    MinusCircle,
    RefreshCw,
    Wallet,
} from "lucide-react";

import { api } from "../../../api/api";
import { generarPdfDocumentoSeleccionado } from "../pdfDocumento";
import type { EmpresaKey } from "../types";

/* =========================================================
   TIPOS (respuesta del backend)
========================================================= */

type EstadoDocumentoCliente = "VENCIDO" | "POR_VENCER" | "PAGADO" | "ANULADO";

type DocumentoCliente = {
    tipoDoc: string;
    folio: string;
    periodo: string;
    fechaEmision: string | null;
    fechaVencimiento: string | null;
    diasDiferencia: number | null;
    montoOriginal: number;
    montoNotasCredito: number;
    montoAbonado: number;
    saldo: number;
    estado: EstadoDocumentoCliente;
    pagadoAt: string | null;
    notasCredito: string[];
};

type EmisorEstadoCuenta = {
    key: EmpresaKey;
    nombre: string;
    resumen: {
        totalAdeudado: number;
        vencido: number;
        porVencer: number;
        documentosAbiertos: number;
        documentosVencidos: number;
        proximoVencimiento: { fecha: string; monto: number } | null;
        pagadoUltimos12Meses: number;
    };
    porPagar: DocumentoCliente[];
    pagadas: DocumentoCliente[];
};

type RespuestaEstadoCuenta = {
    empresa: { id: number; nombre: string; rut: string };
    hoy: string;
    generadoAt: string;
    emisores: EmisorEstadoCuenta[];
};

type Vista = "porPagar" | "pagadas";

/* =========================================================
   HELPERS
========================================================= */

function formatCLP(value: number) {
    return new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 0 }).format(value);
}

/** YYYY-MM-DD → DD-MM-YYYY sin pasar por Date. */
function formatFecha(value: string | null | undefined) {
    const m = String(value ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}-${m[2]}-${m[1]}` : "—";
}

/** 995476509 → 99547650-9 */
function formatRut(rut: string) {
    const limpio = rut.replace(/[^0-9kK]/g, "").toUpperCase();
    return limpio.length > 1 ? `${limpio.slice(0, -1)}-${limpio.slice(-1)}` : limpio;
}

function nombreTipo(tipoDoc: string) {
    if (tipoDoc === "33") return "Factura";
    if (tipoDoc === "34") return "Factura exenta";
    if (tipoDoc === "56") return "Nota de débito";
    return `Documento ${tipoDoc}`;
}

function mensajeError(err: unknown, porDefecto: string) {
    const data = (err as { response?: { data?: { error?: string; message?: string } } })?.response?.data;
    return data?.error ?? data?.message ?? porDefecto;
}

const ESTADO: Record<EstadoDocumentoCliente, { label: string; clase: string; icon: ReactNode }> = {
    VENCIDO: { label: "Vencida", clase: "bg-red-50 text-red-700 ring-red-200", icon: <AlertTriangle size={13} /> },
    POR_VENCER: { label: "Por vencer", clase: "bg-amber-50 text-amber-700 ring-amber-200", icon: <Clock3 size={13} /> },
    PAGADO: { label: "Pagada", clase: "bg-emerald-50 text-emerald-700 ring-emerald-200", icon: <CheckCircle2 size={13} /> },
    ANULADO: { label: "Anulada con nota de crédito", clase: "bg-slate-100 text-slate-600 ring-slate-200", icon: <MinusCircle size={13} /> },
};

function textoDias(doc: DocumentoCliente) {
    if (doc.diasDiferencia === null) return null;
    if (doc.diasDiferencia > 0) return `${doc.diasDiferencia} ${doc.diasDiferencia === 1 ? "día" : "días"} de atraso`;
    if (doc.diasDiferencia === 0) return "Vence hoy";
    const faltan = Math.abs(doc.diasDiferencia);
    return `Vence en ${faltan} ${faltan === 1 ? "día" : "días"}`;
}

/* =========================================================
   COMPONENTE
========================================================= */

export default function EstadoCuentaClientePage() {
    const [datos, setDatos] = useState<RespuestaEstadoCuenta | null>(null);
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState("");
    const [emisorActivo, setEmisorActivo] = useState<EmpresaKey | null>(null);
    const [vista, setVista] = useState<Vista>("porPagar");
    const [pdfCargando, setPdfCargando] = useState<string | null>(null);
    const [pdfError, setPdfError] = useState("");

    const cargar = useCallback(async () => {
        setCargando(true);
        setError("");
        try {
            const response = await api.get<{ ok: boolean; data: RespuestaEstadoCuenta }>("/baseapi/finanzas/cliente/estado-cuenta");
            setDatos(response.data.data);
        } catch (err) {
            setError(mensajeError(err, "No se pudo cargar el estado de cuenta."));
        } finally {
            setCargando(false);
        }
    }, []);

    useEffect(() => {
        void cargar();
    }, [cargar]);

    /* Solo emisores con algún documento (abierto o en el historial). */
    const emisores = useMemo(
        () => (datos?.emisores ?? []).filter((e) => e.porPagar.length > 0 || e.pagadas.length > 0),
        [datos],
    );

    useEffect(() => {
        if (emisores.length === 0) {
            setEmisorActivo(null);
            return;
        }
        if (!emisorActivo || !emisores.some((e) => e.key === emisorActivo)) {
            // Por defecto, el emisor con deuda; si ninguno tiene, el primero.
            setEmisorActivo((emisores.find((e) => e.resumen.totalAdeudado > 0) ?? emisores[0]!).key);
        }
    }, [emisores, emisorActivo]);

    const emisor = emisores.find((e) => e.key === emisorActivo) ?? null;
    const lista = emisor ? (vista === "porPagar" ? emisor.porPagar : emisor.pagadas) : [];

    const descargarPdf = async (doc: DocumentoCliente) => {
        if (!emisor || !datos) return;
        const id = `${emisor.key}-${doc.tipoDoc}-${doc.folio}`;
        setPdfCargando(id);
        setPdfError("");
        try {
            const response = await api.get(`/baseapi/dte/folio/${doc.folio}`, {
                params: { periodo: doc.periodo, empresa: emisor.key, tipoDTE: doc.tipoDoc },
            });
            const [ano = "", mes = ""] = doc.periodo.split("-");
            await generarPdfDocumentoSeleccionado({
                documento: {
                    "Tipo Doc": doc.tipoDoc,
                    Folio: doc.folio,
                    "Rut cliente": formatRut(datos.empresa.rut),
                    "Razon Social": datos.empresa.nombre,
                    "Fecha Docto": doc.fechaEmision ?? "",
                    "Monto total": doc.montoOriginal,
                    empresaOrigen: emisor.key,
                },
                detalleDte: response.data,
                activeTab: "ventas",
                empresa: emisor.key,
                mes,
                ano,
                autoDownload: true,
            });
        } catch (err) {
            setPdfError(mensajeError(err, `No se pudo generar el PDF de la ${nombreTipo(doc.tipoDoc).toLowerCase()} N° ${doc.folio}.`));
        } finally {
            setPdfCargando(null);
        }
    };

    /* ---------- Estados de carga ---------- */

    if (cargando && !datos) {
        return (
            <div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-slate-500">
                <Loader2 className="animate-spin" size={18} /> Cargando estado de cuenta…
            </div>
        );
    }

    return (
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 p-4 sm:p-6">
            {/* Encabezado */}
            <div className="rounded-3xl border border-cyan-100 bg-gradient-to-br from-cyan-50 to-white p-5 shadow-sm sm:p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                        <span className="rounded-full bg-cyan-100 px-3 py-1 text-xs font-semibold text-cyan-800">Finanzas</span>
                        <h1 className="mt-3 text-2xl font-extrabold text-slate-900">Estado de cuenta</h1>
                        <p className="mt-1 text-sm text-slate-500">
                            Facturas por pagar y pagadas, con notas de crédito y abonos ya aplicados.
                        </p>
                    </div>
                    <div className="flex items-center gap-3">
                        {datos && (
                            <div className="rounded-2xl border border-slate-200 bg-white px-4 py-2 text-right">
                                <p className="text-xs font-bold text-slate-900">{datos.empresa.nombre}</p>
                                <p className="text-xs text-slate-500">RUT {formatRut(datos.empresa.rut)}</p>
                            </div>
                        )}
                        <button
                            type="button"
                            onClick={() => void cargar()}
                            disabled={cargando}
                            title="Actualizar"
                            className="rounded-xl border border-cyan-200 bg-white p-2 text-cyan-700 transition hover:bg-cyan-50 disabled:opacity-50"
                        >
                            <RefreshCw size={18} className={cargando ? "animate-spin" : ""} />
                        </button>
                    </div>
                </div>

                {/* Emisores */}
                {emisores.length > 0 && (
                    <div className="mt-5 flex flex-wrap gap-2">
                        {emisores.map((e) => (
                            <button
                                key={e.key}
                                type="button"
                                onClick={() => setEmisorActivo(e.key)}
                                className={`rounded-xl px-4 py-2 text-sm font-bold transition ${emisorActivo === e.key
                                    ? "bg-cyan-600 text-white shadow-sm"
                                    : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-cyan-50 hover:text-cyan-700"
                                    }`}
                            >
                                Facturas de {e.nombre}
                                {e.resumen.documentosAbiertos > 0 && (
                                    <span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${emisorActivo === e.key ? "bg-white/20" : "bg-cyan-50 text-cyan-700"}`}>
                                        {e.resumen.documentosAbiertos} por pagar
                                    </span>
                                )}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            {error && <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
            {pdfError && <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{pdfError}</div>}

            {!error && datos && emisores.length === 0 && (
                <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                    No hay facturas registradas para tu empresa.
                </div>
            )}

            {emisor && (
                <>
                    {/* Resumen */}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <Kpi
                            titulo="Total por pagar"
                            valor={formatCLP(emisor.resumen.totalAdeudado)}
                            detalle={`${emisor.resumen.documentosAbiertos} ${emisor.resumen.documentosAbiertos === 1 ? "documento" : "documentos"}`}
                            icon={<Wallet size={18} />}
                            destacado
                        />
                        <Kpi
                            titulo="Vencido"
                            valor={formatCLP(emisor.resumen.vencido)}
                            detalle={`${emisor.resumen.documentosVencidos} ${emisor.resumen.documentosVencidos === 1 ? "factura vencida" : "facturas vencidas"}`}
                            icon={<AlertTriangle size={18} />}
                            alerta={emisor.resumen.vencido > 0}
                        />
                        <Kpi titulo="Por vencer" valor={formatCLP(emisor.resumen.porVencer)} detalle="Dentro del plazo" icon={<Clock3 size={18} />} />
                        <Kpi
                            titulo="Próximo vencimiento"
                            valor={emisor.resumen.proximoVencimiento ? formatFecha(emisor.resumen.proximoVencimiento.fecha) : "—"}
                            detalle={emisor.resumen.proximoVencimiento ? formatCLP(emisor.resumen.proximoVencimiento.monto) : "Sin vencimientos próximos"}
                            icon={<CalendarClock size={18} />}
                        />
                    </div>

                    {/* Documentos */}
                    <div className="overflow-hidden rounded-3xl border border-cyan-100 bg-white shadow-sm">
                        <div className="flex flex-col gap-3 border-b border-cyan-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex rounded-2xl bg-slate-50 p-1 ring-1 ring-slate-200">
                                {(
                                    [
                                        ["porPagar", `Por pagar (${emisor.porPagar.length})`],
                                        ["pagadas", `Pagadas · últimos 12 meses (${emisor.pagadas.length})`],
                                    ] as const
                                ).map(([id, label]) => (
                                    <button
                                        key={id}
                                        type="button"
                                        onClick={() => setVista(id)}
                                        className={`rounded-xl px-4 py-2 text-sm font-bold transition ${vista === id ? "bg-cyan-600 text-white shadow-sm" : "text-slate-600 hover:text-cyan-700"}`}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                            {vista === "pagadas" && (
                                <p className="text-xs text-slate-500">Pagado en los últimos 12 meses: {formatCLP(emisor.resumen.pagadoUltimos12Meses)}</p>
                            )}
                        </div>

                        {lista.length === 0 ? (
                            <div className="p-10 text-center text-sm text-slate-500">
                                {vista === "porPagar" ? "No tienes facturas pendientes de pago con " + emisor.nombre + "." : "No hay pagos registrados en los últimos 12 meses."}
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[860px] text-sm">
                                    <thead className="bg-cyan-50/60 text-left text-xs font-bold uppercase tracking-wide text-slate-500">
                                        <tr>
                                            <th className="px-5 py-3">Documento</th>
                                            <th className="px-3 py-3">Emisión</th>
                                            <th className="px-3 py-3">{vista === "porPagar" ? "Vencimiento" : "Fecha de pago"}</th>
                                            <th className="px-3 py-3">Estado</th>
                                            <th className="px-3 py-3 text-right">Monto</th>
                                            <th className="px-3 py-3 text-right">{vista === "porPagar" ? "NC / abonos" : "Notas de crédito"}</th>
                                            <th className="px-3 py-3 text-right">{vista === "porPagar" ? "Saldo" : "Pagado"}</th>
                                            <th className="px-5 py-3 text-right">PDF</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {lista.map((doc) => {
                                            const id = `${emisor.key}-${doc.tipoDoc}-${doc.folio}`;
                                            const estado = ESTADO[doc.estado];
                                            const dias = vista === "porPagar" ? textoDias(doc) : null;
                                            // En pagadas solo se descuentan las NC (los abonos son el pago mismo).
                                            const descuentos = doc.montoNotasCredito + (vista === "porPagar" ? doc.montoAbonado : 0);

                                            return (
                                                <tr key={id} className="hover:bg-cyan-50/40">
                                                    <td className="px-5 py-3">
                                                        <p className="font-bold text-slate-900">
                                                            {nombreTipo(doc.tipoDoc)} N° {doc.folio}
                                                        </p>
                                                        {doc.notasCredito.length > 0 && (
                                                            <p className="text-xs text-slate-500">NC {doc.notasCredito.map((nc) => nc.replace(/^61-/, "N° ")).join(", ")}</p>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-3 text-slate-600">{formatFecha(doc.fechaEmision)}</td>
                                                    <td className="px-3 py-3 text-slate-600">
                                                        {vista === "porPagar" ? (doc.fechaVencimiento ? formatFecha(doc.fechaVencimiento) : "Sin fecha") : formatFecha(doc.pagadoAt ?? null)}
                                                        {dias && <p className={`text-xs ${doc.estado === "VENCIDO" ? "text-red-600" : "text-slate-400"}`}>{dias}</p>}
                                                    </td>
                                                    <td className="px-3 py-3">
                                                        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${estado.clase}`}>
                                                            {estado.icon}
                                                            {estado.label}
                                                        </span>
                                                    </td>
                                                    <td className="px-3 py-3 text-right text-slate-700">{formatCLP(doc.montoOriginal)}</td>
                                                    <td className="px-3 py-3 text-right text-slate-500">{descuentos > 0 ? `− ${formatCLP(descuentos)}` : "—"}</td>
                                                    <td className="px-3 py-3 text-right font-bold text-slate-900">
                                                        {doc.estado === "ANULADO" ? "—" : formatCLP(doc.saldo)}
                                                    </td>
                                                    <td className="px-5 py-3 text-right">
                                                        <button
                                                            type="button"
                                                            onClick={() => void descargarPdf(doc)}
                                                            disabled={pdfCargando !== null}
                                                            title="Descargar PDF"
                                                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-200 px-2.5 py-1.5 text-xs font-semibold text-cyan-700 transition hover:bg-cyan-50 disabled:opacity-50"
                                                        >
                                                            {pdfCargando === id ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                                                            PDF
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>

                    <p className="flex items-center gap-1.5 text-xs text-slate-400">
                        <FileText size={13} />
                        Si ya pagaste una factura y aún aparece por pagar, el pago puede estar en proceso de registro. Ante dudas, escribe a tu ejecutivo de RIDS.
                    </p>
                </>
            )}
        </div>
    );
}

/* =========================================================
   KPI
========================================================= */

function Kpi(props: { titulo: string; valor: string; detalle: string; icon: ReactNode; destacado?: boolean; alerta?: boolean }) {
    return (
        <div
            className={`rounded-3xl border p-5 shadow-sm ${props.alerta ? "border-red-200 bg-red-50" : "border-slate-200 bg-white"}`}
        >
            <div className="flex items-start justify-between">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{props.titulo}</p>
                <span className={`rounded-xl p-2 ${props.destacado ? "bg-slate-100 text-slate-700" : props.alerta ? "bg-red-100 text-red-600" : "bg-cyan-50 text-cyan-700"}`}>{props.icon}</span>
            </div>
            <p className={`mt-2 text-2xl font-extrabold ${props.alerta ? "text-red-700" : "text-slate-900"}`}>{props.valor}</p>
            <p className="mt-1 text-xs text-slate-500">{props.detalle}</p>
        </div>
    );
}