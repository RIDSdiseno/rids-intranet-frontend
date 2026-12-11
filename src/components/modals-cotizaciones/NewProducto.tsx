// src/components/modals-cotizaciones/NewProducto.tsx
import React, { useRef, useState } from "react";
import { motion } from "framer-motion";
import {
    BarcodeOutlined,
    PercentageOutlined,
    InfoCircleOutlined,
    CloseCircleOutlined,
    CheckCircleOutlined,
    CloseOutlined,
} from "@ant-design/icons";
import { message, Tooltip } from "antd";
import { calcularPrecioTotal, calcularPorcGanancia } from "./utils";
import type { ProductoForm } from "./types";
import { useApi } from "./UseApi";
import InputDecimal from "./InputDecimal";

const MAX_DESCRIPCION_PRODUCTO = 150;

// Última tasa USD → CLP usada al crear un producto con costo en dólares (sugerencia para el siguiente).
const CLAVE_ULTIMA_TASA_USD = "producto-ultima-tasa-usd";

const formatearNumeroCLPInput = (valor: number | string | null | undefined) => {
    const numero = Number(valor) || 0;

    if (numero <= 0) {
        return "";
    }

    return Math.round(numero).toLocaleString("es-CL");
};

const parsearNumeroCLPInput = (valor: string) => {
    const limpio = valor
        .replace(/\./g, "")
        .replace(/[^\d]/g, "");

    return Number(limpio) || 0;
};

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

    // Costo en dólares: se convierte a CLP con la tasa que escribe el usuario.
    // En la base se sigue guardando en CLP (sin cambios de esquema).
    const [monedaCosto, setMonedaCosto] = useState<"CLP" | "USD">("CLP");
    const [costoUSD, setCostoUSD] = useState<number | null>(null);
    const [tasaUSD, setTasaUSD] = useState<number | null>(() => {
        try {
            const v = Number(localStorage.getItem(CLAVE_ULTIMA_TASA_USD));
            return Number.isFinite(v) && v >= 1 ? v : null;
        } catch {
            return null;
        }
    });

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);

    if (!show) return null;

    // ==========================
    // VALIDACIONES
    // ==========================
    const nombreInvalido = !formData.nombre?.trim();
    const precioInvalido = Number(formData.precio) <= 0;
    const precioVentaInvalido = Number(formData.precioTotal) <= 0;

    const formInvalido =
        nombreInvalido || precioInvalido || precioVentaInvalido;

    const motivoDeshabilitado = () => {
        if (nombreInvalido) return "El nombre del producto es obligatorio.";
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
                }),
                headers: { "Content-Type": "application/json" },
            });

            const nuevoProducto = nuevoProductoResp.data;

            // Recordar la tasa usada para sugerirla en el próximo producto en dólares.
            if (monedaCosto === "USD" && tasaUSD && tasaUSD >= 1) {
                try {
                    localStorage.setItem(CLAVE_ULTIMA_TASA_USD, String(tasaUSD));
                } catch {
                    // sin almacenamiento: no pasa nada
                }
            }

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

    // Costo USD × tasa → costo CLP (2 decimales). Sin costo o sin tasa válida, el costo queda en 0.
    const actualizarCostoUSD = (usd: number | null, tasa: number | null) => {
        const tasaValida = tasa !== null && tasa >= 1 ? tasa : null;
        setCostoUSD(usd);
        setTasaUSD(tasa);
        handlePrecioChange(
            usd && tasaValida ? Math.round(usd * tasaValida * 100) / 100 : 0
        );
    };

    const cambiarMonedaCosto = (moneda: "CLP" | "USD") => {
        setMonedaCosto(moneda);

        if (moneda === "USD") {
            // Si ya había un costo en CLP y hay tasa, se propone su equivalente en USD.
            const usd =
                tasaUSD && Number(formData.precio) > 0
                    ? Math.round((Number(formData.precio) / tasaUSD) * 100) / 100
                    : null;
            actualizarCostoUSD(usd, tasaUSD);
        }
        // Al volver a CLP se mantiene el costo en pesos ya calculado.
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
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[200] p-4">
            <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl relative max-h-[90vh] overflow-y-auto"
            >
                {/* HEADER */}
                <div className="p-6 border-b border-slate-200 bg-gradient-to-r from-purple-50 to-pink-50 rounded-t-2xl">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-purple-500 rounded-xl text-white">
                            <BarcodeOutlined className="text-lg" />
                        </div>
                        <div>
                            <h2 className="text-xl font-bold text-slate-800">
                                Crear Nuevo Producto
                            </h2>
                            <p className="text-slate-600 text-sm mt-1">
                                Complete la información del producto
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
                                className={`w-full border rounded-xl px-4 py-3 text-sm
                                    ${nombreInvalido
                                        ? "border-rose-400"
                                        : "border-slate-300"
                                    }`}
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-semibold text-slate-700">
                                Categoría
                            </label>
                            <select
                                value={formData.categoria}
                                onChange={(e) =>
                                    onFormChange("categoria", e.target.value)
                                }
                                className="w-full border border-slate-300 rounded-xl px-4 py-3 text-sm bg-white"
                            >
                                <option value="">
                                    Seleccionar categoría
                                </option>
                                {categoriasDisponibles.map((c) => (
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

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

                            {/* COSTO */}
                            <div className="flex flex-col gap-2">
                                {/* Moneda del costo: USD se convierte a CLP con la tasa (se guarda en CLP) */}
                                <div className="flex gap-2">
                                    <select
                                        value={monedaCosto}
                                        onChange={(e) => cambiarMonedaCosto(e.target.value as "CLP" | "USD")}
                                        className="border rounded-xl px-2 py-2 text-sm bg-white"
                                        title="Moneda del costo"
                                    >
                                        <option value="CLP">CLP</option>
                                        <option value="USD">USD</option>
                                    </select>

                                    {monedaCosto === "CLP" ? (
                                        <InputDecimal
                                            value={formData.precio}
                                            onChange={(valor) => handlePrecioChange(valor ?? 0)}
                                            placeholder="Costo (ej. 18.500,50)"
                                            className={`flex-1 min-w-0 border rounded-xl px-3 py-2 ${conIVA ? "opacity-50 bg-gray-100 text-gray-400" : ""}`}
                                        />
                                    ) : (
                                        <InputDecimal
                                            value={costoUSD}
                                            onChange={(usd) => actualizarCostoUSD(usd, tasaUSD)}
                                            placeholder="Costo USD (ej. 45,50)"
                                            className={`flex-1 min-w-0 border rounded-xl px-3 py-2 ${conIVA ? "opacity-50 bg-gray-100 text-gray-400" : ""}`}
                                        />
                                    )}
                                </div>

                                {monedaCosto === "USD" && (
                                    <>
                                        <div className="flex items-center gap-2 text-sm text-slate-600">
                                            <span className="shrink-0">1 USD =</span>
                                            <InputDecimal
                                                value={tasaUSD}
                                                miles={false}
                                                onChange={(tasa) => actualizarCostoUSD(costoUSD, tasa)}
                                                placeholder="Ej: 950,25"
                                                className="w-28 border rounded-xl px-3 py-1.5"
                                            />
                                            <span>CLP</span>
                                        </div>
                                        <div className="text-xs font-semibold text-slate-600">
                                            {Number(formData.precio) > 0
                                                ? `→ Costo en CLP: $${Number(formData.precio).toLocaleString("es-CL", { maximumFractionDigits: 2 })} (se guarda en pesos)`
                                                : "Ingresa el costo en USD y la tasa del dólar."}
                                        </div>
                                    </>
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
                                        ? `Costo sin IVA: $${(
                                            formData.precio / 1.19
                                        ).toLocaleString("es-CL", {
                                            minimumFractionDigits: 0,
                                            maximumFractionDigits: 2,
                                        })}`
                                        : `Costo neto: $${(
                                            formData.precio || 0
                                        ).toLocaleString("es-CL", {
                                            minimumFractionDigits: 0,
                                            maximumFractionDigits: 2,
                                        })}`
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
                                        {Math.max(
                                            0,
                                            Number(formData.precioTotal || 0) -
                                            (
                                                conIVA
                                                    ? Number(formData.precio || 0) / 1.19
                                                    : Number(formData.precio || 0)
                                            )
                                        ).toLocaleString("es-CL", {
                                            minimumFractionDigits: 0,
                                            maximumFractionDigits: 2,
                                        })}
                                    </div>
                                </div>
                            </div>


                            {/* PRECIO DE VENTA */}
                            <div className="flex flex-col gap-2">
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    value={formatearNumeroCLPInput(
                                        formData.precioTotal
                                    )}
                                    onChange={(e) => {
                                        const value =
                                            parsearNumeroCLPInput(
                                                e.target.value
                                            );

                                        handlePrecioTotalChange(
                                            value
                                        );
                                    }}
                                    placeholder="Precio venta"
                                    className="
                border
                rounded-xl
                px-3
                py-2
                font-semibold
                text-emerald-700
            "
                                />

                                <div className="text-xs font-semibold text-slate-600">
                                    Precio final:{" "}
                                    <span className="text-emerald-700">
                                        $
                                        {Number(
                                            formData.precioTotal || 0
                                        ).toLocaleString("es-CL", {
                                            minimumFractionDigits: 0,
                                            maximumFractionDigits: 2,
                                        })}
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
                            className="w-full border border-slate-300 rounded-xl px-4 py-3 text-sm"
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

                    {/* BOTONES */}
                    <div className="flex gap-3 pt-4 border-t border-slate-200">
                        <button
                            type="button"
                            onClick={onClose}
                            className="flex-1 px-4 py-3 rounded-xl bg-white text-slate-700 border border-slate-300"
                        >
                            <CloseCircleOutlined /> Cancelar
                        </button>

                        <button
                            type="submit"
                            disabled={apiLoading || isSubmitting || formInvalido}
                            title={motivoDeshabilitado()}
                            className="flex-1 px-4 py-3 rounded-xl text-white bg-gradient-to-r from-purple-600 to-pink-600 disabled:opacity-50 flex items-center justify-center gap-2"
                        >
                            {apiLoading || isSubmitting ? (
                                <>
                                    {/* Spinner SVG */}
                                    <svg
                                        className="animate-spin h-4 w-4 text-white"
                                        xmlns="http://www.w3.org/2000/svg"
                                        fill="none"
                                        viewBox="0 0 24 24"
                                    >
                                        <circle
                                            className="opacity-25"
                                            cx="12" cy="12" r="10"
                                            stroke="currentColor"
                                            strokeWidth="4"
                                        />
                                        <path
                                            className="opacity-75"
                                            fill="currentColor"
                                            d="M4 12a8 8 0 018-8v8z"
                                        />
                                    </svg>
                                    Creando...
                                </>
                            ) : (
                                <>
                                    <CheckCircleOutlined />
                                    Crear Producto
                                </>
                            )}
                        </button>
                    </div>

                    {apiLoading && (
                        <p className="text-xs text-slate-500 text-center mt-2">
                            Creando producto, por favor espere…
                        </p>
                    )}
                </form>
            </motion.div>
        </div>
    );
};

export default NewProductoModal;
