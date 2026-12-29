// src/components/modals-mailer/CorreosHistorialDrawer.tsx
// Historial de correos masivos enviados (inmediatos y programados): qué se envió,
// cuándo, quién lo envió y el resultado por destinatario.

import { useCallback, useEffect, useState } from "react";

import { DatePicker, Drawer, Input, Modal, Segmented, Table, Tabs, Tag, Tooltip } from "antd";
import type { ColumnsType } from "antd/es/table";
import { PaperClipOutlined, SearchOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";

import { api } from "../../api/api";

/* =========================================================
   TIPOS Y API
   ========================================================= */

type EstadoEnvio = "ENVIANDO" | "ENVIADO" | "CON_ERRORES" | "ERROR";
type EstadoDestinatario = "PENDIENTE" | "ENVIADO" | "ERROR";
type AdjuntoHistorial = { nombre: string; tipo: string; bytes: number };

type EnvioHistorial = {
    id: number;
    origen: "INMEDIATO" | "PROGRAMADO";
    programadoId: number | null;
    asunto: string;
    plantillaNombre: string | null;
    adjuntos: AdjuntoHistorial[] | null;
    enviadoPorNombre: string | null;
    estado: EstadoEnvio;
    destinatariosTotal: number;
    enviados: number;
    fallidos: number;
    error: string | null;
    iniciadoAt: string;
    finalizadoAt: string | null;
};

type DestinatarioHistorial = {
    id: number;
    email: string;
    nombre: string | null;
    adjuntos: AdjuntoHistorial[] | null;
    estado: EstadoDestinatario;
    error: string | null;
    enviadoAt: string | null;
};

type EnvioHistorialDetalle = EnvioHistorial & {
    bodyHtml: string;
    destinatarios: DestinatarioHistorial[];
};

type FiltrosHistorial = { desde?: string; hasta?: string; q?: string; page: number; pageSize: number };

async function listarHistorial(filtros: FiltrosHistorial) {
    const { data } = await api.get("/correo/historial", { params: filtros });
    return data as { total: number; page: number; pageSize: number; items: EnvioHistorial[] };
}

async function obtenerEnvioHistorial(id: number) {
    const { data } = await api.get(`/correo/historial/${id}`);
    return data.envio as EnvioHistorialDetalle;
}

/* =========================================================
   AYUDAS
   ========================================================= */

const ESTADO_ENVIO: Record<EstadoEnvio, { color: string; texto: string }> = {
    ENVIANDO: { color: "processing", texto: "Enviando" },
    ENVIADO: { color: "success", texto: "Enviado" },
    CON_ERRORES: { color: "warning", texto: "Con errores" },
    ERROR: { color: "error", texto: "Error" },
};

const ESTADO_DESTINATARIO: Record<EstadoDestinatario, { color: string; texto: string }> = {
    PENDIENTE: { color: "default", texto: "Pendiente" },
    ENVIADO: { color: "success", texto: "Enviado" },
    ERROR: { color: "error", texto: "Error" },
};

const INTERVALO_ENVIANDO_MS = 3000;

const PRESETS: Array<{ label: string; value: [Dayjs, Dayjs] }> = [
    { label: "Hoy", value: [dayjs().startOf("day"), dayjs().endOf("day")] },
    { label: "Últimos 7 días", value: [dayjs().subtract(6, "day").startOf("day"), dayjs().endOf("day")] },
    { label: "Este mes", value: [dayjs().startOf("month"), dayjs().endOf("day")] },
    { label: "Mes anterior", value: [dayjs().subtract(1, "month").startOf("month"), dayjs().subtract(1, "month").endOf("month")] },
];

function fecha(valor: string | null): string {
    return valor ? dayjs(valor).format("DD-MM-YYYY HH:mm") : "—";
}

/** "12 s", "2 min 5 s" */
function duracion(desde: string | null, hasta: string | null): string | null {
    if (!desde || !hasta) return null;
    const s = Math.max(0, Math.round((new Date(hasta).getTime() - new Date(desde).getTime()) / 1000));
    return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ""}`;
}

function tamano(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function ListaAdjuntos({ adjuntos }: { adjuntos: AdjuntoHistorial[] | null }) {
    if (!adjuntos?.length) return <span className="text-slate-400">Sin adjuntos</span>;
    return (
        <ul className="m-0 list-none p-0">
            {adjuntos.map((a, i) => (
                <li key={i} className="text-xs text-slate-600">
                    <PaperClipOutlined className="mr-1 text-slate-400" />
                    {a.nombre} <span className="text-slate-400">({tamano(a.bytes)})</span>
                </li>
            ))}
        </ul>
    );
}

/* =========================================================
   DETALLE DE UN ENVÍO
   ========================================================= */

function DetalleEnvio({ id, onClose }: { id: number | null; onClose: () => void }) {
    const [envio, setEnvio] = useState<EnvioHistorialDetalle | null>(null);
    const [cargando, setCargando] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [soloErrores, setSoloErrores] = useState(false);

    useEffect(() => {
        if (id === null) return;
        let vigente = true;
        setCargando(true);
        setError(null);
        setEnvio(null);
        setSoloErrores(false);

        obtenerEnvioHistorial(id)
            .then((d) => vigente && setEnvio(d))
            .catch((e: unknown) => vigente && setError(
                (e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? "No fue posible cargar el envío",
            ))
            .finally(() => vigente && setCargando(false));

        return () => {
            vigente = false;
        };
    }, [id]);

    const destinatarios = (envio?.destinatarios ?? []).filter((d) => !soloErrores || d.estado === "ERROR");

    const columnas: ColumnsType<DestinatarioHistorial> = [
        {
            title: "Destinatario",
            key: "email",
            render: (_, d) => (
                <div className="flex flex-col">
                    <span className="font-medium text-slate-700">{d.email}</span>
                    {d.nombre && <span className="text-xs text-slate-400">{d.nombre}</span>}
                </div>
            ),
        },
        {
            title: "Estado",
            key: "estado",
            width: 110,
            render: (_, d) => <Tag color={ESTADO_DESTINATARIO[d.estado].color}>{ESTADO_DESTINATARIO[d.estado].texto}</Tag>,
        },
        { title: "Hora", key: "hora", width: 150, render: (_, d) => fecha(d.enviadoAt) },
        {
            title: "Detalle",
            key: "detalle",
            render: (_, d) => (
                <div className="flex flex-col gap-1">
                    {d.error && <span className="text-xs text-red-600">{d.error}</span>}
                    {d.adjuntos?.length ? <ListaAdjuntos adjuntos={d.adjuntos} /> : null}
                </div>
            ),
        },
    ];

    return (
        <Modal open={id !== null} onCancel={onClose} footer={null} width={1000} title={envio ? envio.asunto : "Envío"} destroyOnHidden>
            {cargando && <p className="py-8 text-center text-slate-400">Cargando…</p>}
            {error && <p className="py-8 text-center text-red-600">{error}</p>}

            {envio && (
                <>
                    <div className="mb-3 grid grid-cols-1 gap-x-6 gap-y-1 rounded-lg bg-slate-50 p-3 text-sm md:grid-cols-2">
                        <div>
                            <span className="text-slate-400">Inicio: </span>
                            {fecha(envio.iniciadoAt)}
                            {duracion(envio.iniciadoAt, envio.finalizadoAt) && (
                                <span className="text-slate-400"> · duró {duracion(envio.iniciadoAt, envio.finalizadoAt)}</span>
                            )}
                        </div>
                        <div>
                            <span className="text-slate-400">Estado: </span>
                            <Tag color={ESTADO_ENVIO[envio.estado].color}>{ESTADO_ENVIO[envio.estado].texto}</Tag>
                            <span className="text-slate-600">
                                {envio.enviados} de {envio.destinatariosTotal} enviados
                                {envio.fallidos > 0 && <span className="text-red-600"> · {envio.fallidos} con error</span>}
                            </span>
                        </div>
                        <div>
                            <span className="text-slate-400">Enviado por: </span>
                            {envio.enviadoPorNombre ?? "—"}
                        </div>
                        <div>
                            <span className="text-slate-400">Origen: </span>
                            {envio.origen === "PROGRAMADO" ? `Programado #${envio.programadoId}` : "Envío inmediato"}
                        </div>
                        <div>
                            <span className="text-slate-400">Plantilla: </span>
                            {envio.plantillaNombre ?? "Sin plantilla"}
                        </div>
                        <div className="flex gap-1">
                            <span className="text-slate-400">Adjuntos: </span>
                            <ListaAdjuntos adjuntos={envio.adjuntos} />
                        </div>
                        {envio.error && <div className="text-red-600 md:col-span-2">Error: {envio.error}</div>}
                    </div>

                    <Tabs
                        items={[
                            {
                                key: "correo",
                                label: "Correo enviado",
                                children: (
                                    /* sandbox vacío: el HTML se muestra sin ejecutar scripts */
                                    <iframe
                                        title="Correo enviado"
                                        sandbox=""
                                        srcDoc={envio.bodyHtml}
                                        className="h-[520px] w-full rounded-lg border border-slate-200 bg-white"
                                    />
                                ),
                            },
                            {
                                key: "destinatarios",
                                label: `Destinatarios (${envio.destinatariosTotal})`,
                                children: (
                                    <>
                                        {envio.fallidos > 0 && (
                                            <Segmented
                                                className="mb-2"
                                                value={soloErrores ? "ERROR" : "TODOS"}
                                                onChange={(v) => setSoloErrores(v === "ERROR")}
                                                options={[
                                                    { label: "Todos", value: "TODOS" },
                                                    { label: `Con error (${envio.fallidos})`, value: "ERROR" },
                                                ]}
                                            />
                                        )}
                                        <Table<DestinatarioHistorial>
                                            rowKey="id"
                                            size="small"
                                            columns={columnas}
                                            dataSource={destinatarios}
                                            pagination={{ pageSize: 20, hideOnSinglePage: true, showSizeChanger: false }}
                                        />
                                    </>
                                ),
                            },
                        ]}
                    />
                </>
            )}
        </Modal>
    );
}

/* =========================================================
   LISTA
   ========================================================= */

type Props = {
    open: boolean;
    onClose: () => void;
};

export default function CorreosHistorialDrawer({ open, onClose }: Props) {
    const [rango, setRango] = useState<[Dayjs, Dayjs] | null>(null);
    const [busqueda, setBusqueda] = useState("");
    const [q, setQ] = useState("");
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);
    const [filas, setFilas] = useState<EnvioHistorial[]>([]);
    const [total, setTotal] = useState(0);
    const [cargando, setCargando] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [detalleId, setDetalleId] = useState<number | null>(null);

    /* La búsqueda se aplica 400 ms después de dejar de escribir */
    useEffect(() => {
        const t = setTimeout(() => {
            setQ(busqueda.trim());
            setPage(1);
        }, 400);
        return () => clearTimeout(t);
    }, [busqueda]);

    const cargar = useCallback(async (silencioso = false) => {
        if (!silencioso) setCargando(true);
        try {
            const data = await listarHistorial({
                page,
                pageSize,
                ...(rango ? { desde: rango[0].format("YYYY-MM-DD"), hasta: rango[1].format("YYYY-MM-DD") } : {}),
                ...(q ? { q } : {}),
            });
            setFilas(data.items);
            setTotal(data.total);
            setError(null);
        } catch (e: unknown) {
            setError((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? "No fue posible cargar el historial");
        } finally {
            if (!silencioso) setCargando(false);
        }
    }, [page, pageSize, rango, q]);

    useEffect(() => {
        if (open) void cargar();
    }, [open, cargar]);

    /* Mientras haya envíos en curso, la lista se refresca sola */
    const hayEnCurso = filas.some((f) => f.estado === "ENVIANDO");
    useEffect(() => {
        if (!open || !hayEnCurso) return;
        const t = setInterval(() => void cargar(true), INTERVALO_ENVIANDO_MS);
        return () => clearInterval(t);
    }, [open, hayEnCurso, cargar]);

    const columnas: ColumnsType<EnvioHistorial> = [
        { title: "Fecha", key: "fecha", width: 140, render: (_, f) => fecha(f.iniciadoAt) },
        {
            title: "Asunto",
            key: "asunto",
            render: (_, f) => (
                <div className="flex flex-col">
                    <span className="font-medium text-slate-700">{f.asunto}</span>
                    <span className="text-xs text-slate-400">
                        {f.plantillaNombre ? `Plantilla: ${f.plantillaNombre}` : "Sin plantilla"}
                        {f.adjuntos?.length ? (
                            <Tooltip title={f.adjuntos.map((a) => a.nombre).join(", ")}>
                                <span className="ml-2">
                                    <PaperClipOutlined /> {f.adjuntos.length}
                                </span>
                            </Tooltip>
                        ) : null}
                    </span>
                </div>
            ),
        },
        {
            title: "Origen",
            key: "origen",
            width: 130,
            render: (_, f) => (f.origen === "PROGRAMADO" ? `Programado #${f.programadoId}` : "Inmediato"),
        },
        { title: "Enviado por", key: "por", width: 160, render: (_, f) => f.enviadoPorNombre ?? "—" },
        {
            title: "Destinatarios",
            key: "dest",
            width: 150,
            render: (_, f) => (
                <span className="text-slate-600">
                    {f.enviados} de {f.destinatariosTotal}
                    {f.fallidos > 0 && <span className="text-red-600"> · {f.fallidos} error</span>}
                </span>
            ),
        },
        {
            title: "Estado",
            key: "estado",
            width: 120,
            render: (_, f) => (
                <Tooltip title={f.error ?? undefined}>
                    <Tag color={ESTADO_ENVIO[f.estado].color}>{ESTADO_ENVIO[f.estado].texto}</Tag>
                </Tooltip>
            ),
        },
        {
            title: "",
            key: "ver",
            width: 70,
            render: (_, f) => (
                <button
                    type="button"
                    onClick={() => setDetalleId(f.id)}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                    Ver
                </button>
            ),
        },
    ];

    return (
        <Drawer open={open} onClose={onClose} width={1050} title="Historial de envíos" destroyOnHidden>
            <div className="mb-3 flex flex-wrap items-center gap-2">
                <DatePicker.RangePicker
                    value={rango}
                    onChange={(v) => {
                        setRango(v && v[0] && v[1] ? [v[0], v[1]] : null);
                        setPage(1);
                    }}
                    presets={PRESETS}
                    format="DD-MM-YYYY"
                    allowClear
                />
                <Input
                    allowClear
                    prefix={<SearchOutlined className="text-slate-400" />}
                    placeholder="Asunto, plantilla, quién envió o correo de un destinatario"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    className="max-w-md"
                />
            </div>

            {error && <p className="mb-2 text-sm text-red-600">{error}</p>}

            <Table<EnvioHistorial>
                rowKey="id"
                size="small"
                loading={cargando}
                columns={columnas}
                dataSource={filas}
                locale={{ emptyText: "No hay envíos registrados con estos filtros." }}
                pagination={{
                    current: page,
                    pageSize,
                    total,
                    showSizeChanger: true,
                    pageSizeOptions: [10, 20, 50],
                    showTotal: (t) => `${t} envío(s)`,
                    onChange: (p, s) => {
                        setPage(s !== pageSize ? 1 : p);
                        setPageSize(s);
                    },
                }}
            />

            <DetalleEnvio id={detalleId} onClose={() => setDetalleId(null)} />
        </Drawer>
    );
}