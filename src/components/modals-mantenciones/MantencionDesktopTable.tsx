// src/components/modal-mantenciones/MantencionDesktopTable.tsx
import React from "react";
import { Tooltip } from "antd";
import {
    EyeOutlined,
    EditOutlined,
    CheckCircleOutlined,
    DeleteOutlined,
} from "@ant-design/icons";
import type { MantencionRemota, MantencionStatus } from "./mantencionesRemotasApi";
import StatusBadge from "./StatusBadge";
import TableSkeletonRows from "./TableSkeletonRows";
import MantencionPagination from "./MantencionPagination";

function clsx(...xs: Array<string | false | null | undefined>) {
    return xs.filter(Boolean).join(" ");
}

type LoadState = "idle" | "loading" | "error";

/* Duración legible entre inicio y fin ("45 min", "1 h 20 min") */
function duracionSesion(inicio?: string | null, fin?: string | null): string | null {
    if (!inicio || !fin) return null;
    const ms = new Date(fin).getTime() - new Date(inicio).getTime();
    if (!Number.isFinite(ms) || ms < 0) return null;
    const min = Math.round(ms / 60000);
    if (min < 60) return `${min} min`;
    const h = Math.floor(min / 60);
    const resto = min % 60;
    return resto ? `${h} h ${resto} min` : `${h} h`;
}

/* Botón de acción solo con ícono + tooltip */
const claseIcono =
    "inline-flex h-8 w-8 items-center justify-center rounded-lg border text-[15px] transition";
const claseIconoDeshabilitado = "border-slate-200 bg-slate-50 text-slate-300 cursor-not-allowed";

type Props = {
    state: LoadState;
    err: string | null;
    items: MantencionRemota[];
    total: number;
    page: number;
    totalPages: number;
    pageSize: number;
    setPage: React.Dispatch<React.SetStateAction<number>>;
    setPageSize: React.Dispatch<React.SetStateAction<number>>;
    formatDateTime: (iso?: string | null) => string;
    onOpenDetails: (row: MantencionRemota) => void;
    onOpenEdit: (row: MantencionRemota) => void;
    onCloseMantencion: (id: number) => void;
    onDeleteMantencion: (id: number) => void;
    canManage?: boolean;
};
export default function MantencionDesktopTable({
    state,
    err,
    items,
    total,
    page,
    totalPages,
    pageSize,
    setPage,
    setPageSize,
    formatDateTime,
    onOpenDetails,
    onOpenEdit,
    onCloseMantencion,
    onDeleteMantencion,
    canManage = true,
}: Props) {
    return (
        <section className="hidden md:block rounded-3xl border border-cyan-200 bg-white overflow-hidden mt-4">
            <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                    <thead className="bg-gradient-to-r from-cyan-50 to-indigo-50 text-slate-800 border-b border-cyan-200 sticky top-0 z-10">
                        <tr>
                            {["ID", "Técnico", "Empresa", "Solicitante", "Inicio", "Fin", "Estado", "Acciones"].map((h) => (
                                <th
                                    key={h}
                                    className={`px-4 py-3 font-semibold whitespace-nowrap ${h === "Acciones" ? "text-center" : "text-left"}`}
                                >
                                    {h}
                                </th>
                            ))}
                        </tr>
                    </thead>

                    <tbody className="text-slate-800">
                        {state === "loading" && <TableSkeletonRows cols={8} rows={8} />}

                        {state === "error" && (
                            <tr>
                                <td colSpan={8} className="px-4 py-10 text-center text-rose-700">
                                    {err}
                                </td>
                            </tr>
                        )}

                        {state === "idle" && items.length === 0 && (
                            <tr>
                                <td colSpan={8} className="px-4 py-10 text-center text-slate-600">
                                    Sin resultados.
                                </td>
                            </tr>
                        )}

                        {state === "idle" &&
                            items.map((r) => {
                                const empresa = r.empresa?.nombre ?? `#${r.empresaId}`;
                                const tecnico = r.tecnico?.nombre ?? `#${r.tecnicoId}`;
                                const solicitante = r.solicitante ?? "—";

                                return (
                                    <tr
                                        key={r.id_mantencion}
                                        className="border-t border-cyan-100 transition-colors odd:bg-white even:bg-slate-50/40 hover:bg-cyan-50/60"
                                    >
                                        <td className="px-4 py-3 whitespace-nowrap">{r.id_mantencion}</td>
                                        <td className="px-4 py-3">{tecnico}</td>
                                        <td className="px-4 py-3">{empresa}</td>
                                        <td className="px-4 py-3">
                                            <div className="max-w-[420px] truncate" title={solicitante}>
                                                {solicitante}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap">{formatDateTime(r.inicio)}</td>
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            {r.fin ? (
                                                <div className="flex flex-col">
                                                    <span>{formatDateTime(r.fin)}</span>
                                                    {duracionSesion(r.inicio, r.fin) && (
                                                        <span className="text-xs text-slate-500">
                                                            {duracionSesion(r.inicio, r.fin)}
                                                        </span>
                                                    )}
                                                </div>
                                            ) : (
                                                <span className="text-xs text-slate-400">
                                                    {r.status === "EN_CURSO" ? "En curso" : "—"}
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3">
                                            <StatusBadge status={r.status} />
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="flex items-center justify-center gap-1.5">
                                                <Tooltip title="Ver detalles">
                                                    <button
                                                        type="button"
                                                        aria-label="Ver detalles"
                                                        onClick={() => onOpenDetails(r)}
                                                        className={clsx(claseIcono, "border-indigo-200 text-indigo-600 hover:bg-indigo-50")}
                                                    >
                                                        <EyeOutlined />
                                                    </button>
                                                </Tooltip>

                                                {canManage && (
                                                    <>
                                                        <Tooltip title={r.status === "EN_CURSO" ? "No se puede editar mientras está en curso" : "Editar"}>
                                                            <button
                                                                type="button"
                                                                aria-label="Editar"
                                                                onClick={() => onOpenEdit(r)}
                                                                disabled={r.status === "EN_CURSO"}
                                                                className={clsx(
                                                                    claseIcono,
                                                                    r.status === "EN_CURSO"
                                                                        ? claseIconoDeshabilitado
                                                                        : "border-emerald-200 text-emerald-600 hover:bg-emerald-50"
                                                                )}
                                                            >
                                                                <EditOutlined />
                                                            </button>
                                                        </Tooltip>

                                                        <Tooltip title={r.status === "COMPLETADA" ? "Ya está cerrada" : "Cerrar mantención"}>
                                                            <button
                                                                type="button"
                                                                aria-label="Cerrar mantención"
                                                                onClick={() => onCloseMantencion(r.id_mantencion)}
                                                                disabled={r.status === "COMPLETADA"}
                                                                className={clsx(
                                                                    claseIcono,
                                                                    r.status === "COMPLETADA"
                                                                        ? claseIconoDeshabilitado
                                                                        : "border-cyan-200 text-cyan-700 hover:bg-cyan-50"
                                                                )}
                                                            >
                                                                <CheckCircleOutlined />
                                                            </button>
                                                        </Tooltip>

                                                        <Tooltip title="Eliminar">
                                                            <button
                                                                type="button"
                                                                aria-label="Eliminar"
                                                                onClick={() => onDeleteMantencion(r.id_mantencion)}
                                                                className={clsx(claseIcono, "border-rose-200 text-rose-600 hover:bg-rose-50")}
                                                            >
                                                                <DeleteOutlined />
                                                            </button>
                                                        </Tooltip>
                                                    </>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                    </tbody>
                </table>
            </div>

            <MantencionPagination
                total={total}
                page={page}
                totalPages={totalPages}
                pageSize={pageSize}
                state={state}
                setPage={setPage}
                setPageSize={setPageSize}
            />
        </section>
    );
}