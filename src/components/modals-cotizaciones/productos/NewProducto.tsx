// src/components/modals-cotizaciones/productos/NewProducto.tsx
import React, { useRef, useState } from "react";
import {
    BarcodeOutlined,
    PercentageOutlined,
    InfoCircleOutlined,
    CloseCircleOutlined,
    CheckCircleOutlined,
    CloseOutlined,
} from "@ant-design/icons";
import { message, Tooltip } from "antd";
import { calcularPrecioTotal, calcularPorcGanancia, esCategoriaValida } from "../comun/utils";
import type { ProductoForm } from "../comun/types";
import { useApi } from "../comun/useApi";
import InputDecimal from "../comun/InputDecimal";
import { verificarTipoItem, useConfirmarTipoItem } from "../comun/verificarTipoItem";
import { useMonedaPrecios, FilaMonedaPrecios, formatearCLP } from "../comun/MonedaPrecios";
import { EconnetModal, econnetModalClases } from "../../econnet-ui/EconnetUI";

const MAX_DESCRIPCION_PRODUCTO = 150;

interface NewProductoModalProps {
    show: boolean;
    onClose: () => void;
    onSubmit: (datos: any) => void;
    formData: ProductoForm;
    onFormChange: (field: keyof ProductoForm, value: any) => void;
    categoriasDisponibles: string[];
    apiLoading: boolean;
}

// Modal para crear un nuevo producto
const NewProductoModal: React.FC<NewProductoModalProps> = ({
    show,
    onClose,
    onSubmit,
    formData,
    onFormChange,
    categoriasDisponibles,
    apiLoading,
}) => {
    const { fetchApi } = useApi();
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const [conIVA, setConIVA] = useState(false);

    // Precios en CLP o en USD con tasa (costo y venta). Se guarda siempre en CLP.
    const precios = useMonedaPrecios();

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);

    // Diálogo «¿Es un producto o un servicio?» (su contextHolder se renderiza abajo)
    const { confirmar: confirmarTipoItem, contextHolder: confirmarTipoHolder } = useConfirmarTipoItem();

    if (!show) return null;

    // ==========================
    // VALIDACIONES
    // ==========================
    const nombreInvalido = !formData.nombre?.trim();
    const precioInvalido = Number(formData.precio) <= 0;
    const precioVentaInvalido = Number(formData.precioTotal) <= 0;
    const categoriaInvalida = !esCategoriaValida(formData.categoria);

    const formInvalido =
        nombreInvalido || categoriaInvalida || precioInvalido || precioVentaInvalido;

    const motivoDeshabilitado = () => {
        if (nombreInvalido) return "El nombre del producto es obligatorio.";
        if (categoriaInvalida) return "Selecciona una categoría.";
        if (precioInvalido)
            return "El precio de costo debe ser mayor a 0.";
        if (precioVentaInvalido)
            return "El precio de venta debe ser mayor a 0.";
        if (apiLoading) return "Creando producto, por favor espere.";
        return "";
    };

    const handleRemoveImage = () => {
        onFormChange("imagenFile", null);

        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }
    };

    // ==========================
    // SUBMIT SEGURO
    // ==========================
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (isSubmitting) return;

        if (formInvalido) {
            setSubmitError(motivoDeshabilitado() || "Hay campos inválidos. Revisa la información ingresada.");
            return;
        }

        try {
            setIsSubmitting(true);
            setSubmitError(null);

            const nombreLimpio = formData.nombre.trim().replace(/\s+/g, " ");

            // 0️⃣ Producto ↔ servicio: bloqueo (categoría o nombre de servicio) o aviso a confirmar
            const revision = await verificarTipoItem("producto", nombreLimpio, formData.categoria);

            if (revision?.bloqueo) {
                setSubmitError(revision.bloqueo.mensaje);
                return;
            }

            let confirmarTipo = false;
            if (revision?.sospecha) {
                confirmarTipo = await confirmarTipoItem("producto", revision.sospecha.mensaje);
                if (!confirmarTipo) return;
            }

            // 1️⃣ Crear producto
            const nuevoProductoResp = await fetchApi("/productos-gestioo", {
                method: "POST",
                body: JSON.stringify({
                    nombre: nombreLimpio,
                    descripcion: formData.descripcion?.trim().slice(0, MAX_DESCRIPCION_PRODUCTO) || "",
                    precio: formData.precio,
                    porcGanancia: formData.porcGanancia,
                    precioTotal:
                        formData.precioTotal ||
                        calcularPrecioTotal(
                            conIVA ? formData.precio / 1.19 : formData.precio,
                            formData.porcGanancia
                        ),
                    categoria: formData.categoria,
                    stock: formData.stock,
                    serie: formData.serie,
                    conIVA: conIVA,
                    confirmarTipo,
                }),
                headers: { "Content-Type": "application/json" },
            });

            const nuevoProducto = nuevoProductoResp.data;

            // Recordar la tasa usada para sugerirla en el próximo producto en dólares.
            precios.recordarTasa();

            let imagenUrl = nuevoProducto.imagen;
            let publicId = nuevoProducto.publicId;

            // 2️⃣ Subir imagen si existe
            if (formData.imagenFile) {
                const form = new FormData();
                form.append("productoId", String(nuevoProducto.id));
                form.append("imagen", formData.imagenFile);

                const uploadResp = await fetchApi("/upload-imagenes/upload", {
                    method: "POST",
                    body: form,
                });

                imagenUrl = uploadResp?.imagen || imagenUrl;
                publicId = uploadResp?.publicId || publicId;
            }

            // 3️⃣ Enviar producto completo al padre
            onSubmit({
                ...nuevoProducto,
                imagen: imagenUrl,
                publicId,
            });
        } catch (error: any) {
            console.error("❌ Error al crear producto:", error);

            const status =
                error?.status ||
                error?.response?.status;

            const backendMessage =
                error?.data?.message ||
                error?.data?.error ||
                error?.response?.data?.message ||
                error?.response?.data?.error ||
                error?.message ||
                "Error al crear el producto. Intente nuevamente.";

            const mensajeFinal =
                status === 409
                    ? backendMessage || "Ya existe un producto activo con ese nombre."
                    : backendMessage;

            setSubmitError(mensajeFinal);

            if (status === 409) {
                message.warning({
                    content: mensajeFinal,
                    duration: 5,
                });
                return;
            }

            message.error({
                content: mensajeFinal,
                duration: 5,
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    // ==========================
    // HANDLERS NUMÉRICOS
    // ==========================
    const handlePrecioChange = (precio: number) => {
        onFormChange("precio", precio);
        const costoBase = conIVA ? precio / 1.19 : precio;
        onFormChange(
            "precioTotal",
            calcularPrecioTotal(costoBase, formData.porcGanancia)
        );
    };

    const handlePorcGananciaChange = (porcGanancia: number) => {
        onFormChange("porcGanancia", porcGanancia);
        const costoBase = conIVA ? formData.precio / 1.19 : formData.precio;
        onFormChange(
            "precioTotal",
            calcularPrecioTotal(costoBase, porcGanancia)
        );
    };

    const handlePrecioTotalChange = (precioTotal: number) => {
        onFormChange("precioTotal", precioTotal);
        const costoBase = conIVA ? formData.precio / 1.19 : formData.precio;
        onFormChange(
            "porcGanancia",
            calcularPorcGanancia(costoBase, precioTotal)
        );
    };

    // Cambio de tasa en USD: se mantienen los dólares y se recalculan costo y venta en CLP
    // (ambos escalan por igual, así que el margen no cambia).
    const handleTasaChange = (tasa: number | null) => {
        const nuevos = precios.cambiarTasa(
            tasa,
            Number(formData.precio) || 0,
            Number(formData.precioTotal) || 0
        );
        if (!nuevos) return;
        onFormChange("precio", nuevos.precio);
        onFormChange("precioTotal", nuevos.precioTotal);
    };

    const handleConIVAChange = (checked: boolean) => {
        setConIVA(checked);
        const costoBase = checked ? formData.precio / 1.19 : formData.precio;
        onFormChange(
            "precioTotal",
            calcularPrecioTotal(costoBase, formData.porcGanancia)
        );
    };

    // ==========================
    // RENDER
    // ==========================
    return (
        // Diseño ECONNET: mismo modal que el resto del grupo (components/econnet-ui)
        <EconnetModal
            show={show}
            onClose={onClose}
            icono={<BarcodeOutlined className="text-lg" />}
            titulo="Nuevo producto"
            subtitulo="Complete la información del producto"
            tamano="lg"
            onSubmit={handleSubmit}
            pie={
                <>
                    <button type="button" onClick={onClose} className={econnetModalClases.botonCancelar}>
                        <CloseCircleOutlined /> Cancelar
                    </button>

                    <button
                        type="submit"
                        disabled={apiLoading || isSubmitting || formInvalido}
                        title={motivoDeshabilitado()}
                        className={econnetModalClases.botonGuardar}
                    >
                        {apiLoading || isSubmitting ? (
                            <>
                                <svg className="h-4 w-4 animate-spin text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                                </svg>
                                Creando...
                            </>
                        ) : (
                            <>
                                <CheckCircleOutlined /> Crear producto
                            </>
                        )}
                    </button>
                </>
            }
        >
            {confirmarTipoHolder}
            {submitError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 flex items-start gap-2">
                    <InfoCircleOutlined className="mt-0.5 text-rose-500" />
                    <div>
                        <p className="font-semibold">No se pudo crear el producto</p>
                        <p>{submitError}</p>
                    </div>
                </div>
            )}
            {/* NOMBRE / CATEGORÍA */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                    <label className="block text-sm font-semibold text-slate-700">
                        Nombre del Producto *
                    </label>
                    <input
                        value={formData.nombre}
                        onChange={(e) => {
                            setSubmitError(null);
                            onFormChange("nombre", e.target.value);
                        }}
                        className={nombreInvalido ? econnetModalClases.campoError : econnetModalClases.campo}
                    />
                </div>

                <div>
                    <label className="block text-sm font-semibold text-slate-700">
                        Categoría *
                    </label>
                    <select
                        value={formData.categoria}
                        onChange={(e) =>
                            onFormChange("categoria", e.target.value)
                        }
                        className={categoriaInvalida ? econnetModalClases.campoError : econnetModalClases.campo}
                    >
                        <option value="">
                            Seleccionar categoría
                        </option>
                        {categoriasDisponibles.filter((c) => esCategoriaValida(c)).map((c) => (
                            <option key={c} value={c}>
                                {c}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {/* DESCRIPCIÓN */}
            <div>
                <label className="block text-sm font-semibold text-slate-700">
                    Descripción
                </label>
                <textarea
                    rows={3}
                    value={formData.descripcion ?? ""}
                    maxLength={MAX_DESCRIPCION_PRODUCTO}
                    onChange={(e) =>
                        onFormChange(
                            "descripcion",
                            e.target.value.slice(0, MAX_DESCRIPCION_PRODUCTO)
                        )
                    }
                    className="w-full border border-slate-300 rounded-xl px-4 py-3 text-sm resize-none"
                    placeholder="Descripción opcional del producto"
                />

                <div className="mt-1 text-right text-xs text-slate-400">
                    {(formData.descripcion?.length || 0)}/{MAX_DESCRIPCION_PRODUCTO}
                </div>
            </div>

            {/* PRECIOS */}
            <div className="rounded-2xl border border-cyan-200 bg-cyan-50/40 p-4 shadow-sm">
                <h3 className="mb-3 flex items-center gap-2 font-semibold text-slate-700">
                    <PercentageOutlined className="text-cyan-600" />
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
                        {/* Costo: en USD se escribe en dólares y se guarda usd × tasa en CLP */}
                        {precios.enUSD ? (
                            <InputDecimal
                                key="costo-usd"
                                value={precios.aUSD(formData.precio)}
                                onChange={(usd) => handlePrecioChange(precios.aCLP(usd))}
                                placeholder="Costo USD (ej. 45,50)"
                                className={`border rounded-xl px-3 py-2 ${conIVA ? "opacity-50 bg-gray-100 text-gray-400" : ""}`}
                            />
                        ) : (
                            <InputDecimal
                                key="costo-clp"
                                value={formData.precio}
                                onChange={(valor) => handlePrecioChange(valor ?? 0)}
                                placeholder="Costo (ej. 18.500,50)"
                                disabled={precios.moneda === "USD"}
                                className={`border rounded-xl px-3 py-2 disabled:bg-gray-100 ${conIVA ? "opacity-50 bg-gray-100 text-gray-400" : ""}`}
                            />
                        )}

                        {precios.enUSD && (
                            <div className="text-xs text-slate-500">
                                = ${formatearCLP(formData.precio)} CLP
                            </div>
                        )}

                        <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={conIVA}
                                onChange={(e) =>
                                    handleConIVAChange(
                                        e.target.checked
                                    )
                                }
                            />

                            Precio incluye IVA
                        </label>

                        <div className="text-xs font-semibold text-slate-600">
                            {conIVA
                                ? `Costo sin IVA: $${formatearCLP(formData.precio / 1.19)}`
                                : `Costo neto: $${formatearCLP(formData.precio)}`
                            }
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
                                {Number(formData.porcGanancia || 0).toLocaleString(
                                    "es-CL",
                                    {
                                        minimumFractionDigits: 0,
                                        maximumFractionDigits: 2,
                                    }
                                )}%
                            </span>

                            <div className="mt-1 text-emerald-600">
                                Ganancia: $
                                {formatearCLP(Math.max(
                                    0,
                                    Number(formData.precioTotal || 0) -
                                    (
                                        conIVA
                                            ? Number(formData.precio || 0) / 1.19
                                            : Number(formData.precio || 0)
                                    )
                                ))}
                            </div>
                        </div>
                    </div>


                    {/* PRECIO DE VENTA */}
                    <div className="flex flex-col gap-2">
                        {/* Venta: acepta decimales; en USD se escribe en dólares */}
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
                <label className="block text-sm font-semibold text-slate-700">
                    Imagen del Producto
                </label>
                <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) =>
                        onFormChange("imagenFile", e.target.files?.[0] || null)
                    }
                    className={econnetModalClases.campo}
                />
                {formData.imagenFile && (
                    <div className="mt-3 relative inline-block group">
                        <img
                            src={URL.createObjectURL(formData.imagenFile)}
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
        transition-all
        duration-200
        border border-slate-200
      "
                        >
                            <CloseOutlined className="text-sm" />
                        </button>
                    </div>
                )}
            </div>

            {apiLoading && (
                <p className="text-xs text-slate-500 text-center mt-2">
                    Creando producto, por favor espere…
                </p>
            )}
        </EconnetModal>
    );
};

export default NewProductoModal;
