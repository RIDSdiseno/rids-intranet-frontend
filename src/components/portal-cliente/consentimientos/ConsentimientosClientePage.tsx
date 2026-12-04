// src/components/portal-cliente/consentimientos/ConsentimientosClientePage.tsx
// Portal cliente: campañas de consentimiento enviadas a las personas de la empresa
// y el estado de cada una (solo lectura). Ruta: /mi-empresa/consentimientos.

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import {
    CheckCircle2,
    Clock3,
    Download,
    Eye,
    FileText,
    Loader2,
    MailCheck,
    RefreshCw,
    ShieldCheck,
    XCircle,
} from "lucide-react";

import { Button, Drawer, Empty, Input, Modal, Select, Table, Tag, Tooltip, message } from "antd";
import type { ColumnsType } from "antd/es/table";

import ConsentimientoRespuestaModal from "../../modals-proteccion-datos/ConsentimientoRespuestaModal";
import {
    formatearFechaHora,
    getEstadoCampaniaColor,
    getEstadoCampaniaLabel,
    getEstadoConsentimientoLabel,
} from "../../modals-proteccion-datos/proteccion-datos.helpers";
import type { EstadoConsentimientoDatos } from "../../modals-proteccion-datos/proteccion-datos.types";

import {
    descargarComprobanteCliente,
    listarCampaniasCliente,
    listarEventosConsentimientoCliente,
    obtenerCampaniaCliente,
    obtenerDocumentoFirmadoCliente,
    type CampaniaCliente,
    type CampaniaClienteDetalle,
    type CampaniasClienteResponse,
    type DestinatarioCliente,
    type DocumentoFirmadoCliente,
} from "./consentimientosCliente.api";

/* =========================================================
   AUXILIARES
   ========================================================= */

const COLOR_ESTADO: Record<EstadoConsentimientoDatos, string> = {
    PENDIENTE: "default",
    ENVIADO: "processing",
    ERROR_ENVIO: "error",
    ACEPTADO: "success",
    RECHAZADO: "error",
    REVOCADO: "warning",
    EXPIRADO: "default",
};

const OPCIONES_ESTADO: Array<{ value: "TODOS" | EstadoConsentimientoDatos; label: string }> = [
    { value: "TODOS", label: "Todos los estados" },
    { value: "ACEPTADO", label: "Aceptados" },
    { value: "ENVIADO", label: "Enviados (sin respuesta)" },
    { value: "RECHAZADO", label: "Rechazados" },
    { value: "REVOCADO", label: "Revocados" },
    { value: "EXPIRADO", label: "Expirados" },
    { value: "PENDIENTE", label: "Pendientes de envío" },
    { value: "ERROR_ENVIO", label: "Error de envío" },
];

function mensajeError(error: unknown, porDefecto: string): string {
    const data = (error as { response?: { data?: { message?: string } } })?.response?.data;
    return data?.message ?? porDefecto;
}

function nombreArchivoComprobante(destinatario: DestinatarioCliente): string {
    const base = (destinatario.nombre ?? destinatario.email.split("@")[0] ?? "firmante")
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^A-Za-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");

    return `Comprobante_Firma_${base || "firmante"}.pdf`;
}

function Kpi({ titulo, valor, icono, clase }: { titulo: string; valor: number; icono: ReactNode; clase: string }) {
    return (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{titulo}</p>
                <span className={clase}>{icono}</span>
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">{valor}</p>
        </div>
    );
}

/* =========================================================
   PÁGINA
   ========================================================= */

export default function ConsentimientosClientePage() {
    const [datos, setDatos] = useState<CampaniasClienteResponse | null>(null);
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState<string | null>(null);

    /* Detalle de una campaña */
    const [campaniaAbierta, setCampaniaAbierta] = useState<CampaniaCliente | null>(null);
    const [detalle, setDetalle] = useState<CampaniaClienteDetalle | null>(null);
    const [cargandoDetalle, setCargandoDetalle] = useState(false);
    const [filtroEstado, setFiltroEstado] = useState<"TODOS" | EstadoConsentimientoDatos>("TODOS");
    const [busqueda, setBusqueda] = useState("");

    /* Modales */
    const [destinatarioDetalle, setDestinatarioDetalle] = useState<DestinatarioCliente | null>(null);
    const [documento, setDocumento] = useState<DocumentoFirmadoCliente | null>(null);
    const [cargandoDocumento, setCargandoDocumento] = useState<number | null>(null);
    const [descargando, setDescargando] = useState<number | null>(null);

    const cargar = useCallback(async () => {
        setCargando(true);
        setError(null);

        try {
            setDatos(await listarCampaniasCliente());
        } catch (e) {
            setError(mensajeError(e, "No se pudieron cargar los consentimientos."));
        } finally {
            setCargando(false);
        }
    }, []);

    useEffect(() => {
        void cargar();
    }, [cargar]);

    async function abrirCampania(campania: CampaniaCliente) {
        setCampaniaAbierta(campania);
        setDetalle(null);
        setFiltroEstado("TODOS");
        setBusqueda("");
        setCargandoDetalle(true);

        try {
            setDetalle(await obtenerCampaniaCliente(campania.id));
        } catch (e) {
            message.error(mensajeError(e, "No se pudo cargar la campaña."));
            setCampaniaAbierta(null);
        } finally {
            setCargandoDetalle(false);
        }
    }

    async function verDocumento(destinatario: DestinatarioCliente) {
        if (!campaniaAbierta) return;

        setCargandoDocumento(destinatario.id);

        try {
            setDocumento(await obtenerDocumentoFirmadoCliente(campaniaAbierta.id, destinatario.id));
        } catch (e) {
            message.error(mensajeError(e, "No se pudo abrir el documento."));
        } finally {
            setCargandoDocumento(null);
        }
    }

    async function descargarComprobante(destinatario: DestinatarioCliente) {
        if (!campaniaAbierta) return;

        setDescargando(destinatario.id);

        try {
            await descargarComprobanteCliente(campaniaAbierta.id, destinatario.id, nombreArchivoComprobante(destinatario));
        } catch {
            message.error("No se pudo descargar el comprobante.");
        } finally {
            setDescargando(null);
        }
    }

    const destinatariosFiltrados = useMemo(() => {
        const texto = busqueda.trim().toLowerCase();

        return (detalle?.destinatarios ?? []).filter((d) => {
            if (filtroEstado !== "TODOS" && d.estado !== filtroEstado) return false;
            if (!texto) return true;
            return (d.nombre ?? "").toLowerCase().includes(texto) || d.email.toLowerCase().includes(texto);
        });
    }, [detalle, filtroEstado, busqueda]);

    /* ---------- Columnas ---------- */

    const columnasCampanias: ColumnsType<CampaniaCliente> = [
        {
            title: "Campaña",
            key: "nombre",
            render: (_, c) => (
                <div>
                    <p className="font-semibold text-slate-900">{c.nombre}</p>
                    <p className="text-xs text-slate-500">
                        {c.tituloDocumento} · versión {c.versionDocumento}
                    </p>
                </div>
            ),
        },
        {
            title: "Estado",
            dataIndex: "estado",
            width: 120,
            render: (_, c) => <Tag color={getEstadoCampaniaColor(c.estado)}>{getEstadoCampaniaLabel(c.estado)}</Tag>,
        },
        {
            title: "Enviada",
            key: "envio",
            width: 150,
            render: (_, c) => <span className="text-slate-600">{formatearFechaHora(c.fechaEnvioInicial ?? c.fechaInicio)}</span>,
        },
        {
            title: "Personas",
            key: "total",
            width: 90,
            align: "center",
            render: (_, c) => <span className="font-semibold">{c.conteo.total}</span>,
        },
        {
            title: "Respuestas",
            key: "respuestas",
            render: (_, c) => (
                <div className="flex flex-wrap gap-1">
                    <Tag color="success">{c.conteo.aceptados} aceptados</Tag>
                    {c.conteo.pendientes > 0 && <Tag color="processing">{c.conteo.pendientes} sin respuesta</Tag>}
                    {c.conteo.rechazados > 0 && <Tag color="error">{c.conteo.rechazados} rechazados</Tag>}
                    {c.conteo.revocados > 0 && <Tag color="warning">{c.conteo.revocados} revocados</Tag>}
                    {c.conteo.expirados > 0 && <Tag>{c.conteo.expirados} expirados</Tag>}
                </div>
            ),
        },
        {
            title: "",
            key: "acciones",
            width: 130,
            align: "right",
            render: (_, c) => (
                <Button size="small" icon={<Eye size={14} />} onClick={() => void abrirCampania(c)}>
                    Ver personas
                </Button>
            ),
        },
    ];

    const columnasPersonas: ColumnsType<DestinatarioCliente> = [
        {
            title: "Persona",
            key: "persona",
            render: (_, d) => (
                <div>
                    <p className="font-semibold text-slate-900">{d.nombre ?? "—"}</p>
                    <p className="text-xs text-slate-500">{d.email}</p>
                </div>
            ),
        },
        {
            title: "Estado",
            dataIndex: "estado",
            width: 140,
            render: (_, d) => <Tag color={COLOR_ESTADO[d.estado]}>{getEstadoConsentimientoLabel(d.estado)}</Tag>,
        },
        {
            title: "Enviado",
            key: "fechaEnvio",
            width: 140,
            render: (_, d) => <span className="text-xs text-slate-600">{formatearFechaHora(d.fechaEnvio)}</span>,
        },
        {
            title: "Respuesta",
            key: "fechaRespuesta",
            width: 170,
            render: (_, d) => (
                <div className="text-xs text-slate-600">
                    <p>{formatearFechaHora(d.fechaRevocacion ?? d.fechaRespuesta)}</p>
                </div>
            ),
        },
        {
            title: "",
            key: "acciones",
            width: 250,
            align: "right",
            render: (_, d) => (
                <div className="flex flex-wrap justify-end gap-1">
                    <Button size="small" icon={<Eye size={14} />} onClick={() => setDestinatarioDetalle(d)}>
                        Detalle
                    </Button>
                    <Button
                        size="small"
                        icon={<FileText size={14} />}
                        loading={cargandoDocumento === d.id}
                        onClick={() => void verDocumento(d)}
                    >
                        Documento
                    </Button>
                    <Tooltip title={d.tieneComprobante ? "Comprobante de firma (PDF)" : "Sin comprobante: solo existe para firmas aceptadas"}>
                        <Button
                            size="small"
                            icon={<Download size={14} />}
                            disabled={!d.tieneComprobante}
                            loading={descargando === d.id}
                            onClick={() => void descargarComprobante(d)}
                        />
                    </Tooltip>
                </div>
            ),
        },
    ];

    /* ---------- Render ---------- */

    if (cargando && !datos) {
        return (
            <div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-slate-500">
                <Loader2 className="animate-spin" size={18} /> Cargando consentimientos…
            </div>
        );
    }

    const resumen = datos?.resumen;

    return (
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 p-4 sm:p-6">
            {/* Encabezado */}
            <div className="rounded-3xl border border-cyan-100 bg-gradient-to-br from-cyan-50 to-white p-5 shadow-sm sm:p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                        <span className="rounded-full bg-cyan-100 px-3 py-1 text-xs font-semibold text-cyan-800">Protección de datos</span>
                        <h1 className="mt-3 text-2xl font-extrabold text-slate-900">Consentimientos</h1>
                        <p className="mt-1 text-sm text-slate-500">
                            Campañas de consentimiento enviadas a las personas de tu empresa y la respuesta de cada una.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => void cargar()}
                        disabled={cargando}
                        title="Actualizar"
                        className="self-start rounded-xl border border-cyan-200 bg-white p-2 text-cyan-700 transition hover:bg-cyan-50 disabled:opacity-50"
                    >
                        <RefreshCw size={18} className={cargando ? "animate-spin" : ""} />
                    </button>
                </div>
            </div>

            {error && (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>
            )}

            {resumen && (
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <Kpi titulo="Personas consultadas" valor={resumen.total} icono={<MailCheck size={18} />} clase="text-cyan-600" />
                    <Kpi titulo="Aceptados" valor={resumen.aceptados} icono={<CheckCircle2 size={18} />} clase="text-emerald-600" />
                    <Kpi titulo="Sin respuesta" valor={resumen.pendientes} icono={<Clock3 size={18} />} clase="text-amber-600" />
                    <Kpi
                        titulo="Rechazados o revocados"
                        valor={resumen.rechazados + resumen.revocados}
                        icono={<XCircle size={18} />}
                        clase="text-red-600"
                    />
                </div>
            )}

            <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                <div className="mb-4 flex items-center gap-2">
                    <ShieldCheck size={18} className="text-cyan-600" />
                    <h2 className="text-base font-bold text-slate-900">Campañas</h2>
                </div>

                <Table<CampaniaCliente>
                    rowKey="id"
                    size="middle"
                    loading={cargando}
                    dataSource={datos?.campanias ?? []}
                    columns={columnasCampanias}
                    pagination={{ pageSize: 10, hideOnSinglePage: true }}
                    scroll={{ x: 800 }}
                    locale={{
                        emptyText: <Empty description="Todavía no hay campañas de consentimiento para tu empresa." />,
                    }}
                />
            </div>

            {/* Personas de una campaña */}
            <Drawer
                open={campaniaAbierta !== null}
                onClose={() => setCampaniaAbierta(null)}
                width={1000}
                title={campaniaAbierta?.nombre ?? "Campaña"}
                destroyOnHidden
            >
                {cargandoDetalle || !detalle ? (
                    <div className="flex justify-center py-10 text-sm text-slate-500">
                        <Loader2 className="mr-2 animate-spin" size={18} /> Cargando personas…
                    </div>
                ) : (
                    <div className="flex flex-col gap-4">
                        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                            <p className="font-semibold text-slate-900">
                                {detalle.campania.tituloDocumento} · versión {detalle.campania.versionDocumento}
                            </p>
                            {detalle.campania.descripcion && <p className="mt-1">{detalle.campania.descripcion}</p>}
                            <p className="mt-2 text-xs text-slate-500">
                                {detalle.conteo.total} personas de tu empresa · {detalle.conteo.aceptados} aceptados ·{" "}
                                {detalle.conteo.pendientes} sin respuesta · {detalle.conteo.rechazados} rechazados ·{" "}
                                {detalle.conteo.revocados} revocados
                            </p>
                        </div>

                        <div className="flex flex-col gap-2 sm:flex-row">
                            <Input.Search
                                allowClear
                                placeholder="Buscar por nombre o correo"
                                value={busqueda}
                                onChange={(e) => setBusqueda(e.target.value)}
                                className="sm:max-w-xs"
                            />
                            <Select
                                value={filtroEstado}
                                onChange={setFiltroEstado}
                                options={OPCIONES_ESTADO}
                                className="sm:w-56"
                            />
                        </div>

                        <Table<DestinatarioCliente>
                            rowKey="id"
                            size="small"
                            dataSource={destinatariosFiltrados}
                            columns={columnasPersonas}
                            pagination={{ pageSize: 20, hideOnSinglePage: true }}
                            scroll={{ x: 850 }}
                        />
                    </div>
                )}
            </Drawer>

            {/* Detalle: respuestas e historial (mismo modal que la vista interna) */}
            <ConsentimientoRespuestaModal
                open={destinatarioDetalle !== null}
                campaniaId={campaniaAbierta?.id ?? null}
                destinatario={destinatarioDetalle ? { ...destinatarioDetalle, evidenciaPath: null } : null}
                configuracion={detalle?.campania.configuracionConsentimiento ?? null}
                obtenerHistorial={listarEventosConsentimientoCliente}
                onClose={() => setDestinatarioDetalle(null)}
            />

            {/* Documento firmado */}
            <Modal
                open={documento !== null}
                onCancel={() => setDocumento(null)}
                footer={null}
                width={860}
                title={documento ? `${documento.tituloDocumento} · versión ${documento.versionDocumento}` : "Documento"}
            >
                {documento && (
                    <div className="flex flex-col gap-3">
                        <iframe
                            title="Documento firmado"
                            sandbox=""
                            srcDoc={documento.html}
                            className="h-[60vh] w-full rounded-xl border border-slate-200 bg-white"
                        />
                        <p className="break-all text-xs text-slate-500">
                            Huella del documento (SHA-256): <span className="font-mono">{documento.documentoHash}</span>
                        </p>
                    </div>
                )}
            </Modal>
        </div>
    );
}