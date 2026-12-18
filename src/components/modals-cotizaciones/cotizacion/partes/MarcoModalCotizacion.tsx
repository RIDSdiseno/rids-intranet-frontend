// src/components/modals-cotizaciones/cotizacion/partes/MarcoModalCotizacion.tsx
// Marco común de «Nueva cotización» y «Editar cotización»: fondo, tarjeta, encabezado fijo arriba
// (ícono, título, etiquetas y cerrar), cuerpo con scroll y pie fijo abajo (información a la izquierda,
// botones a la derecha). Cada modal pone su contenido y sus botones.
import React from "react";
import { motion } from "framer-motion";
import { FileTextOutlined } from "@ant-design/icons";

/** Clases de los botones del pie, para que ambos modales se vean iguales */
export const clasesBotonCotizacion = {
    cancelar:
        "px-5 py-2.5 rounded-xl bg-slate-200 text-slate-700 text-sm font-medium hover:bg-slate-300 transition disabled:opacity-50 disabled:cursor-not-allowed",
    principal:
        "inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-600 text-white text-sm font-semibold hover:bg-cyan-700 transition disabled:opacity-50 disabled:cursor-not-allowed",
    exito:
        "inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition disabled:opacity-50 disabled:cursor-not-allowed",
    secundario:
        "inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-cyan-300 bg-white text-cyan-700 text-sm font-medium hover:bg-cyan-50 transition disabled:opacity-50 disabled:cursor-not-allowed",
};

/** Etiqueta pequeña del encabezado (estado, moneda, tipo) */
export const EtiquetaCotizacion: React.FC<{ className?: string; children: React.ReactNode }> = ({
    className = "bg-slate-100 text-slate-600",
    children,
}) => (
    <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${className}`}>
        {children}
    </span>
);

interface MarcoModalCotizacionProps {
    titulo: React.ReactNode;
    /** Etiquetas bajo el título (usar <EtiquetaCotizacion>) */
    etiquetas?: React.ReactNode;
    onClose: () => void;
    /** Información a la izquierda del pie (estado, fechas, Funnel…) */
    pieIzquierda?: React.ReactNode;
    /** Botones a la derecha del pie (usar clasesBotonCotizacion) */
    pieAcciones: React.ReactNode;
    /** Capa del fondo (Crear z-50, Editar z-[100]) */
    capa?: string;
    /** Elementos que van fuera de la tarjeta (modales secundarios, avisos) */
    fuera?: React.ReactNode;
    children: React.ReactNode;
}

const MarcoModalCotizacion: React.FC<MarcoModalCotizacionProps> = ({
    titulo,
    etiquetas,
    onClose,
    pieIzquierda,
    pieAcciones,
    capa = "z-50",
    fuera,
    children,
}) => (
    <div className={`fixed inset-0 bg-black/40 flex items-center justify-center ${capa} p-3`}>
        <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white rounded-2xl shadow-2xl w-[96vw] max-w-[1600px] h-[92vh] relative flex flex-col overflow-hidden"
        >
            {/* ENCABEZADO */}
            <div className="flex-none flex items-start justify-between gap-4 border-b border-cyan-100 bg-white px-4 py-4 lg:px-6">
                <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-200 bg-cyan-50 text-cyan-600">
                        <FileTextOutlined className="text-lg" />
                    </div>
                    <div className="min-w-0">
                        <h2 className="truncate text-xl font-bold text-slate-800">{titulo}</h2>
                        {etiquetas && <div className="mt-1 flex flex-wrap items-center gap-2">{etiquetas}</div>}
                    </div>
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg p-1.5 text-xl leading-none text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                    title="Cerrar"
                >
                    ✕
                </button>
            </div>

            {/* CUERPO */}
            <div className="flex-1 overflow-y-auto p-4 lg:p-6 xl:p-8">{children}</div>

            {/* PIE */}
            <div className="flex-none flex flex-col gap-4 border-t border-cyan-100 bg-white px-4 py-4 lg:flex-row lg:items-center lg:justify-between lg:px-6">
                <div className="flex flex-col gap-2 text-sm text-slate-500">{pieIzquierda}</div>
                <div className="flex flex-wrap justify-end gap-3">{pieAcciones}</div>
            </div>
        </motion.div>
        {fuera}
    </div>
);

export default MarcoModalCotizacion;