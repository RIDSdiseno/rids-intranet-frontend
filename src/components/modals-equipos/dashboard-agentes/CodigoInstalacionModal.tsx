// src/components/modals-equipos/dashboard-agentes/CodigoInstalacionModal.tsx
//
// Códigos de instalación del agente (token por equipo) y autenticación de un equipo.
//   - CodigoInstalacionModal: generar código (24 h, varios equipos), ver vigentes, revocar.
//   - AutenticacionAgente: «Token propio / Key antigua» en el detalle, con «Revocar token» (ADMIN).
import { useEffect, useState } from "react";
import { Button, Modal, Popconfirm, Tooltip, message } from "antd";
import axios from "axios";

import { api } from "../../../api/api";

type CodigoVigente = {
    id: number;
    codigoFin: string;
    creadoPorEmail: string | null;
    expiraAt: string;
    usos: number;
    createdAt: string;
};

function formatoFecha(valor: string) {
    return new Intl.DateTimeFormat("es-CL", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
    }).format(new Date(valor));
}

function errorApi(err: unknown, porDefecto: string) {
    if (axios.isAxiosError(err)) {
        const msg = err.response?.data?.error;
        if (typeof msg === "string") return msg;
    }

    return porDefecto;
}

export function CodigoInstalacionModal({
    open,
    onClose,
}: {
    open: boolean;
    onClose: () => void;
}) {
    const [codigos, setCodigos] = useState<CodigoVigente[]>([]);
    const [cargando, setCargando] = useState(false);
    const [generando, setGenerando] = useState(false);
    const [nuevo, setNuevo] = useState<{ codigo: string; expiraAt: string } | null>(null);

    async function cargar() {
        setCargando(true);

        try {
            const { data } = await api.get<{ items: CodigoVigente[] }>("/equipos/agent/codigos");
            setCodigos(data.items ?? []);
        } catch (err) {
            message.error(errorApi(err, "No se pudieron cargar los códigos"));
        } finally {
            setCargando(false);
        }
    }

    useEffect(() => {
        if (open) {
            setNuevo(null);
            void cargar();
        }
    }, [open]);

    async function generar() {
        setGenerando(true);

        try {
            const { data } = await api.post<{ codigo: string; expiraAt: string }>("/equipos/agent/codigos");
            setNuevo({ codigo: data.codigo, expiraAt: data.expiraAt });
            void cargar();
        } catch (err) {
            message.error(errorApi(err, "No se pudo generar el código"));
        } finally {
            setGenerando(false);
        }
    }

    async function revocar(id: number) {
        try {
            await api.post(`/equipos/agent/codigos/${id}/revocar`);
            message.success("Código revocado");
            void cargar();
        } catch (err) {
            message.error(errorApi(err, "No se pudo revocar el código"));
        }
    }

    return (
        <Modal
            open={open}
            onCancel={onClose}
            footer={null}
            title="Código de instalación del equipo"
            width={560}
        >
            <div className="space-y-4 text-sm">
                <p className="text-slate-600">
                    El técnico ingresa este código al registrar el equipo: al instalar el agente de inventario
                    (<span className="font-mono">Inventario.bat</span>) o al abrir{" "}
                    <span className="font-semibold">Mant.General</span> por primera vez. Cada equipo recibe su
                    propio token, <strong>compartido por las dos apps</strong>: si el equipo ya se registró con
                    una, la otra no pide código. El código sirve para{" "}
                    <strong>varios equipos durante 24 horas</strong> y se puede revocar antes.
                </p>

                {nuevo ? (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center">
                        <div className="text-xs text-emerald-700">Código generado (solo se muestra ahora)</div>
                        <div className="mt-1 font-mono text-3xl font-bold tracking-widest text-emerald-900">
                            {nuevo.codigo}
                        </div>
                        <div className="mt-1 text-xs text-emerald-700">
                            Válido hasta {formatoFecha(nuevo.expiraAt)}
                        </div>
                        <Button
                            size="small"
                            className="mt-2"
                            onClick={() => {
                                void navigator.clipboard?.writeText(nuevo.codigo).then(
                                    () => message.success("Código copiado"),
                                    () => undefined,
                                );
                            }}
                        >
                            Copiar
                        </Button>
                    </div>
                ) : (
                    <Button type="primary" block loading={generando} onClick={() => void generar()}>
                        Generar código (24 h)
                    </Button>
                )}

                <div>
                    <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Códigos vigentes
                    </div>

                    {cargando ? (
                        <div className="text-xs text-slate-500">Cargando…</div>
                    ) : codigos.length === 0 ? (
                        <div className="text-xs text-slate-500">No hay códigos vigentes.</div>
                    ) : (
                        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                            {codigos.map((c) => (
                                <div key={c.id} className="flex items-center justify-between gap-3 px-3 py-2">
                                    <div className="min-w-0 text-xs">
                                        <div className="font-mono font-semibold text-slate-800">····-{c.codigoFin}</div>
                                        <div className="text-slate-500">
                                            {c.creadoPorEmail ?? "—"} · vence {formatoFecha(c.expiraAt)} · {c.usos} equipo(s)
                                        </div>
                                    </div>

                                    <Popconfirm
                                        title="¿Revocar este código?"
                                        description="Los equipos ya instalados no se ven afectados."
                                        okText="Revocar"
                                        cancelText="Cancelar"
                                        onConfirm={() => void revocar(c.id)}
                                    >
                                        <Button size="small" danger>
                                            Revocar
                                        </Button>
                                    </Popconfirm>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </Modal>
    );
}

/* «Token propio / Key antigua» en el detalle del equipo, con revocación (solo ADMIN). */
export function AutenticacionAgente({
    idEquipo,
    autenticacion,
    puedeRevocar,
}: {
    idEquipo: number;
    autenticacion?: "TOKEN" | "KEY_GLOBAL" | "REVOCADO" | null;
    puedeRevocar: boolean;
}) {
    const [revocado, setRevocado] = useState(false);

    if (!autenticacion) return <span className="text-slate-400">—</span>;

    async function revocar() {
        try {
            const { data } = await api.post<{ revocados: number }>(
                `/equipos/agent/tokens/equipo/${idEquipo}/revocar`
            );

            setRevocado(true);
            message.success(
                data.revocados > 0
                    ? "Token revocado: el agente y Mant.General de este equipo pedirán un código nuevo"
                    : "El equipo no tenía token activo"
            );
        } catch (err) {
            message.error(errorApi(err, "No se pudo revocar el token"));
        }
    }

    if (revocado || autenticacion === "REVOCADO") {
        return (
            <Tooltip title="El equipo no puede enviar inventario ni registrar mantenciones (ni con la key antigua) hasta registrarlo con un código de instalación nuevo: en Inventario.bat o en Mant.General («Registrar equipo»).">
                <span className="cursor-help font-semibold text-rose-700">Token revocado</span>
            </Tooltip>
        );
    }

    return (
        <span className="inline-flex flex-wrap items-center justify-end gap-2">
            {autenticacion === "TOKEN" ? (
                <span className="font-semibold text-emerald-700">Token propio</span>
            ) : (
                <Tooltip title="Envía con la key global de las versiones anteriores. Pasa a token propio cuando se actualice el agente (12.1 o superior).">
                    <span className="cursor-help font-semibold text-amber-700">Key antigua</span>
                </Tooltip>
            )}

            {autenticacion === "TOKEN" && puedeRevocar ? (
                <Popconfirm
                    title="¿Revocar el token de este equipo?"
                    description="Dejará de poder enviar inventario hasta reinstalarlo con un código nuevo."
                    okText="Revocar"
                    cancelText="Cancelar"
                    onConfirm={() => void revocar()}
                >
                    <Button size="small" danger>
                        Revocar token
                    </Button>
                </Popconfirm>
            ) : null}
        </span>
    );
}