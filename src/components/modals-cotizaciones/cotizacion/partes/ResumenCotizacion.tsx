// src/components/modals-cotizaciones/cotizacion/partes/ResumenCotizacion.tsx
// Resumen financiero + comentarios, compartido por «Nueva cotización» y «Editar cotización».
// Diseño: el de Nueva cotización. Calcula todo desde los ítems (misma fórmula que tenían los dos modales):
// costo de productos, ganancia y margen, servicios, venta bruta, descuentos, neto, IVA, total y su
// equivalente en CLP cuando la cotización está en USD.
import React from "react";
import { FileTextOutlined, InfoCircleOutlined } from "@ant-design/icons";
import type { CotizacionItemGestioo, MonedaCotizacion } from "../../comun/types";
import { ItemTipoGestioo } from "../../comun/types";
import { calcularTotales, formatearMontoFinal, redondearDecimal } from "../../comun/utils";

interface ResumenCotizacionProps {
    /** Todos los ítems de la cotización (todas las secciones) */
    items: CotizacionItemGestioo[];
    moneda: MonedaCotizacion;
    tasaCambio: number;
    comentarios: string | null | undefined;
    onComentarios: (texto: string) => void;
    className?: string;
}

const sumar = (
    items: CotizacionItemGestioo[],
    tipo: ItemTipoGestioo,
    valor: (item: CotizacionItemGestioo) => number
) =>
    items.reduce(
        (acc, item) => (item.tipo === tipo ? acc + valor(item) * Number(item.cantidad || 1) : acc),
        0
    );

const ResumenCotizacion: React.FC<ResumenCotizacionProps> = ({
    items,
    moneda,
    tasaCambio,
    comentarios,
    onComentarios,
    className = "",
}) => {
    const { subtotalBruto, descuentos, subtotal, iva, total } = calcularTotales(items as any);

    // Costo original total de productos (costo de compra × cantidad)
    const costoOriginalProductos = sumar(items, ItemTipoGestioo.PRODUCTO, (i) => Number(i.precioCosto || 0));
    // Precio de venta bruto solo de productos
    const ventaBrutaProductos = sumar(items, ItemTipoGestioo.PRODUCTO, (i) =>
        Number(i.precioOriginalCLP ?? i.precio ?? 0)
    );
    // Ganancia comercial antes de descuentos
    const gananciaBrutaProductos = Math.max(0, ventaBrutaProductos - costoOriginalProductos);
    // Servicios antes de descuentos
    const ventaBrutaServicios = sumar(items, ItemTipoGestioo.SERVICIO, (i) =>
        Number(i.precioOriginalCLP ?? i.precio ?? 0)
    );
    // Margen promedio ponderado
    const margenPromedio =
        ventaBrutaProductos > 0 ? (gananciaBrutaProductos / ventaBrutaProductos) * 100 : 0;

    return (
        <div className={`grid grid-cols-1 lg:grid-cols-2 gap-6 md:col-span-2 ${className}`}>

            {/* RESUMEN FINANCIERO */}
            <div className="bg-gradient-to-br from-white to-slate-50 rounded-2xl border border-slate-200 p-6 shadow-sm">
                <div className="flex items-center justify-between mb-6">
                    <h3 className="text-xl font-bold text-slate-800">
                        Resumen Financiero
                    </h3>

                    <div className="text-sm font-medium text-slate-600 bg-slate-100 px-3 py-1 rounded-lg">
                        {moneda === "USD"
                            ? "USD - Dólares"
                            : "CLP - Pesos Chilenos"
                        }
                    </div>
                </div>

                <div className="space-y-0">

                    {/* COSTO ORIGINAL */}
                    <div className="flex justify-between items-center py-3 border-b border-slate-100">
                        <div>
                            <div className="text-slate-700 font-medium">
                                Costo original de productos
                            </div>

                            <div className="text-xs text-slate-400 mt-0.5">
                                Costo de compra × cantidad
                            </div>
                        </div>

                        <div className="font-semibold text-slate-900 tabular-nums">
                            {formatearMontoFinal(
                                costoOriginalProductos,
                                moneda,
                                tasaCambio
                            )}
                        </div>
                    </div>


                    {/* GANANCIA */}
                    <div className="flex justify-between items-center py-3 border-b border-slate-100">
                        <div>
                            <div className="text-emerald-700 font-medium">
                                Ganancia comercial
                            </div>

                            <div className="text-xs text-slate-400 mt-0.5">
                                Margen promedio:{" "}
                                {redondearDecimal(
                                    margenPromedio,
                                    2
                                ).toLocaleString(
                                    "es-CL",
                                    {
                                        minimumFractionDigits: 0,
                                        maximumFractionDigits: 2,
                                    }
                                )}%
                            </div>
                        </div>

                        <div className="font-bold text-emerald-600 tabular-nums">
                            +{" "}
                            {formatearMontoFinal(
                                gananciaBrutaProductos,
                                moneda,
                                tasaCambio
                            )}
                        </div>
                    </div>


                    {/* SERVICIOS */}
                    {ventaBrutaServicios > 0 && (
                        <div className="flex justify-between items-center py-3 border-b border-slate-100">
                            <div>
                                <div className="text-slate-700 font-medium">
                                    Servicios
                                </div>

                                <div className="text-xs text-slate-400 mt-0.5">
                                    Valor bruto de servicios
                                </div>
                            </div>

                            <div className="font-semibold text-slate-900 tabular-nums">
                                {formatearMontoFinal(
                                    ventaBrutaServicios,
                                    moneda,
                                    tasaCambio
                                )}
                            </div>
                        </div>
                    )}


                    {/* PRECIO VENTA BRUTO */}
                    <div className="flex justify-between items-center py-3 border-b border-slate-200 bg-slate-50/70 px-3 -mx-3">
                        <div>
                            <div className="text-slate-800 font-semibold">
                                Precio de venta antes de descuentos
                            </div>

                            <div className="text-xs text-slate-400 mt-0.5">
                                Productos + servicios
                            </div>
                        </div>

                        <div className="font-bold text-slate-900 tabular-nums">
                            {formatearMontoFinal(
                                subtotalBruto,
                                moneda,
                                tasaCambio
                            )}
                        </div>
                    </div>


                    {/* DESCUENTOS */}
                    <div className="flex justify-between items-center py-3 border-b border-slate-100">
                        <div>
                            <div className="text-rose-600 font-medium">
                                Descuentos aplicados
                            </div>

                            <div className="text-xs text-slate-400 mt-0.5">
                                Descuentos comerciales de la cotización
                            </div>
                        </div>

                        <div className="font-bold text-rose-600 tabular-nums">
                            {descuentos > 0
                                ? `- ${formatearMontoFinal(
                                    descuentos,
                                    moneda,
                                    tasaCambio
                                )}`
                                : formatearMontoFinal(
                                    0,
                                    moneda,
                                    tasaCambio
                                )
                            }
                        </div>
                    </div>


                    {/* NETO */}
                    <div className="flex justify-between items-center py-3 border-b border-slate-100">
                        <div>
                            <div className="text-slate-700 font-medium">
                                Neto después de descuentos
                            </div>

                            <div className="text-xs text-slate-400 mt-0.5">
                                Base afecta antes de IVA
                            </div>
                        </div>

                        <div className="font-semibold text-slate-900 tabular-nums">
                            {formatearMontoFinal(
                                subtotal,
                                moneda,
                                tasaCambio
                            )}
                        </div>
                    </div>


                    {/* IVA */}
                    {iva > 0 && (
                        <div className="flex justify-between items-center py-3 border-b border-slate-100">
                            <div>
                                <div className="text-slate-700 font-medium">
                                    IVA (19%)
                                </div>

                                <div className="text-xs text-slate-400 mt-0.5">
                                    Impuesto agregado al neto
                                </div>
                            </div>

                            <div className="font-semibold text-slate-900 tabular-nums">
                                +{" "}
                                {formatearMontoFinal(
                                    iva,
                                    moneda,
                                    tasaCambio
                                )}
                            </div>
                        </div>
                    )}


                    {/* TOTAL FINAL */}
                    <div className="flex justify-between items-center pt-5 mt-1 border-t-2 border-slate-300">
                        <div>
                            <div className="text-lg font-bold text-slate-900">
                                TOTAL FINAL
                            </div>

                            <div className="text-xs text-slate-500 mt-1">
                                Total a cobrar al cliente
                            </div>
                        </div>

                        <div className="text-2xl font-bold text-blue-700 tabular-nums">
                            {formatearMontoFinal(
                                total,
                                moneda,
                                tasaCambio
                            )}
                        </div>
                    </div>


                    {/* EQUIVALENTE CLP */}
                    {moneda === "USD" && (
                        <div className="mt-4 pt-4 border-t border-slate-200 flex justify-between text-sm">
                            <span className="text-slate-500">
                                Equivalente en CLP
                            </span>

                            <span className="font-semibold text-slate-700 tabular-nums">
                                {/* `total` ya está en CLP: no se multiplica por la tasa */}
                                {formatearMontoFinal(
                                    total,
                                    "CLP",
                                    1
                                )}
                            </span>
                        </div>
                    )}

                </div>

            </div>

            {/* COMENTARIOS */}
            <div className="bg-gradient-to-br from-white to-slate-50 rounded-2xl border border-slate-200 p-6 shadow-sm">
                <div className="flex items-center gap-3 mb-6">
                    <div className="p-2.5 rounded-lg bg-slate-100 text-slate-700">
                        <FileTextOutlined className="text-lg" />
                    </div>

                    <h3 className="text-xl font-bold text-slate-800">
                        Comentarios y Notas
                    </h3>
                </div>

                <textarea
                    value={comentarios ?? ""}
                    onChange={(e) => onComentarios(e.target.value)}
                    className="
        w-full
        h-48
        border-2
        border-slate-200
        rounded-xl
        px-4
        py-3
        text-base
        focus:outline-none
        focus:border-cyan-500
        focus:ring-2
        focus:ring-cyan-200
        transition-all
        resize-none
        bg-white
        "
                    placeholder="Agregue comentarios, notas o instrucciones especiales para esta cotización..."
                />

                <div className="mt-4 text-sm text-slate-500">
                    <InfoCircleOutlined className="mr-2" />
                    Estos comentarios serán visibles en el documento PDF generado
                </div>
            </div>
        </div>
    );
};

export default ResumenCotizacion;