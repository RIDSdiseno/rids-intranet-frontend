// src/components/modals-facturasBaseapi/finanzas/IvaMensualPanel.tsx
// IVA mensual estimado desde el RCV: débito (ventas), crédito (compras registradas),
// remanente arrastrado dentro del año e IVA a pagar. No incluye PPM, retenciones
// ni el remanente del año anterior: es una estimación del F29.
import React, { useState } from "react";
import { Receipt, TriangleAlert } from "lucide-react";
import type { EmpresaFinanzas, FinanzasMes } from "./finanzas.types";
import IvaDetalleMesModal from "./IvaDetalleMesModal";

type Props = {
    empresa: EmpresaFinanzas;
    meses: FinanzasMes[];
    mesesConVentas: string[];
    mesesConCompras: string[];
    ano: number;
    selectedMonth: number | null;
    onMonthSelect: (mes: number) => void;
};

const clp = (n: number) =>
    new Intl.NumberFormat("es-CL", {
        style: "currency",
        currency: "CLP",
        maximumFractionDigits: 0,
    }).format(n || 0);

const IvaMensualPanel: React.FC<Props> = ({
    empresa,
    meses,
    mesesConVentas,
    mesesConCompras,
    ano,
    selectedMonth,
    onMonthSelect,
}) => {
    // Mes cuyo detalle (documentos) se muestra en la ventana.
    const [detalleMes, setDetalleMes] = useState<FinanzasMes | null>(null);

    const conVentas = new Set(mesesConVentas.map(Number));
    const conCompras = new Set(mesesConCompras.map(Number));

    const filas = meses.filter((m) => conVentas.has(m.mes) || conCompras.has(m.mes));

    const totales = filas.reduce(
        (acc, m) => {
            acc.debito += m.ivaDebito;
            acc.credito += m.ivaCredito;
            acc.aPagar += m.ivaAPagar;
            return acc;
        },
        { debito: 0, credito: 0, aPagar: 0 }
    );
    const remanenteFinal = filas[filas.length - 1]?.ivaRemanente ?? 0;
    const hayMesesSinCompras = filas.some((m) => !conCompras.has(m.mes));

    return (
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col gap-1 border-b border-slate-100 p-4 sm:p-5">
                <div className="flex items-center gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-amber-50 text-amber-700 ring-1 ring-amber-100">
                        <Receipt size={18} />
                    </div>
                    <div>
                        <h2 className="text-base font-black text-slate-900">IVA del período {ano}</h2>
                        <p className="text-xs text-slate-500">
                            Estimación desde el RCV: débito (ventas) − crédito (compras registradas), con el
                            remanente arrastrado dentro del año. No incluye PPM, retenciones ni el remanente del
                            año anterior. <strong className="text-slate-700">Haz clic en un mes para ver sus documentos.</strong>
                        </p>
                    </div>
                </div>
            </div>

            {filas.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-400">Sin datos del RCV para {ano}.</div>
            ) : (
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] text-sm">
                        <thead>
                            <tr className="bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">
                                <th className="px-4 py-2">Mes</th>
                                <th className="px-4 py-2 text-right">IVA débito</th>
                                <th className="px-4 py-2 text-right">IVA crédito</th>
                                <th className="px-4 py-2 text-right">Remanente anterior</th>
                                <th className="px-4 py-2 text-right">IVA a pagar</th>
                                <th className="px-4 py-2 text-right">Remanente siguiente</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filas.map((m) => {
                                const sinCompras = !conCompras.has(m.mes);
                                const activo = selectedMonth === m.mes;
                                return (
                                    <tr
                                        key={m.mes}
                                        onClick={() => {
                                            // Selecciona el mes en las tarjetas y abre su detalle.
                                            if (selectedMonth !== m.mes) onMonthSelect(m.mes);
                                            setDetalleMes(m);
                                        }}
                                        className={`cursor-pointer border-t border-slate-100 transition hover:bg-cyan-50/50 ${activo ? "bg-cyan-50" : ""}`}
                                        title="Ver los documentos de este mes"
                                    >
                                        <td className="px-4 py-2 font-semibold text-slate-800">
                                            {m.label}
                                            {sinCompras && (
                                                <span
                                                    className="ml-2 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 ring-1 ring-amber-200"
                                                    title="No hay compras del RCV cargadas para este mes: el crédito puede estar incompleto."
                                                >
                                                    <TriangleAlert size={11} /> Sin compras
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-4 py-2 text-right tabular-nums text-slate-700">{clp(m.ivaDebito)}</td>
                                        <td className="px-4 py-2 text-right tabular-nums text-slate-700">{clp(m.ivaCredito)}</td>
                                        <td className="px-4 py-2 text-right tabular-nums text-slate-500">
                                            {m.ivaRemanenteAnterior > 0 ? clp(m.ivaRemanenteAnterior) : "—"}
                                        </td>
                                        <td className={`px-4 py-2 text-right font-bold tabular-nums ${m.ivaAPagar > 0 ? "text-amber-700" : "text-slate-400"}`}>
                                            {clp(m.ivaAPagar)}
                                        </td>
                                        <td className="px-4 py-2 text-right tabular-nums text-emerald-700">
                                            {m.ivaRemanente > 0 ? clp(m.ivaRemanente) : "—"}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                        <tfoot>
                            <tr className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">
                                <td className="px-4 py-2">Total</td>
                                <td className="px-4 py-2 text-right tabular-nums">{clp(totales.debito)}</td>
                                <td className="px-4 py-2 text-right tabular-nums">{clp(totales.credito)}</td>
                                <td className="px-4 py-2" />
                                <td className="px-4 py-2 text-right tabular-nums text-amber-700">{clp(totales.aPagar)}</td>
                                <td className="px-4 py-2 text-right tabular-nums text-emerald-700">
                                    {remanenteFinal > 0 ? clp(remanenteFinal) : "—"}
                                </td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
            )}

            {hayMesesSinCompras && (
                <div className="border-t border-slate-100 px-4 py-3 text-xs text-amber-700">
                    Hay meses sin compras del RCV en caché: en esos meses el crédito está incompleto y el IVA a
                    pagar puede estar sobrestimado.
                </div>
            )}

            <IvaDetalleMesModal
                open={detalleMes !== null}
                onClose={() => setDetalleMes(null)}
                empresa={empresa}
                ano={ano}
                mes={detalleMes}
            />
        </div>
    );
};

export default IvaMensualPanel;