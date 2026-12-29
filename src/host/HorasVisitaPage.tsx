// src/host/HorasVisitaPage.tsx
//
// «Horas visita»: horas hombre de visitas en terreno + dashboard de visitas,
// cada uno como pestaña en el encabezado (mismo diseño que Visitas).
// Antes: «Horas hombre» era una pestaña de Técnicos y el dashboard una pestaña de Visitas.
// Las horas hombre ya NO incluyen mantenciones remotas: solo visitas completadas.

import { useCallback, useEffect, useMemo, useState } from "react";
import { DatePicker } from "antd";
import dayjs from "dayjs";
import { http } from "../service/http";
import HorasHombreDashboard from "../components/modals-tecnicos/Horashombredashboard";
import type { HorasTecnicosDashboardData } from "../components/modals-tecnicos/Horashombredashboard";
import { VisitasDashboardInline } from "../components/modals-visitas/VisitasDashboard";

type PestanaHorasVisita = "horas" | "dashboard";

const PESTANAS: { key: PestanaHorasVisita; label: string }[] = [
    { key: "horas", label: "Horas hombre" },
    { key: "dashboard", label: "Dashboard de visitas" },
];

function getCurrentMonthKey() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function getMonthRangeFromKey(monthKey: string): { from: string; to: string } {
    const [yearStr, monthStr] = monthKey.split("-");
    const year = Number(yearStr);
    const month = Number(monthStr);
    if (!Number.isFinite(year) || !Number.isFinite(month)) return getMonthRangeFromKey(getCurrentMonthKey());
    const from = `${year}-${String(month).padStart(2, "0")}-01`;
    const next = new Date(year, month, 1);
    const to = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-01`;
    return { from, to };
}

function formatMonthTitle(monthKey: string) {
    const [year, month] = monthKey.split("-");
    const d = new Date(Number(year), Number(month) - 1, 1);
    if (Number.isNaN(d.getTime())) return monthKey;
    return d.toLocaleDateString("es-CL", { month: "long", year: "numeric" });
}

export default function HorasVisitaPage() {
    const [pestana, setPestana] = useState<PestanaHorasVisita>("horas");

    /* ── Horas hombre ── */
    const [horasMonth, setHorasMonth] = useState(getCurrentMonthKey());
    const [horasData, setHorasData] = useState<HorasTecnicosDashboardData | null>(null);
    const [horasLoading, setHorasLoading] = useState(false);
    const [horasError, setHorasError] = useState<string | null>(null);

    const horasRange = useMemo(() => getMonthRangeFromKey(horasMonth), [horasMonth]);

    const fetchHorasDashboard = useCallback(async () => {
        try {
            setHorasLoading(true);
            setHorasError(null);
            const { data } = await http.get("/tecnicos/dashboard/horas-hombre", {
                params: { from: horasRange.from, to: horasRange.to },
            });
            setHorasData(data?.data ?? null);
        } catch (err: any) {
            setHorasError(err?.response?.data?.message || err?.message || "Error al cargar dashboard");
        } finally {
            setHorasLoading(false);
        }
    }, [horasRange.from, horasRange.to]);

    useEffect(() => {
        if (pestana !== "horas") return;
        void fetchHorasDashboard();
    }, [pestana, fetchHorasDashboard]);

    return (
        <div className="pagina-fondo-completo relative w-full overflow-hidden bg-gradient-to-b from-white via-white to-cyan-50">
            {/* Fondo decorativo (mismo de Visitas, Mantenciones, Tickets, Home y PickUP) */}
            <div className="pointer-events-none absolute inset-0 -z-10">
                <div className="absolute inset-0 [background:radial-gradient(circle_at_1px_1px,rgba(14,165,233,0.08)_1px,transparent_0)_0_0/22px_22px]" />
                <div className="absolute -top-32 -left-32 w-[60vw] max-w-[520px] aspect-square rounded-full blur-3xl bg-gradient-to-br from-cyan-200 to-indigo-200 opacity-40" />
                <div className="absolute -bottom-40 -right-40 w-[65vw] max-w-[560px] aspect-square rounded-full blur-3xl bg-gradient-to-tr from-fuchsia-200 to-cyan-200 opacity-40" />
            </div>

            <div className="mx-auto w-full max-w-[1600px] px-3 pt-4 pb-10 sm:px-4 sm:pt-6 md:px-6 lg:px-8">
                {/* ── Encabezado con pestañas (estilo Visitas) ── */}
                <div className="relative mb-4 overflow-hidden rounded-2xl sm:rounded-3xl border border-cyan-200 bg-white/80 shadow-sm backdrop-blur-xl">
                    <div className="pointer-events-none absolute inset-0 opacity-60 bg-[conic-gradient(from_180deg_at_50%_50%,rgba(14,165,233,0.06),transparent_30%,rgba(99,102,241,0.06),transparent_60%,rgba(236,72,153,0.06),transparent_90%)]" />

                    <div className="relative px-4 pt-5 sm:px-6">
                        <h1 className="m-0 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                            Horas{" "}
                            <span className="bg-gradient-to-r from-cyan-600 to-indigo-600 bg-clip-text text-transparent">
                                visita
                            </span>
                        </h1>
                        <p className="mt-1 text-xs text-slate-600 sm:text-sm">
                            Horas hombre de las visitas en terreno y métricas de atenciones por técnico y empresa.
                        </p>

                        <div className="mt-5 flex gap-1 border-b border-cyan-100">
                            {PESTANAS.map((p) => (
                                <button
                                    key={p.key}
                                    type="button"
                                    onClick={() => setPestana(p.key)}
                                    className={`px-4 py-2 text-sm font-medium rounded-t-lg transition-all ${pestana === p.key
                                        ? "bg-white border border-b-white border-cyan-200 text-cyan-700 -mb-px"
                                        : "text-slate-500 hover:text-cyan-600"
                                        }`}
                                >
                                    {p.label}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* ════ HORAS HOMBRE ════ */}
                {pestana === "horas" && (
                    <div className="space-y-4">
                        <div className="rounded-2xl border border-cyan-100 bg-white/90 px-4 py-4 shadow-sm">
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                                <div>
                                    <h2 className="text-base font-bold text-slate-800">Horas hombre por técnico</h2>
                                    <p className="mt-0.5 text-xs text-slate-500">
                                        Solo visitas completadas (inicio a fin). No incluye mantenciones remotas; los tickets se muestran como volumen y no suman horas.
                                    </p>
                                </div>
                                <div className="flex items-end gap-4">
                                    <div>
                                        <div className="text-xs font-semibold text-slate-500">Mes</div>
                                        <DatePicker
                                            picker="month"
                                            allowClear={false}
                                            value={dayjs(`${horasMonth}-01`)}
                                            format={(v) => {
                                                const t = v.format("MMMM YYYY");
                                                return t.charAt(0).toUpperCase() + t.slice(1);
                                            }}
                                            onChange={(v) => setHorasMonth((v ?? dayjs()).format("YYYY-MM"))}
                                            className="mt-1 w-44"
                                        />
                                    </div>
                                    <div className="pb-2 text-xs text-slate-500">
                                        Período:{" "}
                                        <span className="font-semibold capitalize text-slate-700">
                                            {formatMonthTitle(horasMonth)}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <HorasHombreDashboard data={horasData} loading={horasLoading} error={horasError} />
                    </div>
                )}

                {/* ════ DASHBOARD DE VISITAS ════ */}
                {pestana === "dashboard" && <VisitasDashboardInline />}
            </div>
        </div>
    );
}