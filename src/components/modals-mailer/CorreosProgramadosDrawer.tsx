// src/components/modals-mailer/CorreosProgramadosDrawer.tsx
// Lista de correos masivos programados: ver, editar (se cargan en el editor),
// enviar ahora y cancelar.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Button, Drawer, Modal, Progress, Segmented, Table, Tag, Tooltip, notification } from "antd";
import type { ColumnsType } from "antd/es/table";
import dayjs from "dayjs";

import {
    cancelarCorreoProgramado,
    enviarAhoraCorreoProgramado,
    getEstadoEnvioMasivo,
    listarCorreosProgramados,
    obtenerCorreoProgramado,
} from "./mailer.api";

import type {
    CorreoProgramado,
    CorreoProgramadoDetalle,
    EmpresaMailer,
    EstadoCorreoProgramado,
} from "./mailer.types";

type Props = {
    open: boolean;
    empresas: EmpresaMailer[];
    /** Id del envío que se está editando en el editor (se marca en la lista). */
    editandoId: number | null;
    onClose: () => void;
    onEditar: (detalle: CorreoProgramadoDetalle) => void;
};

const ESTADO: Record<EstadoCorreoProgramado, { color: string; texto: string }> = {
    PROGRAMADO: { color: "processing", texto: "Programado" },
    ENVIANDO: { color: "warning", texto: "Enviando" },
    ENVIADO: { color: "success", texto: "Enviado" },
    CANCELADO: { color: "default", texto: "Cancelado" },
    ERROR: { color: "error", texto: "Error" },
};

/** Cada cuánto se refresca la lista mientras hay envíos en curso. */
const INTERVALO_ENVIANDO_MS = 3000;

/** "12 s", "2 min 5 s" */
function duracion(desde: string | null, hasta: string | null): string | null {
    if (!desde || !hasta) return null;
    const s = Math.max(0, Math.round((new Date(hasta).getTime() - new Date(desde).getTime()) / 1000));
    return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ""}`;
}

function mensajeError(error: unknown, porDefecto: string): string {
    const data = (error as { response?: { data?: { message?: string } } })?.response?.data;
    return data?.message ?? porDefecto;
}

export default function CorreosProgramadosDrawer({ open, empresas, editandoId, onClose, onEditar }: Props) {
    const [modal, contextHolder] = Modal.useModal();
    const [filtro, setFiltro] = useState<"PROGRAMADO" | "TODOS">("PROGRAMADO");
    const [filas, setFilas] = useState<CorreoProgramado[]>([]);
    const [cargando, setCargando] = useState(false);
    const [accion, setAccion] = useState<number | null>(null);
    /* Avance de los envíos en curso (job en memoria del backend) */
    const [progreso, setProgreso] = useState<Record<number, { completados: number; total: number }>>({});
    /* Estado anterior de cada fila, para avisar cuando un envío termina */
    const estadosPrevios = useRef(new Map<number, EstadoCorreoProgramado>());

    const nombresEmpresas = useMemo(
        () => new Map(empresas.map((e) => [e.id_empresa, e.nombre])),
        [empresas],
    );

    const cargar = useCallback(async (silencioso = false) => {
        if (!silencioso) setCargando(true);

        try {
            const nuevas = await listarCorreosProgramados(filtro === "PROGRAMADO" ? "PROGRAMADO" : undefined);

            /* Aviso cuando un envío que estaba en curso termina */
            for (const f of nuevas) {
                if (estadosPrevios.current.get(f.id) !== "ENVIANDO") continue;

                if (f.estado === "ENVIADO") {
                    const tiempo = duracion(f.iniciadoAt, f.finalizadoAt);
                    notification.success({
                        message: `Envío #${f.id} terminado`,
                        description:
                            `«${f.asunto}»: ${f.enviados ?? 0} enviado(s)` +
                            `${f.fallidos ? `, ${f.fallidos} con error` : ""}` +
                            `${tiempo ? ` en ${tiempo}` : ""}.`,
                    });
                } else if (f.estado === "ERROR") {
                    notification.error({ message: `Envío #${f.id} con error`, description: f.error ?? "" });
                }
            }

            estadosPrevios.current = new Map(nuevas.map((f) => [f.id, f.estado]));
            setFilas(nuevas);

            /* Avance de los que siguen en curso */
            const enCurso = nuevas.filter((f) => f.estado === "ENVIANDO" && f.jobId);
            const avance: Record<number, { completados: number; total: number }> = {};

            await Promise.all(
                enCurso.map(async (f) => {
                    try {
                        const job = await getEstadoEnvioMasivo(f.jobId!);
                        avance[f.id] = { completados: job.completed, total: job.total };
                    } catch {
                        /* El job vive en memoria del backend que envía: si no está, solo se muestra "Enviando" */
                    }
                }),
            );

            setProgreso(avance);
        } catch (error) {
            if (!silencioso) {
                notification.error({ message: "No se pudieron cargar los envíos programados", description: mensajeError(error, "") });
            }
        } finally {
            if (!silencioso) setCargando(false);
        }
    }, [filtro]);

    const hayEnCurso = filas.some((f) => f.estado === "ENVIANDO");

    /* Mientras haya envíos en curso, la lista se refresca sola */
    useEffect(() => {
        if (!open || !hayEnCurso) return;

        const timer = window.setInterval(() => void cargar(true), INTERVALO_ENVIANDO_MS);
        return () => window.clearInterval(timer);
    }, [open, hayEnCurso, cargar]);

    useEffect(() => {
        if (open) {
            void cargar();
        }
    }, [open, cargar]);

    async function editar(fila: CorreoProgramado) {
        setAccion(fila.id);

        try {
            onEditar(await obtenerCorreoProgramado(fila.id));
        } catch (error) {
            notification.error({ message: "No se pudo abrir el envío", description: mensajeError(error, "") });
        } finally {
            setAccion(null);
        }
    }

    function confirmar(fila: CorreoProgramado, tipo: "cancelar" | "enviar") {
        void modal.confirm({
            title: tipo === "cancelar" ? "¿Cancelar este envío programado?" : "¿Enviar ahora este correo?",
            content: `«${fila.asunto}», programado para el ${dayjs(fila.programadoPara).format("DD-MM-YYYY HH:mm")}.`,
            okText: tipo === "cancelar" ? "Cancelar envío" : "Enviar ahora",
            okButtonProps: tipo === "cancelar" ? { danger: true } : {},
            cancelText: "Volver",
            onOk: async () => {
                setAccion(fila.id);

                try {
                    if (tipo === "cancelar") {
                        await cancelarCorreoProgramado(fila.id);
                        notification.success({ message: "Envío cancelado" });
                    } else {
                        const envio = await enviarAhoraCorreoProgramado(fila.id);

                        if (envio.estado === "ERROR") {
                            notification.error({ message: "No se pudo enviar", description: envio.error ?? "" });
                        } else {
                            notification.info({
                                message: `Enviando #${envio.id}`,
                                description:
                                    `${envio.destinatariosTotal ?? 0} destinatario(s) en cola. ` +
                                    "El avance se ve en la lista y te avisaré al terminar.",
                            });
                        }

                        /* En «Pendientes» desaparecería: se pasa a «Todos» para seguir el avance */
                        if (filtro === "PROGRAMADO") {
                            setFiltro("TODOS");
                            return;
                        }
                    }

                    await cargar();
                } catch (error) {
                    notification.error({ message: "No se pudo completar la acción", description: mensajeError(error, "") });
                } finally {
                    setAccion(null);
                }
            },
        });
    }

    function textoDestinatarios(fila: CorreoProgramado): string {
        const partes: string[] = [];

        if (fila.empresaIds.length > 0) {
            const nombres = fila.empresaIds.map((id) => nombresEmpresas.get(id) ?? `#${id}`);
            partes.push(nombres.length <= 2 ? nombres.join(", ") : `${nombres.length} empresas`);
        }

        if (fila.excluidosIds.length > 0) partes.push(`${fila.excluidosIds.length} excluidos`);
        if (fila.solicitanteIds.length > 0) partes.push(`${fila.solicitanteIds.length} personas`);
        if (fila.tecnicoIds.length > 0) partes.push(`${fila.tecnicoIds.length} técnicos`);

        return partes.join(" · ") || "—";
    }

    const columnas: ColumnsType<CorreoProgramado> = [
        {
            title: "Fecha",
            dataIndex: "programadoPara",
            width: 140,
            render: (_, f) => (
                <span className={f.id === editandoId ? "font-bold text-cyan-700" : ""}>
                    {dayjs(f.programadoPara).format("DD-MM-YYYY HH:mm")}
                </span>
            ),
        },
        {
            title: "Asunto",
            key: "asunto",
            render: (_, f) => (
                <div>
                    <p className="font-semibold text-slate-800">{f.asunto}</p>
                    <p className="text-xs text-slate-500">
                        {f.plantillaId ? "Con plantilla" : "Contenido propio"}
                        {f.adjuntos.length > 0 ? ` · ${f.adjuntos.length} adjunto(s)` : ""}
                        {f.creadoPorNombre ? ` · ${f.creadoPorNombre}` : ""}
                    </p>
                </div>
            ),
        },
        {
            title: "Destinatarios",
            key: "destinatarios",
            width: 200,
            render: (_, f) => (
                <Tooltip title={f.empresaIds.length > 2 ? f.empresaIds.map((id) => nombresEmpresas.get(id) ?? `#${id}`).join(", ") : undefined}>
                    <span className="text-xs text-slate-600">{textoDestinatarios(f)}</span>
                </Tooltip>
            ),
        },
        {
            title: "Estado",
            key: "estado",
            width: 170,
            render: (_, f) => (
                <div className="flex flex-col gap-1">
                    <Tag color={ESTADO[f.estado].color} className="w-fit">{ESTADO[f.estado].texto}</Tag>
                    {f.estado === "ENVIADO" && f.enviados !== null && (
                        <span className="text-xs text-slate-500">
                            {f.enviados} enviados{f.fallidos ? ` · ${f.fallidos} con error` : ""}
                            {duracion(f.iniciadoAt, f.finalizadoAt) ? ` · en ${duracion(f.iniciadoAt, f.finalizadoAt)}` : ""}
                        </span>
                    )}
                    {f.estado === "ENVIANDO" && (
                        progreso[f.id] ? (
                            <div className="w-36">
                                <Progress
                                    size="small"
                                    percent={progreso[f.id]!.total ? Math.round((progreso[f.id]!.completados / progreso[f.id]!.total) * 100) : 0}
                                />
                                <span className="text-xs text-slate-500">
                                    {progreso[f.id]!.completados} de {progreso[f.id]!.total}
                                </span>
                            </div>
                        ) : (
                            <span className="text-xs text-slate-500">
                                {f.destinatariosTotal !== null ? `${f.destinatariosTotal} en cola` : "Preparando…"}
                            </span>
                        )
                    )}
                    {f.error && (
                        <Tooltip title={f.error}>
                            <span className="line-clamp-2 text-xs text-red-600">{f.error}</span>
                        </Tooltip>
                    )}
                </div>
            ),
        },
        {
            title: "",
            key: "acciones",
            width: 230,
            align: "right",
            render: (_, f) =>
                f.estado === "PROGRAMADO" ? (
                    <div className="flex flex-wrap justify-end gap-1">
                        <Button size="small" loading={accion === f.id} onClick={() => void editar(f)}>
                            Editar
                        </Button>
                        <Button size="small" disabled={accion !== null} onClick={() => confirmar(f, "enviar")}>
                            Enviar ahora
                        </Button>
                        <Button size="small" danger disabled={accion !== null} onClick={() => confirmar(f, "cancelar")}>
                            Cancelar
                        </Button>
                    </div>
                ) : null,
        },
    ];

    return (
        <Drawer open={open} onClose={onClose} width={1050} title="Correos programados" destroyOnHidden>
            {contextHolder}

            <div className="mb-3 flex items-center justify-between gap-2">
                <Segmented
                    value={filtro}
                    onChange={(v) => setFiltro(v as "PROGRAMADO" | "TODOS")}
                    options={[
                        { label: "Pendientes", value: "PROGRAMADO" },
                        { label: "Todos", value: "TODOS" },
                    ]}
                />
                <Button onClick={() => void cargar()} loading={cargando}>
                    Actualizar
                </Button>
            </div>

            <Table<CorreoProgramado>
                rowKey="id"
                size="small"
                loading={cargando}
                dataSource={filas}
                columns={columnas}
                pagination={{ pageSize: 20, hideOnSinglePage: true }}
                scroll={{ x: 900 }}
                locale={{ emptyText: filtro === "PROGRAMADO" ? "No hay envíos pendientes." : "No hay envíos programados." }}
            />

            <p className="mt-3 text-xs text-slate-500">
                Para editar un envío se carga en el editor; revisa contenido y destinatarios y usa «Guardar cambios» en la
                vista previa. Solo se pueden editar, enviar o cancelar los que siguen programados.
            </p>
        </Drawer>
    );
}