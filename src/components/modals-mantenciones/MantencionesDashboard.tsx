// src/components/modal-mantenciones/MantencionesDashboard.tsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
    getTeamViewerMonthlyAverages,
    getTeamViewerMonthlyBreakdown,
    type TeamViewerMonthlyAverageRow,
    type TeamViewerMonthlyBreakdownRow,
} from "./mantencionesRemotasApi";
import Chart from "chart.js/auto";

import { DatePicker, Select, Tooltip } from "antd";
import { InfoCircleOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import type { Dayjs } from "dayjs";
import "dayjs/locale/es";

dayjs.locale("es");

const { RangePicker } = DatePicker;

const DATE_RANGE_PRESETS: {
    label: string;
    value: [Dayjs, Dayjs];
}[] = [
        {
            label: "Hoy",
            value: [dayjs().startOf("day"), dayjs().endOf("day")],
        },
        {
            label: "Últimos 7 días",
            value: [
                dayjs().subtract(6, "day").startOf("day"),
                dayjs().endOf("day"),
            ],
        },
        {
            label: "Mes actual",
            value: [dayjs().startOf("month"), dayjs().endOf("month")],
        },
        {
            label: "Mes anterior",
            value: [
                dayjs().subtract(1, "month").startOf("month"),
                dayjs().subtract(1, "month").endOf("month"),
            ],
        },
    ];

type LoadState = "idle" | "loading" | "error";

function formatMinutesToHours(minutes: number) {
    const total = Number(minutes || 0);
    const hours = Math.floor(total / 60);
    const mins = Math.round(total % 60);
    return `${hours}h ${mins}m`;
}

function fmtNum(n: number) {
    return new Intl.NumberFormat("es-CL").format(Math.round(n));
}

type Props = {
    active: boolean;
    isCliente?: boolean;
    clienteEmpresaId?: number | null;
};

export default function MantencionesDashboardTab({
    active,
    isCliente = false,
    clienteEmpresaId = null,
}: Props) {
    const [state, setState] = useState<LoadState>("idle");
    const [err, setErr] = useState<string | null>(null);
    const [items, setItems] = useState<TeamViewerMonthlyAverageRow[]>([]);
    const [monthlyItems, setMonthlyItems] = useState<TeamViewerMonthlyBreakdownRow[]>([]);
    const [summary, setSummary] = useState({
        empresas: 0,
        totalSesiones: 0,
        totalMinutos: 0,
        totalHoras: 0,
    });
    const [dateRange, setDateRange] = useState<[Dayjs | null, Dayjs | null] | null>(null);
    /* Año elegido en el filtro ("" = todos o un rango personalizado) */
    const [anio, setAnio] = useState<string>("");
    /* Desde el año siguiente al actual hasta 2025 (primer año con datos que se muestra) */
    const opcionesAnio = useMemo(() => {
        const desde = dayjs().year() + 1;
        const hasta = 2025;
        return Array.from({ length: desde - hasta + 1 }, (_, i) => String(desde - i));
    }, []);
    const [selectedEmpresa, setSelectedEmpresa] = useState<string>("TODAS");

    const [expandedEmpresa, setExpandedEmpresa] = useState<string | null>(null);

    const chartRef = useRef<HTMLCanvasElement>(null);
    const chartInstance = useRef<Chart | null>(null);

    async function load(rangeOverride?: [Dayjs | null, Dayjs | null] | null) {
        setState("loading");
        setErr(null);

        try {
            const currentRange =
                rangeOverride !== undefined ? rangeOverride : dateRange;

            const fromDate = currentRange?.[0] ?? null;
            const toDate = currentRange?.[1] ?? null;

            const params = {
                fromDate: fromDate
                    ? fromDate.startOf("day").toISOString()
                    : undefined,
                toDate: toDate
                    ? toDate.endOf("day").toISOString()
                    : undefined,
                empresaId: isCliente && clienteEmpresaId ? clienteEmpresaId : undefined,
            };

            const [averagesResp, breakdownResp] = await Promise.all([
                getTeamViewerMonthlyAverages(params),
                getTeamViewerMonthlyBreakdown(params),
            ]);

            const rawItems = averagesResp.items ?? [];
            const rawMonthlyItems = breakdownResp.items ?? [];

            // Filtro defensivo en frontend.
            // Esto evita que se rendericen otras empresas aunque el backend aún devuelva todo.
            const filteredItems =
                isCliente && clienteEmpresaId
                    ? rawItems.filter((row) => Number(row.id_empresa) === Number(clienteEmpresaId))
                    : rawItems;

            const filteredMonthlyItems =
                isCliente && clienteEmpresaId
                    ? rawMonthlyItems.filter((row: any) => {
                        const rowEmpresaId = row.id_empresa ?? row.empresaId;
                        return Number(rowEmpresaId) === Number(clienteEmpresaId);
                    })
                    : rawMonthlyItems;

            const totalSesiones = filteredMonthlyItems.reduce(
                (acc, row) => acc + Number(row.sesiones_mes || 0),
                0
            );

            const totalMinutos = filteredMonthlyItems.reduce(
                (acc, row) => acc + Number(row.minutos_mes || 0),
                0
            );

            const empresasCount =
                new Set(filteredItems.map((row) => row.empresa)).size ||
                new Set(filteredMonthlyItems.map((row) => row.empresa)).size;

            const empresaCliente =
                filteredItems[0]?.empresa ??
                filteredMonthlyItems[0]?.empresa ??
                "TODAS";

            setItems(filteredItems);
            setMonthlyItems(filteredMonthlyItems);

            setSummary({
                empresas: empresasCount,
                totalSesiones,
                totalMinutos,
                totalHoras: Math.floor(totalMinutos / 60),
            });

            setSelectedEmpresa(isCliente ? empresaCliente : "TODAS");
            setState("idle");
        } catch (e: unknown) {
            setState("error");
            setErr(e instanceof Error ? e.message : "No se pudieron cargar las estadísticas");
        }
    }

    useEffect(() => {
        if (!active) return;
        void load();
    }, [active]);

    const empresasUnicas = useMemo(() => {
        return [...new Set(monthlyItems.map((r) => r.empresa))].sort();
    }, [monthlyItems]);

    const empresaColorMap = useMemo(() => {
        const map = new Map<string, string>();

        const todasLasEmpresas = [
            ...new Set([
                ...items.map((r) => r.empresa),
                ...monthlyItems.map((r) => r.empresa),
            ])
        ].sort();

        const total = todasLasEmpresas.length;

        todasLasEmpresas.forEach((emp, idx) => {
            // Alternar saturación y luminosidad para más variedad visual
            const hue = Math.round((idx * 360) / total);
            const sat = idx % 2 === 0 ? 65 : 55;
            const lum = idx % 3 === 0 ? 42 : idx % 3 === 1 ? 48 : 38;
            map.set(emp, `hsl(${hue}, ${sat}%, ${lum}%)`);
        });

        return map;
    }, [items, monthlyItems]);

    const monthlyGrouped = useMemo(() => {
        const grouped = new Map<string, TeamViewerMonthlyBreakdownRow[]>();

        monthlyItems.forEach((row) => {
            const current = grouped.get(row.empresa) ?? [];
            current.push(row);
            grouped.set(row.empresa, current);
        });

        return Array.from(grouped.entries())
            .map(([empresa, meses]) => ({
                empresa,
                meses: [...meses].sort((a, b) => a.mes.localeCompare(b.mes)),
                totalSesiones: meses.reduce((acc, r) => acc + Number(r.sesiones_mes || 0), 0),
                totalMinutos: meses.reduce((acc, r) => acc + Number(r.minutos_mes || 0), 0),
            }))
            .sort((a, b) => b.totalMinutos - a.totalMinutos);
    }, [monthlyItems]);

    const monthlyFiltrado = useMemo(() => {
        if (isCliente) return monthlyItems;

        if (selectedEmpresa === "TODAS") return monthlyItems;

        return monthlyItems.filter((r) => r.empresa === selectedEmpresa);
    }, [monthlyItems, selectedEmpresa, isCliente]);

    useEffect(() => {
        if (selectedEmpresa === "TODAS") {
            setExpandedEmpresa(null);
        } else {
            setExpandedEmpresa(selectedEmpresa);
        }
    }, [selectedEmpresa]);

    useEffect(() => {
        if (!chartRef.current || state !== "idle") return;

        const byMonth: Record<string, number> = {};
        monthlyFiltrado.forEach((row) => {
            const mes = row.mes ?? "?";
            byMonth[mes] = (byMonth[mes] ?? 0) + Number(row.minutos_mes || 0);
        });

        const labels = Object.keys(byMonth);
        const data = labels.map((m) => Math.round(byMonth[m]));

        const barColor = selectedEmpresa === "TODAS"
            ? "#378ADD"
            : (empresaColorMap.get(selectedEmpresa) ?? "#378ADD");

        if (chartInstance.current) chartInstance.current.destroy();

        chartInstance.current = new Chart(chartRef.current, {
            type: "bar",
            data: {
                labels,
                datasets: [{
                    label: "Minutos",
                    data,
                    backgroundColor: barColor,
                    borderRadius: 4,
                    borderSkipped: false,
                }],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: (ctx) => {
                                const y = Number(ctx.parsed.y ?? 0);
                                return ` ${fmtNum(y)} min (${formatMinutesToHours(y)})`;
                            },
                        },
                    },
                },
                scales: {
                    x: {
                        grid: { display: false },
                        ticks: { font: { size: 11 }, autoSkip: false, maxRotation: 45 },
                    },
                    y: {
                        grid: { color: "rgba(128,128,128,0.1)" },
                        ticks: { font: { size: 11 }, callback: (v) => fmtNum(Number(v)) },
                    },
                },
            },
        });

        return () => { chartInstance.current?.destroy(); };
    }, [monthlyFiltrado, state, selectedEmpresa, empresaColorMap]);

    const rankingData = useMemo(() => {
        const maxMin = Math.max(...items.map((r) => Number(r.promedio_minutos_mes || 0)), 1);
        const totalMin = items.reduce((acc, r) => acc + Number(r.promedio_minutos_mes || 0), 0);
        const totalSes = items.reduce((acc, r) => acc + Number(r.promedio_sesiones_mes || 0), 0);
        return { maxMin, totalMin, totalSes };
    }, [items]);

    return (
        <div className="space-y-4">

            {/* ── Filtros ── */}
            <div className="rounded-2xl border border-gray-200 bg-white p-4">
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end gap-3">
                    <div className="flex flex-col gap-1 w-full sm:w-auto">
                        <label className="text-xs text-gray-500">Año</label>

                        <Select
                            value={anio}
                            onChange={(valor: string) => {
                                setAnio(valor);
                                const rango: [Dayjs, Dayjs] | null = valor
                                    ? [
                                        dayjs(`${valor}-01-01`).startOf("year"),
                                        dayjs(`${valor}-01-01`).endOf("year"),
                                    ]
                                    : null;
                                setDateRange(rango);
                                void load(rango);
                            }}
                            disabled={state === "loading"}
                            options={[
                                { value: "", label: "Todos los años" },
                                ...opcionesAnio.map((a) => ({ value: a, label: a })),
                            ]}
                            className="w-full sm:w-[160px]"
                        />
                    </div>

                    <div className="flex flex-col gap-1 w-full sm:w-auto">
                        <label className="text-xs text-gray-500">Rango de fechas</label>

                        <RangePicker
                            value={dateRange}
                            onChange={(dates) => {
                                setDateRange(dates as [Dayjs | null, Dayjs | null] | null);
                                setAnio("");
                            }}
                            presets={DATE_RANGE_PRESETS}
                            format="DD-MM-YYYY"
                            placeholder={["Desde", "Hasta"]}
                            allowClear
                            className="w-full sm:w-[320px]"
                        />
                    </div>

                    <button
                        onClick={() => void load()}
                        disabled={state === "loading"}
                        className="w-full sm:w-auto rounded-lg border border-gray-200 bg-white px-4 py-1.5 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                    >
                        {state === "loading" ? "Cargando..." : "Aplicar"}
                    </button>

                    {(dateRange || anio) && (
                        <button
                            onClick={() => {
                                setDateRange(null);
                                setAnio("");
                                void load(null);
                            }}
                            className="w-full sm:w-auto text-xs text-gray-400 hover:text-gray-700 underline"
                            type="button"
                        >
                            Limpiar
                        </button>
                    )}
                </div>
            </div>

            {/* ── Métricas ── */}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
                {(() => {
                    /* Suma de los promedios mensuales de cada empresa = minutos de un mes típico */
                    const promMinMes = items.reduce((acc, r) => acc + Number(r.promedio_minutos_mes || 0), 0);
                    const alcance = isCliente ? "tu empresa" : "todas las empresas";

                    return [
                        {
                            label: isCliente ? "Empresa" : "Empresas",
                            value: isCliente ? "1" : fmtNum(summary.empresas),
                            ayuda: isCliente
                                ? "Empresa a la que corresponden las sesiones mostradas."
                                : "Empresas con al menos una sesión remota en el período filtrado.",
                        },
                        {
                            label: "Total sesiones",
                            value: fmtNum(summary.totalSesiones),
                            ayuda: "Cantidad de sesiones remotas (TeamViewer) registradas en el período filtrado.",
                        },
                        {
                            label: "Total minutos",
                            value: fmtNum(summary.totalMinutos),
                            ayuda: "Suma de la duración de todas las sesiones del período, en minutos.",
                        },
                        {
                            label: "Total horas",
                            value: fmtNum(summary.totalHoras),
                            ayuda: "El total de minutos expresado en horas completas (sin contar los minutos sobrantes).",
                        },
                        {
                            label: "Prom. min/mes",
                            value: fmtNum(promMinMes),
                            sub: alcance,
                            ayuda: `Minutos de soporte remoto en un mes típico, considerando ${alcance}: suma del promedio mensual de minutos de cada empresa.`,
                        },
                        {
                            label: "Prom. horas/mes",
                            value: formatMinutesToHours(promMinMes),
                            sub: alcance,
                            ayuda: `El mismo promedio mensual, expresado en horas y minutos (${fmtNum(promMinMes)} min).`,
                        },
                    ];
                })().map((m) => (
                    <div key={m.label} className="rounded-xl bg-gray-50 border border-gray-100 p-4">
                        <div className="text-xs text-gray-500 mb-1 flex items-center gap-1">
                            {m.label}
                            <Tooltip title={m.ayuda}>
                                <InfoCircleOutlined className="text-gray-400 cursor-help" />
                            </Tooltip>
                        </div>
                        <div className="text-2xl font-medium text-gray-900">{m.value}</div>
                        {m.sub && <div className="text-xs text-gray-400 mt-0.5">{m.sub}</div>}
                    </div>
                ))}
            </div>

            {/* ── Error ── */}
            {state === "error" && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    {err ?? "No se pudieron cargar las estadísticas."}
                </div>
            )}

            {/* ── Gráfico mensual ── */}
            <div className="rounded-2xl border border-gray-200 bg-white overflow-hidden">
                <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
                    <span className="text-sm font-medium text-gray-800">Minutos por mes</span>
                    <div className="flex items-center gap-2">
                        {!isCliente && (
                            <select
                                value={selectedEmpresa}
                                onChange={(e) => setSelectedEmpresa(e.target.value)}
                                className="text-xs rounded-lg border border-gray-200 bg-white px-2 py-1 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            >
                                <option value="TODAS">Todas las empresas</option>
                                {empresasUnicas.map((emp) => (
                                    <option key={emp} value={emp}>{emp}</option>
                                ))}
                            </select>
                        )}
                        <span className="text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">
                            {[...new Set(monthlyFiltrado.map((r) => r.mes))].length} meses
                        </span>
                    </div>
                </div>

                {/* Leyenda de empresas clickeable */}
                {!isCliente && state === "idle" && selectedEmpresa === "TODAS" && empresasUnicas.length > 0 && (
                    <div className="flex flex-wrap gap-3 px-5 pt-3 pb-1">
                        {empresasUnicas.map((emp) => (
                            <span
                                key={emp}
                                className="flex items-center gap-1.5 text-xs text-gray-500 cursor-pointer hover:text-gray-800 transition-colors"
                                onClick={() => setSelectedEmpresa(emp)}
                            >
                                <span
                                    style={{ backgroundColor: empresaColorMap.get(emp) }}
                                    className="w-2 h-2 rounded-full shrink-0"
                                />
                                {emp}
                            </span>
                        ))}
                    </div>
                )}

                {/* Indicador empresa seleccionada */}
                {state === "idle" && selectedEmpresa !== "TODAS" && (
                    <div className="flex items-center gap-2 px-5 pt-3 pb-1">
                        <span
                            style={{ backgroundColor: empresaColorMap.get(selectedEmpresa) }}
                            className="w-2 h-2 rounded-full shrink-0"
                        />
                        <span className="text-xs text-gray-600 font-medium">{selectedEmpresa}</span>
                        {!isCliente && (
                            <button
                                onClick={() => setSelectedEmpresa("TODAS")}
                                className="text-xs text-gray-400 hover:text-gray-700 underline ml-1"
                            >
                                ver todas
                            </button>
                        )}
                    </div>
                )}

                <div className="p-4">
                    {state === "loading" ? (
                        <div className="h-48 flex items-center justify-center text-sm text-gray-400">
                            Cargando...
                        </div>
                    ) : monthlyItems.length === 0 ? (
                        <div className="h-48 flex items-center justify-center text-sm text-gray-400">
                            Sin datos para el período seleccionado
                        </div>
                    ) : (
                        <div style={{ position: "relative", height: 220 }}>
                            <canvas ref={chartRef} />
                        </div>
                    )}
                </div>
            </div>

            {/* ── Ranking ── */}
            <div className="rounded-2xl border border-gray-200 bg-white overflow-hidden">
                <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
                    <span className="text-sm font-medium text-gray-800">
                        {isCliente ? "Resumen mensual de tu empresa" : "Ranking por empresa"}
                    </span>
                    <span className="text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">
                        {isCliente ? "Tu empresa" : `${items.length} empresas`}
                    </span>
                </div>

                {state === "loading" && (
                    <div className="p-6 text-sm text-gray-400">Cargando...</div>
                )}

                {state === "idle" && items.length === 0 && (
                    <div className="p-6 text-sm text-gray-400">Sin datos para el período seleccionado.</div>
                )}

                {state === "idle" && items.length > 0 && (
                    <div className="overflow-x-auto">
                        <table className="min-w-full text-sm">
                            <thead>
                                <tr className="bg-gray-50 text-gray-500 text-xs">
                                    <th className="text-left px-5 py-3 font-medium">Empresa</th>
                                    <th className="text-left px-5 py-3 font-medium">Prom. sesiones/mes</th>
                                    <th className="text-left px-5 py-3 font-medium">Prom. minutos/mes</th>
                                    <th className="text-left px-5 py-3 font-medium w-48">Distribución</th>
                                    <th className="text-left px-5 py-3 font-medium">Equivalente</th>
                                </tr>
                            </thead>
                            <tbody>
                                {items.map((row) => {
                                    const minutos = Number(row.promedio_minutos_mes || 0);
                                    const pct = rankingData.totalMin > 0
                                        ? Math.round((minutos / rankingData.totalMin) * 100)
                                        : 0;
                                    const barWidth = rankingData.maxMin > 0
                                        ? Math.round((minutos / rankingData.maxMin) * 100)
                                        : 0;
                                    const color = empresaColorMap.get(row.empresa) ?? "#888780";

                                    const group = monthlyGrouped.find((g) => g.empresa === row.empresa);
                                    const isOpen = expandedEmpresa === row.empresa;

                                    return (
                                        <React.Fragment key={row.id_empresa}>
                                            <tr
                                                className={`border-t border-gray-100 hover:bg-gray-50 transition-colors ${isCliente ? "" : "cursor-pointer"
                                                    }`}
                                                onClick={() => {
                                                    if (!isCliente) {
                                                        setSelectedEmpresa(row.empresa);
                                                    }

                                                    setExpandedEmpresa((prev) => (prev === row.empresa ? null : row.empresa));
                                                }}
                                            >
                                                <td className="px-5 py-3 font-medium text-gray-900">
                                                    <span className="flex items-center gap-2">
                                                        <span
                                                            style={{ backgroundColor: color }}
                                                            className="w-2 h-2 rounded-full shrink-0"
                                                        />
                                                        {row.empresa}
                                                    </span>
                                                </td>
                                                <td className="px-5 py-3 text-gray-700">
                                                    {fmtNum(Number(row.promedio_sesiones_mes))}
                                                </td>
                                                <td className="px-5 py-3 text-gray-700">
                                                    {fmtNum(minutos)}
                                                </td>
                                                <td className="px-5 py-3">
                                                    <div className="flex items-center gap-2">
                                                        <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden min-w-12">
                                                            <div
                                                                style={{ width: `${barWidth}%`, backgroundColor: color }}
                                                                className="h-full rounded-full"
                                                            />
                                                        </div>
                                                        <span className="text-xs text-gray-400 w-8 text-right">{pct}%</span>
                                                    </div>
                                                </td>
                                                <td className="px-5 py-3 text-gray-700">
                                                    {formatMinutesToHours(minutos)}
                                                </td>
                                            </tr>

                                            {isOpen && group && (
                                                <tr className="bg-gray-50/60">
                                                    <td colSpan={5} className="px-5 pb-4">
                                                        <div className="mt-2 rounded-xl border border-gray-200 bg-white overflow-hidden">
                                                            <div className="px-4 py-3 border-b border-gray-100 text-sm font-medium text-gray-700">
                                                                Detalle mensual de {row.empresa}
                                                            </div>

                                                            <div className="overflow-x-auto">
                                                                <table className="min-w-full text-sm">
                                                                    <thead>
                                                                        <tr className="bg-gray-50 text-gray-500 text-xs">
                                                                            <th className="text-left px-4 py-3 font-medium">Mes</th>
                                                                            <th className="text-left px-4 py-3 font-medium">Sesiones</th>
                                                                            <th className="text-left px-4 py-3 font-medium">Minutos</th>
                                                                            <th className="text-left px-4 py-3 font-medium">Horas</th>
                                                                        </tr>
                                                                    </thead>
                                                                    <tbody>
                                                                        {group.meses.map((mes, idx) => (
                                                                            <tr
                                                                                key={`${mes.id_empresa}-${mes.mes}-${idx}`}
                                                                                className="border-t border-gray-100"
                                                                            >
                                                                                <td className="px-4 py-3 text-gray-700">{mes.mes}</td>
                                                                                <td className="px-4 py-3 text-gray-700">
                                                                                    {fmtNum(Number(mes.sesiones_mes))}
                                                                                </td>
                                                                                <td className="px-4 py-3 text-gray-700">
                                                                                    {fmtNum(Number(mes.minutos_mes))}
                                                                                </td>
                                                                                <td className="px-4 py-3 text-gray-700">
                                                                                    {formatMinutesToHours(Number(mes.minutos_mes))}
                                                                                </td>
                                                                            </tr>
                                                                        ))}
                                                                    </tbody>
                                                                    <tfoot>
                                                                        <tr className="border-t-2 border-gray-200 bg-gray-50">
                                                                            <td className="px-4 py-3 font-medium text-gray-900">Total</td>
                                                                            <td className="px-4 py-3 font-medium text-gray-900">
                                                                                {fmtNum(group.totalSesiones)}
                                                                            </td>
                                                                            <td className="px-4 py-3 font-medium text-gray-900">
                                                                                {fmtNum(group.totalMinutos)}
                                                                            </td>
                                                                            <td className="px-4 py-3 font-medium text-gray-900">
                                                                                {formatMinutesToHours(group.totalMinutos)}
                                                                            </td>
                                                                        </tr>
                                                                    </tfoot>
                                                                </table>
                                                            </div>
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                        </React.Fragment>
                                    );
                                })}
                            </tbody>
                            <tfoot>
                                <tr className="border-t-2 border-gray-200 bg-gray-50">
                                    <td className="px-5 py-3 font-medium text-gray-900">Total</td>
                                    <td className="px-5 py-3 font-medium text-gray-900">
                                        {fmtNum(rankingData.totalSes)}
                                    </td>
                                    <td className="px-5 py-3 font-medium text-gray-900">
                                        {fmtNum(rankingData.totalMin)}
                                    </td>
                                    <td className="px-5 py-3" />
                                    <td className="px-5 py-3 font-medium text-gray-900">
                                        {formatMinutesToHours(rankingData.totalMin)}
                                    </td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}