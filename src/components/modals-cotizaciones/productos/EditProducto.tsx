// src/components/modals-cotizaciones/productos/EditProducto.tsx
import React, { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import {
    EditOutlined,
    CloseCircleOutlined,
    CheckCircleOutlined,
    PercentageOutlined,
    InfoCircleOutlined,
} from "@ant-design/icons";
import { calcularPrecioTotal, calcularPorcGanancia, esCategoriaValida } from "../comun/utils";
import { useApi } from "../comun/useApi";
import InputDecimal from "../comun/InputDecimal";
import { useMonedaPrecios, FilaMonedaPrecios, formatearCLP } from "../comun/MonedaPrecios";

import {
    Tooltip,
} from "antd";

const MAX_DESCRIPCION_PRODUCTO = 150;

// Los montos usan InputDecimal (acepta decimales en formato chileno).

//  Props del modal de edición de producto
interface EditProductoModalProps {
    show: boolean;
    producto: any;
    onClose: () => void;
    onSave: (productoData: any) => void;
    onBackToSelector: () => void;
    categoriasDisponibles?: string[];
    apiLoading: boolean;
    onUpdateRealTime?: (itemActualizado: any) => void;
}

interface FormDataState {
    nombre: string;
    descripcion: string;
    precio: number;
    porcGanancia: number;
    precioTotal: number;
    categoria: string;
    stock: number;
    codigo: string;
    imagen: string | null;
    imagenFile: File | null;
}

// Modal para editar un producto existente
const EditProductoModal: React.FC<EditProductoModalProps> = ({
    show,
    producto,
    onClose,
    onSave,
    apiLoading,
    onUpdateRealTime,
    categoriasDisponibles,
}) => {

    const [formData, setFormData] = React.useState<FormDataState>({
        nombre: "",
        descripcion: "",
        precio: 0,
        porcGanancia: 0,
        precioTotal: 0,
        categoria: "",
        stock: 0,
        codigo: "",
        imagen: null,
        imagenFile: null,
    });

    const { fetchApi } = useApi(); // hook estable

    // Precios en CLP o en USD con tasa (costo y venta). Se guarda siempre en CLP.
    const precios = useMonedaPrecios();

    // UN SOLO useEffect
    useEffect(() => {
        if (!show || !producto) {
            return;
        }

        // Al abrir, los precios se muestran en CLP.
        precios.cambiarMoneda("CLP");

        const precioCosto =
            Number(
                producto.precioCosto ??
                producto.precio ??
                0
            );

        const porcentaje =
            Number(
                producto.porcGanancia ??
                0
            );

        /*
         * Se conserva el precio de venta previamente guardado.
         * Solo se recalcula cuando no existe.
         */
        const precioVenta =
            Number(
                producto.precioOriginalCLP ??
                producto.precioTotal ??
                0
            ) ||
            calcularPrecioTotal(
                precioCosto,
                porcentaje
            );

        setFormData({
            nombre:
                producto.nombre || "",

            descripcion:
                producto.descripcion || "",

            precio:
                precioCosto,

            porcGanancia:
                porcentaje,

            precioTotal:
                precioVenta,

            categoria:
                esCategoriaValida(producto.categoria) ? producto.categoria : "",

            stock:
                producto.stock || 0,

            codigo:
                producto.codigo ||
                producto.sku ||
                "",

            imagen:
                producto.imagen ?? null,

            imagenFile:
                null,
        });
    }, [
        show,
        producto,
    ]);

    // ======================================================
    // VALIDACIONES
    // ======================================================
    const nombreInvalido = !formData.nombre.trim();
    const precioInvalido = formData.precio <= 0;
    const precioVentaInvalido = formData.precioTotal <= 0;
    const opcionesCategoria = (categoriasDisponibles ?? []).filter((c) => esCategoriaValida(c));
    const pideCategoria = opcionesCategoria.length > 0;
    const categoriaInvalida = pideCategoria && !esCategoriaValida(formData.categoria);

    const fileInputRef = useRef<HTMLInputElement | null>(null);

    if (!show || !producto) return null;

    const tieneErrores =
        nombreInvalido || categoriaInvalida || precioInvalido || precioVentaInvalido;

    // ======================================================
    // SINCRONIZACIÓN TIEMPO REAL
    // ======================================================
    /**
 * Sincroniza inmediatamente el producto utilizando
 * el estado nuevo, no el estado anterior de React.
 */
    const updateRealTimeGeneral = (
        data: FormDataState
    ) => {
        if (!onUpdateRealTime) {
            return;
        }

        onUpdateRealTime({
            id:
                producto.id,

            nombre:
                data.nombre,

            descripcion:
                data.descripcion,

            precioCosto:
                data.precio,

            porcGanancia:
                data.porcGanancia,

            precioOriginalCLP:
                data.precioTotal,

            precio:
                data.precioTotal,

            imagen:
                data.imagen,

            categoria:
                data.categoria,

            stock:
                data.stock,

            codigo:
                data.codigo,
        });
    };

    const handleRemoveImage = () => {
        setFormData((prev) => ({
            ...prev,
            imagen: null,
            imagenFile: null,
        }));

        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }
    };

    // ======================================================
    // SUBMIT SEGURO
    // ======================================================
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (nombreInvalido) {
            alert("El nombre del producto es obligatorio.");
            return;
        }

        if (categoriaInvalida) {
            alert("Selecciona una categoría.");
            return;
        }

        if (precioInvalido) {
            alert("El precio de costo debe ser mayor a 0.");
            return;
        }

        if (precioVentaInvalido) {
            alert("El precio de venta debe ser mayor a 0.");
            return;
        }

        let imagenUrl = formData.imagen;
        let publicId = producto.publicId;

        if (formData.imagenFile) {
            const form = new FormData();
            form.append("productoId", String(producto.id));
            form.append("imagen", formData.imagenFile);

            const uploadResp = await fetchApi("/upload-imagenes/upload", {
                method: "POST",
                body: form,
            });

            imagenUrl = uploadResp?.producto?.imagen || imagenUrl;
            publicId = uploadResp?.producto?.publicId || publicId;
        }

        // Recordar la tasa usada para sugerirla en el próximo producto en dólares.
        precios.recordarTasa();

        onSave({
            id:
                producto.id,

            nombre:
                formData.nombre,

            descripcion:
                formData.descripcion
                    ?.trim()
                    .slice(
                        0,
                        MAX_DESCRIPCION_PRODUCTO
                    ) || "",

            /*
             * Costo del producto.
             */
            precioCosto:
                formData.precio,

            /*
             * Porcentaje calculado o escrito.
             */
            porcGanancia:
                formData.porcGanancia,

            /*
             * Precio final calculado o modificado manualmente.
             * El backend ahora recibe este campo.
             */
            precioTotal:
                formData.precioTotal,

            /*
             * Mantener compatibilidad con los objetos
             * utilizados dentro de las cotizaciones.
             */
            precioOriginalCLP:
                formData.precioTotal,

            categoria:
                formData.categoria,

            stock:
                formData.stock,

            serie:
                formData.codigo,

            imagen:
                imagenUrl,

            publicId,
        });
    };

    // ======================================================
    // HANDLERS NUMÉRICOS
    // ======================================================
    const handlePrecioChange = (
        precio: number
    ) => {
        const nuevo: FormDataState = {
            ...formData,
            precio,
            precioTotal:
                calcularPrecioTotal(
                    precio,
                    formData.porcGanancia
                ),
        };

        setFormData(nuevo);

        /*
         * Enviar directamente el estado actualizado.
         */
        updateRealTimeGeneral(nuevo);
    };

    const handlePorcGananciaChange = (
        porcGanancia: number
    ) => {
        const nuevo: FormDataState = {
            ...formData,
            porcGanancia,
            precioTotal:
                calcularPrecioTotal(
                    formData.precio,
                    porcGanancia
                ),
        };

        setFormData(nuevo);
        updateRealTimeGeneral(nuevo);
    };

    // Cambio de tasa en USD: se mantienen los dólares y se recalculan costo y venta en CLP
    // (ambos escalan por igual, así que el margen no cambia).
    const handleTasaChange = (tasa: number | null) => {
        const nuevos = precios.cambiarTasa(tasa, formData.precio, formData.precioTotal);
        if (!nuevos) return;

        const nuevo: FormDataState = {
            ...formData,
            precio: nuevos.precio,
            precioTotal: nuevos.precioTotal,
        };

        setFormData(nuevo);
        updateRealTimeGeneral(nuevo);
    };

    const handlePrecioTotalChange = (
        precioTotal: number
    ) => {
        const nuevo: FormDataState = {
            ...formData,
            precioTotal,
            porcGanancia:
                calcularPorcGanancia(
                    formData.precio,
                    precioTotal
                ),
        };

        setFormData(nuevo);
        updateRealTimeGeneral(nuevo);
    };

    // ======================================================
    // RENDER
    // ======================================================
    return (
        <div className="fixed inset-0 bg-black/40 flex items-start justify-center z-[10000] p-4 overflow-y-auto">
            <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl relative my-8"
            >
                {/* HEADER */}
                <div className="p-6 border-b border-slate-200 bg-gradient-to-r from-cyan-50 to-blue-50 rounded-t-2xl">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-cyan-500 rounded-xl text-white">
                            <EditOutlined className="text-lg" />
                        </div>
                        <div>
                            <h2 className="text-xl font-bold text-slate-800">
                                Editar Producto
                            </h2>
                            <p className="text-slate-600 text-sm mt-1">
                                Actualiza la información del producto
                            </p>
                        </div>
                    </div>
                </div>

                <button
                    onClick={onClose}
                    className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 text-xl p-2 hover:bg-slate-100 rounded-lg"
                >
                    ✕
                </button>

                {/* FORM */}
                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    {/* NOMBRE */}
                    <div>
                        <label className="block text-sm font-semibold text-slate-700">
                            Nombre *
                        </label>
                        <input
                            value={formData.nombre}
                            onChange={(e) =>
                                setFormData((p) => ({
                                    ...p,
                                    nombre: e.target.value,
                                }))
                            }
                            className={`w-full border rounded-xl px-4 py-3 text-sm
                                ${nombreInvalido
                                    ? "border-rose-400"
                                    : "border-slate-300"
                                }`}
                        />
                        {nombreInvalido && (
                            <p className="text-xs text-rose-600 mt-1">
                                El nombre es obligatorio
                            </p>
                        )}
                    </div>

                    {/* CATEGORÍA (solo si la pantalla entrega la lista) */}
                    {pideCategoria && (
                        <div>
                            <label className="block text-sm font-semibold text-slate-700">
                                Categoría *
                            </label>
                            <select
                                value={formData.categoria}
                                onChange={(e) =>
                                    setFormData((p) => ({
                                        ...p,
                                        categoria: e.target.value,
                                    }))
                                }
                                className={`w-full border rounded-xl px-4 py-3 text-sm bg-white ${categoriaInvalida ? "border-rose-400" : "border-slate-300"}`}
                            >
                                <option value="">Seleccionar categoría</option>
                                {esCategoriaValida(formData.categoria) &&
                                    !opcionesCategoria.includes(formData.categoria) && (
                                        <option value={formData.categoria}>{formData.categoria}</option>
                                    )}
                                {opcionesCategoria.map((c) => (
                                    <option key={c} value={c}>
                                        {c}
                                    </option>
                                ))}
                            </select>
                            {categoriaInvalida && (
                                <p className="text-xs text-rose-600 mt-1">
                                    Selecciona una categoría
                                </p>
                            )}
                        </div>
                    )}

                    {/* DESCRIPCIÓN */}
                    <div>
                        <label className="block text-sm font-semibold text-slate-700">
                            Descripción
                        </label>
                        <textarea
                            value={formData.descripcion ?? ""}
                            maxLength={MAX_DESCRIPCION_PRODUCTO}
                            onChange={(e) =>
                                setFormData((p) => ({
                                    ...p,
                                    descripcion: e.target.value.slice(0, MAX_DESCRIPCION_PRODUCTO),
                                }))
                            }
                            rows={3}
                            className="w-full border border-slate-300 rounded-xl px-4 py-3 text-sm resize-none"
                            placeholder="Descripción opcional del producto"
                        />

                        <div className="mt-1 text-right text-xs text-slate-400">
                            {(formData.descripcion?.length || 0)}/{MAX_DESCRIPCION_PRODUCTO}
                        </div>
                    </div>

                    {/* PRECIOS */}
                    <div className="bg-cyan-50 border border-cyan-200 rounded-xl p-4">
                        <h3 className="text-sm font-semibold text-slate-800 mb-3 flex items-center gap-2">
                            <PercentageOutlined />
                            Cálculo de precios
                        </h3>

                        <Tooltip
                            placement="bottomLeft"

                            getPopupContainer={(triggerNode) =>
                                triggerNode.parentElement ??
                                document.body
                            }

                            title={
                                <div className="max-w-[320px] text-xs leading-relaxed">

                                    <div className="font-semibold">
                                        ¿Cómo se calcula el margen?
                                    </div>

                                    <div className="mt-1">
                                        El margen corresponde al porcentaje de ganancia
                                        contenido dentro del precio final de venta.
                                    </div>

                                    <div className="mt-2">
                                        <span className="font-semibold">
                                            Precio de venta =
                                        </span>

                                        {" "}

                                        Costo ÷ (1 - Margen / 100)
                                    </div>

                                    <div className="mt-2">
                                        <span className="font-semibold">
                                            Ganancia =
                                        </span>

                                        {" "}

                                        Precio de venta - Costo
                                    </div>

                                    <div className="mt-2 text-slate-300">
                                        Ejemplo: con un costo de $100.000 y un margen
                                        de 30%, el precio de venta es aproximadamente
                                        $142.857 y la ganancia es $42.857.
                                    </div>

                                    <div className="mt-2 text-amber-200">
                                        Margen no es lo mismo que sumar un 30% al costo.
                                        Si se sumara 30% al costo, el precio sería
                                        $130.000, pero el margen real sería menor.
                                    </div>

                                </div>
                            }
                        >
                            <span
                                role="button"
                                tabIndex={0}
                                className="
            inline-flex
            cursor-help
            items-center
            gap-1
            text-xs
            font-medium
            text-cyan-700
            transition
            hover:text-cyan-900
        "
                            >
                                <InfoCircleOutlined />

                                ¿Cómo se calcula el margen?
                            </span>
                        </Tooltip>

                        <FilaMonedaPrecios
                            moneda={precios.moneda}
                            onMoneda={precios.cambiarMoneda}
                            tasa={precios.tasa}
                            onTasa={handleTasaChange}
                        />

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

                            {/* COSTO */}
                            <div className="flex flex-col gap-2">
                                {/* Acepta decimales: «18.500,50» o «18500,5». En USD se escribe en dólares. */}
                                {precios.enUSD ? (
                                    <InputDecimal
                                        key="costo-usd"
                                        value={precios.aUSD(formData.precio)}
                                        onChange={(usd) => handlePrecioChange(precios.aCLP(usd))}
                                        placeholder="Costo USD (ej. 45,50)"
                                        className="border rounded-xl px-3 py-2"
                                    />
                                ) : (
                                    <InputDecimal
                                        key="costo-clp"
                                        value={formData.precio}
                                        onChange={(valor) => handlePrecioChange(valor ?? 0)}
                                        placeholder="Costo (ej. 18.500,50)"
                                        disabled={precios.moneda === "USD"}
                                        className="border rounded-xl px-3 py-2 disabled:bg-gray-100"
                                    />
                                )}

                                {precios.enUSD && (
                                    <div className="text-xs text-slate-500">
                                        = ${formatearCLP(formData.precio)} CLP
                                    </div>
                                )}

                                <div className="text-xs font-semibold text-slate-600">
                                    Costo neto:{" "}
                                    <span className="text-slate-700">
                                        ${formatearCLP(formData.precio)}
                                    </span>
                                </div>
                            </div>


                            {/* MARGEN */}
                            <div className="flex flex-col gap-2">
                                <input
                                    type="number"
                                    min={0}
                                    max={99.99}
                                    step={0.01}
                                    inputMode="decimal"
                                    value={
                                        formData.porcGanancia === 0
                                            ? ""
                                            : formData.porcGanancia
                                    }
                                    onChange={(e) => {
                                        const value =
                                            e.currentTarget.valueAsNumber;

                                        const margen =
                                            Number.isNaN(value)
                                                ? 0
                                                : Math.min(
                                                    99.99,
                                                    Math.max(0, value)
                                                );

                                        handlePorcGananciaChange(
                                            margen
                                        );
                                    }}
                                    placeholder="% Margen"
                                    className="border rounded-xl px-3 py-2"
                                />

                                <div className="text-xs font-semibold text-slate-600">
                                    Margen aplicado:{" "}
                                    <span className="text-cyan-700">
                                        {Number(
                                            formData.porcGanancia || 0
                                        ).toLocaleString("es-CL", {
                                            minimumFractionDigits: 0,
                                            maximumFractionDigits: 2,
                                        })}%
                                    </span>

                                    <div className="mt-1 text-emerald-600">
                                        Ganancia: $
                                        {formatearCLP(Math.max(
                                            0,
                                            Number(formData.precioTotal || 0) -
                                            Number(formData.precio || 0)
                                        ))}
                                    </div>
                                </div>
                            </div>


                            {/* PRECIO DE VENTA */}
                            <div className="flex flex-col gap-2">
                                {/* Acepta decimales; muestra el precio con sus decimales (ej. 6.122,46) */}
                                {precios.enUSD ? (
                                    <InputDecimal
                                        key="venta-usd"
                                        value={precios.aUSD(formData.precioTotal)}
                                        onChange={(usd) => handlePrecioTotalChange(precios.aCLP(usd))}
                                        placeholder="Precio venta USD"
                                        className="border rounded-xl px-3 py-2 font-semibold text-emerald-700"
                                    />
                                ) : (
                                    <InputDecimal
                                        key="venta-clp"
                                        value={formData.precioTotal}
                                        onChange={(valor) => handlePrecioTotalChange(valor ?? 0)}
                                        placeholder="Precio venta"
                                        disabled={precios.moneda === "USD"}
                                        className="border rounded-xl px-3 py-2 font-semibold text-emerald-700 disabled:bg-gray-100"
                                    />
                                )}

                                {precios.enUSD && (
                                    <div className="text-xs text-slate-500">
                                        = ${formatearCLP(formData.precioTotal)} CLP
                                    </div>
                                )}

                                <div className="text-xs font-semibold text-slate-600">
                                    Precio final:{" "}
                                    <span className="text-emerald-700">
                                        ${formatearCLP(formData.precioTotal)}
                                    </span>
                                </div>
                            </div>

                        </div>

                        {(precioInvalido || precioVentaInvalido) && (
                            <div className="mt-3 text-xs text-amber-700 flex items-center gap-2">
                                <InfoCircleOutlined />
                                Revisa los valores de costo y precio de venta.
                            </div>
                        )}
                    </div>

                    {/* IMAGEN */}
                    <div>
                        <label className="block text-sm font-semibold text-slate-700 mb-2">
                            Imagen del Producto
                        </label>

                        {/* Input */}
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            onChange={(e) =>
                                setFormData((prev) => ({
                                    ...prev,
                                    imagenFile: e.target.files?.[0] || null,
                                }))
                            }
                            className="w-full border border-slate-300 rounded-xl px-4 py-3 text-sm"
                        />

                        {/* Preview */}
                        {(formData.imagenFile || formData.imagen) && (
                            <div className="mt-3 relative inline-block group">
                                <img
                                    src={
                                        formData.imagenFile
                                            ? URL.createObjectURL(formData.imagenFile)
                                            : formData.imagen!
                                    }
                                    alt="preview"
                                    className="w-32 h-32 object-cover rounded-xl border shadow-sm"
                                />

                                <button
                                    type="button"
                                    onClick={handleRemoveImage}
                                    className="
          absolute -top-2 -right-2
          bg-white
          text-slate-600
          hover:text-red-600
          hover:bg-red-50
          rounded-full
          w-7 h-7
          flex items-center justify-center
          shadow-md
          transition
          border border-slate-200
        "
                                >
                                    ✕
                                </button>
                            </div>
                        )}
                    </div>

                    {/* BOTONES */}
                    <div className="flex gap-3 pt-4 border-t border-slate-200">
                        <button
                            type="button"
                            onClick={onClose}
                            className="flex-1 px-4 py-3 rounded-xl bg-white border border-slate-300"
                        >
                            <CloseCircleOutlined /> Cancelar
                        </button>

                        <button
                            type="submit"
                            disabled={apiLoading || tieneErrores}
                            title={
                                nombreInvalido
                                    ? "Nombre obligatorio"
                                    : categoriaInvalida
                                        ? "Categoría obligatoria"
                                        : precioInvalido
                                            ? "Costo inválido"
                                            : precioVentaInvalido
                                                ? "Precio de venta inválido"
                                                : ""
                            }
                            className="flex-1 px-4 py-3 rounded-xl text-white bg-gradient-to-r from-cyan-600 to-blue-600 disabled:opacity-50"
                        >
                            <CheckCircleOutlined />
                            {apiLoading ? "Guardando..." : "Guardar Cambios"}
                        </button>
                    </div>
                </form>
            </motion.div>
        </div>
    );
};

export default EditProductoModal;
