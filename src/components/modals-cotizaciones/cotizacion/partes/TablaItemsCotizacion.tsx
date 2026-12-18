// src/components/modals-cotizaciones/cotizacion/partes/TablaItemsCotizacion.tsx
// Tabla de ítems de una sección de la cotización, compartida por «Nueva cotización» (CreateCotizacion)
// y «Editar cotización» (EditCotizacion). Diseño: el de Nueva cotización.
//
// Es solo presentación: cada modal conserva sus datos y su forma de guardar y entrega callbacks.
//   onCambiar(item, cambios)  → cantidad, IVA, descuento, nombre (ítems manuales), sección…
//   onEliminar / onEditar      → acciones de la fila
//   equipo                     → crear / elegir / desvincular equipo
//   seccionesDestino + onMoverSeccion (opcional, Editar) → selector «Sección: …» bajo el nombre
import React from "react";
import { EditOutlined, DeleteOutlined, PlusOutlined, SearchOutlined } from "@ant-design/icons";
import type { CotizacionItemGestioo, MonedaCotizacion } from "../../comun/types";
import { ItemTipoGestioo } from "../../comun/types";
import {
    calcularTotales,
    calcularValoresItem,
    formatearPrecio,
    formatearMontoFinal,
    normalizarCLP,
    redondearDecimal,
} from "../../comun/utils";

export interface SeccionDestino {
    /** null = «General (sin título)» (cotizaciones antiguas) */
    id: number | null;
    nombre: string;
}

interface TablaItemsCotizacionProps {
    titulo: string;
    descripcion?: string | null;
    /** Ítems de la sección (ya filtrados) */
    items: CotizacionItemGestioo[];
    moneda: MonedaCotizacion;
    tasaCambio: number;
    onCambiar: (item: CotizacionItemGestioo, cambios: Partial<CotizacionItemGestioo>) => void;
    onEliminar: (item: CotizacionItemGestioo) => void;
    onEditar: (item: CotizacionItemGestioo) => void;
    onAbrirCrearEquipo?: (item: CotizacionItemGestioo) => void;
    onAbrirSeleccionEquipo?: (item: CotizacionItemGestioo) => void;
    onDesvincularEquipo?: (item: CotizacionItemGestioo) => void;
    /** Si hay más de un destino, cada fila muestra un selector para moverla de sección */
    seccionesDestino?: SeccionDestino[];
    onMoverSeccion?: (item: CotizacionItemGestioo, seccionId: number | null) => void;
}

const esDelCatalogo = (item: CotizacionItemGestioo) =>
    item.tipo === ItemTipoGestioo.PRODUCTO || item.tipo === ItemTipoGestioo.SERVICIO;

const TablaItemsCotizacion: React.FC<TablaItemsCotizacionProps> = ({
    titulo,
    descripcion,
    items,
    moneda,
    tasaCambio,
    onCambiar,
    onEliminar,
    onEditar,
    onAbrirCrearEquipo,
    onAbrirSeleccionEquipo,
    onDesvincularEquipo,
    seccionesDestino,
    onMoverSeccion,
}) => {
    const fmt = (valor: number) => formatearPrecio(valor, moneda, tasaCambio);
    const puedeMover = !!onMoverSeccion && (seccionesDestino?.length ?? 0) > 1;
    const productosConDetalle = items.filter(
        (item) => item.tipo === ItemTipoGestioo.PRODUCTO && item.descripcion
    );

    const renderFila = (item: CotizacionItemGestioo, index: number) => {
        // ÚNICA FUENTE DE VERDAD
        const valores = calcularValoresItem(item as any);

        // Precio base real (no afectado por descuento) y costo
        const precioBaseCLP = Number(item.precioOriginalCLP ?? item.precio ?? 0);
        const costoCLP = Number(item.precioCosto ?? 0);
        const cantidad = Number(item.cantidad || 1);

        // Ganancia real del producto (sin descuento)
        const gananciaItem =
            item.tipo === ItemTipoGestioo.PRODUCTO && costoCLP > 0
                ? (precioBaseCLP - costoCLP) * cantidad
                : 0;

        const margenGanancia =
            item.tipo === ItemTipoGestioo.PRODUCTO ? normalizarCLP(item.porcGanancia as any) : 0;

        const bloqueado = esDelCatalogo(item);
        const esAjuste = item.tipo === ItemTipoGestioo.ADICIONAL;

        return (
            <tr
                key={item.id}
                className={`border-b border-cyan-100 last:border-b-0 ${esAjuste
                    ? "bg-rose-50/50"
                    : index % 2 === 0
                        ? "bg-white"
                        : "bg-cyan-50/30"
                    }`}
            >
                {/* NOMBRE */}
                <td className="px-4 py-3 border-r border-cyan-100 align-top">
                    {/* Productos y servicios vienen del catálogo: el nombre no se edita aquí
                        (se cambia en Productos / Servicios o con el lápiz de la fila) */}
                    <input
                        value={item.nombre ?? ""}
                        title={item.nombre ?? ""}
                        readOnly={bloqueado}
                        onChange={(e) => {
                            if (!bloqueado) onCambiar(item, { nombre: e.target.value });
                        }}
                        className={`w-full max-w-[520px] border rounded-lg px-3 py-2 focus:ring-2 focus:ring-cyan-400 focus:outline-none ${bloqueado
                            ? "bg-gray-100 text-gray-600 cursor-not-allowed border-gray-300"
                            : "border-cyan-200 bg-white"
                            }`}
                        placeholder="Nombre del ítem"
                    />

                    {puedeMover && (
                        <select
                            title="Mover a otra sección"
                            value={
                                item.seccionId != null &&
                                    seccionesDestino!.some((s) => s.id === item.seccionId)
                                    ? String(item.seccionId)
                                    : ""
                            }
                            onChange={(e) =>
                                onMoverSeccion!(item, e.target.value === "" ? null : Number(e.target.value))
                            }
                            className="mt-1 w-full max-w-[520px] rounded-lg border border-cyan-100 bg-white px-2 py-1 text-xs text-slate-600 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                        >
                            {seccionesDestino!.map((s) => (
                                <option key={s.id ?? "general"} value={s.id == null ? "" : String(s.id)}>
                                    Sección: {s.nombre}
                                </option>
                            ))}
                        </select>
                    )}
                </td>

                {/* CANTIDAD */}
                <td className="px-3 py-2 text-center border-r border-cyan-100">
                    <input
                        type="number"
                        min={1}
                        step={1}
                        value={item.cantidad}
                        disabled={esAjuste}
                        onChange={(e) => {
                            const raw = e.currentTarget.valueAsNumber;
                            const nueva = Number.isNaN(raw) ? 1 : Math.max(1, Math.trunc(raw));
                            onCambiar(item, { cantidad: nueva });
                        }}
                        className={`w-16 border border-cyan-200 rounded-lg px-2 py-1 text-center focus:ring-2 focus:ring-cyan-400 focus:outline-none ${esAjuste ? "bg-gray-100 text-gray-400 cursor-not-allowed" : "bg-white"
                            }`}
                    />
                </td>

                {/* PRECIO UNITARIO */}
                <td className="px-3 py-2 text-center border-r border-cyan-100">
                    <div className="flex flex-col items-center gap-1">
                        <div className="text-sm font-medium text-slate-800">{fmt(precioBaseCLP)}</div>
                        {item.tipo === ItemTipoGestioo.PRODUCTO && costoCLP > 0 && (
                            <div className="text-[11px] text-slate-500 whitespace-nowrap">Costo: {fmt(costoCLP)}</div>
                        )}
                    </div>
                </td>

                {/* % MARGEN */}
                <td className="px-3 py-2 text-center border-r border-cyan-100">
                    {item.tipo === ItemTipoGestioo.PRODUCTO ? (
                        <div className="flex flex-col items-center">
                            <span className="text-xs font-medium text-emerald-700">
                                {redondearDecimal(margenGanancia, 2).toLocaleString("es-CL", {
                                    minimumFractionDigits: 0,
                                    maximumFractionDigits: 2,
                                })}%
                            </span>
                            {gananciaItem > 0 && (
                                <span className="text-xs text-emerald-600">+{fmt(gananciaItem)}</span>
                            )}
                        </div>
                    ) : (
                        <span className="text-slate-400 text-xs">—</span>
                    )}
                </td>

                {/* IVA */}
                <td className="px-3 py-2 text-center border-r border-cyan-100">
                    {!esAjuste ? (
                        <div className="flex flex-col items-center gap-1">
                            <label className="flex items-center gap-2 text-sm">
                                <input
                                    type="checkbox"
                                    checked={item.tieneIVA || false}
                                    onChange={(e) => onCambiar(item, { tieneIVA: e.target.checked })}
                                    className="rounded focus:ring-cyan-400"
                                />
                                IVA
                            </label>
                            {item.tieneIVA && <span className="text-xs text-slate-600">{fmt(valores.iva)}</span>}
                        </div>
                    ) : (
                        <span className="text-slate-400 text-xs">—</span>
                    )}
                </td>

                {/* DESCUENTO */}
                <td className="px-3 py-2 text-center border-r border-cyan-100">
                    {!esAjuste ? (
                        <div className="flex flex-col items-center gap-1">
                            <label className="flex items-center gap-2 text-sm">
                                <input
                                    type="checkbox"
                                    checked={item.tieneDescuento || false}
                                    onChange={(e) =>
                                        // Al desactivar, el porcentaje vuelve a 0 (en el mismo cambio)
                                        onCambiar(
                                            item,
                                            e.target.checked
                                                ? { tieneDescuento: true }
                                                : { tieneDescuento: false, porcentaje: 0 }
                                        )
                                    }
                                    className="rounded focus:ring-cyan-400"
                                />
                                <span>Desc.</span>
                            </label>

                            <input
                                type="number"
                                min={0}
                                max={100}
                                step={0.01}
                                inputMode="decimal"
                                value={item.tieneDescuento ? item.porcentaje ?? "" : ""}
                                disabled={!item.tieneDescuento}
                                onChange={(e) => {
                                    const raw = e.currentTarget.valueAsNumber;
                                    const valor = Number.isNaN(raw) ? 0 : Math.max(0, Math.min(100, raw));
                                    onCambiar(item, { porcentaje: valor });
                                }}
                                className={`w-20 rounded-lg px-2 py-1 text-center text-sm ${item.tieneDescuento
                                    ? "border border-cyan-200 bg-white focus:ring-2 focus:ring-cyan-400"
                                    : "border border-gray-100 bg-gray-50 text-gray-400 cursor-not-allowed"
                                    }`}
                                placeholder="%"
                            />

                            {item.tieneDescuento && valores.descuento > 0 && (
                                <span className="text-xs text-red-600 font-semibold">-{fmt(valores.descuento)}</span>
                            )}
                        </div>
                    ) : (
                        <span className="text-slate-400 text-xs">—</span>
                    )}
                </td>

                {/* NETO SIN IVA */}
                <td className="px-3 py-2 text-right border-r border-cyan-100 font-semibold text-slate-700">
                    {fmt(valores.neto)}
                </td>

                {/* TOTAL CON IVA */}
                <td className="px-3 py-2 text-right border-r border-cyan-100 font-medium">
                    {esAjuste ? (
                        <span className="text-rose-600">-{fmt(valores.descuento)}</span>
                    ) : (
                        <span>{fmt(valores.total)}</span>
                    )}
                </td>

                {/* ACCIONES */}
                <td className="px-3 py-2 text-right whitespace-nowrap">
                    {!esAjuste && (
                        <button
                            type="button"
                            onClick={() => onEditar(item)}
                            className="text-blue-500 hover:text-blue-700 transition-colors p-1 rounded hover:bg-blue-50"
                            title="Editar"
                        >
                            <EditOutlined className="text-lg" />
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => onEliminar(item)}
                        className="text-rose-500 hover:text-rose-700 transition-colors p-1 rounded hover:bg-rose-50 ml-2"
                        title="Eliminar ítem"
                    >
                        <DeleteOutlined className="text-lg" />
                    </button>
                </td>

                {/* EQUIPO */}
                <td className="px-3 py-2 text-center">
                    {!esAjuste ? (
                        item.equipoId ? (
                            <div className="flex flex-col items-center gap-1">
                                <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-50 border border-green-200 rounded-lg text-xs text-green-700 font-medium max-w-[120px] truncate">
                                    {item.equipo?.serial ?? `#${item.equipoId}`}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => onDesvincularEquipo?.(item)}
                                    className="text-red-400 hover:text-red-600 text-xs underline"
                                >
                                    Desvincular
                                </button>
                            </div>
                        ) : (
                            <div className="flex flex-col items-center gap-1">
                                <button
                                    type="button"
                                    onClick={() => onAbrirCrearEquipo?.(item)}
                                    className="inline-flex items-center gap-1 px-2 py-1 border border-dashed border-cyan-300 text-cyan-600 rounded-lg text-xs hover:bg-cyan-50 transition whitespace-nowrap"
                                >
                                    <PlusOutlined /> Crear
                                </button>
                                <button
                                    type="button"
                                    onClick={() => onAbrirSeleccionEquipo?.(item)}
                                    className="inline-flex items-center gap-1 px-2 py-1 border border-dashed border-emerald-300 text-emerald-600 rounded-lg text-xs hover:bg-emerald-50 transition whitespace-nowrap"
                                >
                                    <SearchOutlined /> Existente
                                </button>
                            </div>
                        )
                    ) : (
                        <span className="text-slate-300 text-xs">—</span>
                    )}
                </td>
            </tr>
        );
    };

    return (
        <>
            <div className="border border-cyan-200 rounded-2xl p-4 bg-white md:col-span-2">
                <div className="bg-cyan-50 px-4 py-3 border-b border-cyan-200">
                    <div className="flex justify-between items-center">
                        <div>
                            <h4 className="font-semibold text-cyan-800">{titulo}</h4>
                            {descripcion && <p className="text-sm text-cyan-600 mt-1">{descripcion}</p>}
                        </div>
                        <div className="flex items-center gap-4">
                            <span className="text-sm text-cyan-700 bg-white px-2 py-1 rounded-full border border-cyan-200">
                                {items.length} items
                            </span>
                            <span className="text-sm font-medium text-cyan-800">
                                Total: {formatearMontoFinal(calcularTotales(items as any).total, moneda, tasaCambio)}
                            </span>
                        </div>
                    </div>
                </div>
                <table className="w-full table-fixed text-sm">
                    <thead className="bg-cyan-50 text-slate-700 border-b border-cyan-200">
                        <tr>
                            <th className="px-4 py-3 text-left border-r border-cyan-200 w-[38%]">Nombre</th>
                            <th className="px-3 py-3 text-center border-r border-cyan-200 w-[7%]">Cant.</th>
                            <th className="px-3 py-3 text-center border-r border-cyan-200 w-[10%]">P.Unitario</th>
                            <th className="px-3 py-3 text-center border-r border-cyan-200 w-[8%]">% Margen</th>
                            <th className="px-3 py-3 text-center border-r border-cyan-200 w-[7%]">IVA</th>
                            <th className="px-3 py-3 text-center border-r border-cyan-200 w-[8%]">% Desc</th>
                            <th className="px-3 py-3 text-right border-r border-cyan-200 w-[10%]">Neto sin IVA</th>
                            <th className="px-3 py-3 text-right border-r border-cyan-200 w-[10%]">Total con IVA</th>
                            <th className="px-3 py-3 text-center w-[5%]"></th>
                            <th className="px-3 py-3 text-center border-l border-cyan-200 w-[10%]">Equipo</th>
                        </tr>
                    </thead>
                    <tbody>
                        {items.length === 0 ? (
                            <tr>
                                <td colSpan={10} className="text-center py-4 text-slate-400 border-b border-cyan-100">
                                    No hay productos o servicios en esta sección.
                                </td>
                            </tr>
                        ) : (
                            items.map((item, index) => renderFila(item, index))
                        )}
                    </tbody>
                </table>
            </div>

            {/* DETALLE REAL DE PRODUCTOS */}
            {productosConDetalle.length > 0 && (
                <div className="mt-4 border border-slate-200 rounded-2xl p-4 bg-slate-50">
                    <h4 className="text-sm font-semibold text-slate-700 mb-2">Detalle de productos de esta cotización</h4>
                    <ul className="space-y-2 text-sm text-slate-700">
                        {productosConDetalle.map((item, idx) => (
                            <li key={`${item.id}-${idx}`} className="border-b last:border-b-0 border-slate-200 pb-2 last:pb-0">
                                <p className="font-semibold">{item.nombre || "Producto sin nombre"}</p>
                                <p className="text-slate-600 whitespace-pre-wrap break-words [overflow-wrap:anywhere] mt-1 max-w-full">
                                    {item.descripcion}
                                </p>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </>
    );
};

export default TablaItemsCotizacion;