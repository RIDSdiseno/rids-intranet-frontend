// src/components/modals-reportes/WizardSelector.tsx
import React from "react";
import { SearchOutlined } from "@ant-design/icons";
import type { Empresa } from "../modals-reportes/typesReportes";

const MONTHS = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

interface WizardSelectorProps {
    empresas: Empresa[];
    empresaFiltro: string;
    selectedYear: string;
    selectedMonth: string;
    searchTerm: string;
    onSearchChange: (v: string) => void;
    onEmpresaChange: (id: string) => void;
    onYearChange: (y: string) => void;
    onMonthChange: (m: string) => void;
    /** Botones de acción que se muestran al pie de la misma tarjeta */
    acciones?: React.ReactNode;
}

/* Etiqueta de cada paso: número + texto; se atenúa si el paso aún no está disponible */
const EtiquetaPaso: React.FC<{ numero: number; texto: string; activo: boolean }> = ({
    numero,
    texto,
    activo,
}) => (
    <label
        className={`mb-1.5 flex items-center gap-2 text-sm font-semibold ${activo ? "text-indigo-700" : "text-slate-400"}`}
    >
        <span
            className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${activo ? "bg-indigo-600 text-white" : "bg-slate-200 text-slate-500"}`}
        >
            {numero}
        </span>
        {texto}
    </label>
);

export const WizardSelector: React.FC<WizardSelectorProps> = ({
    empresas,
    empresaFiltro,
    selectedYear,
    selectedMonth,
    searchTerm,
    onSearchChange,
    onEmpresaChange,
    onYearChange,
    onMonthChange,
    acciones,
}) => {
    const currentYear = new Date().getFullYear();
    const years = Array.from({ length: 8 }, (_, i) => String(currentYear - i));

    const canSelectYear = !!empresaFiltro;
    const canSelectMonth = canSelectYear && !!selectedYear;

    const empresasFiltradas = empresas.filter((e) =>
        e.nombre.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const selectClass =
        "w-full h-10 px-3 border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent disabled:bg-slate-50 disabled:text-slate-400";

    return (
        <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-[1.3fr_1.5fr_1fr_1fr]">
                {/* Paso 1: buscar + seleccionar empresa */}
                <div>
                    <EtiquetaPaso numero={1} texto="Buscar empresa" activo />
                    <div className="relative">
                        <SearchOutlined className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Escribe para filtrar…"
                            value={searchTerm}
                            onChange={(e) => onSearchChange(e.target.value)}
                            className="h-10 w-full rounded-lg border border-slate-300 pl-10 pr-4 focus:ring-2 focus:ring-indigo-500"
                        />
                    </div>
                </div>

                <div>
                    <EtiquetaPaso numero={1} texto="Empresa" activo />
                    <select
                        value={empresaFiltro}
                        onChange={(e) => onEmpresaChange(e.target.value)}
                        className={selectClass}
                    >
                        <option value="">
                            — Selecciona ({empresasFiltradas.length}) —
                        </option>
                        {empresasFiltradas.map((emp) => (
                            <option key={emp.id_empresa} value={String(emp.id_empresa)}>
                                {emp.nombre}
                            </option>
                        ))}
                    </select>
                </div>

                {/* Paso 2: año */}
                <div>
                    <EtiquetaPaso numero={2} texto="Año" activo={canSelectYear} />
                    <select
                        value={selectedYear}
                        onChange={(e) => onYearChange(e.target.value)}
                        className={selectClass}
                        disabled={!canSelectYear}
                    >
                        <option value="">— Selecciona —</option>
                        {years.map((y) => (
                            <option key={y} value={y}>
                                {y}
                            </option>
                        ))}
                    </select>
                </div>

                {/* Paso 3: mes */}
                <div>
                    <EtiquetaPaso numero={3} texto="Mes" activo={canSelectMonth} />
                    <select
                        value={selectedMonth}
                        onChange={(e) => onMonthChange(e.target.value)}
                        className={selectClass}
                        disabled={!canSelectMonth}
                    >
                        <option value="">— Selecciona —</option>
                        {MONTHS.map((m, i) => (
                            <option key={m} value={String(i + 1)}>
                                {m}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {acciones && (
                <div className="mt-5 border-t border-slate-100 pt-4">{acciones}</div>
            )}
        </div>
    );
};