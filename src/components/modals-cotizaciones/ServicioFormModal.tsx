// src/components/modals-cotizaciones/ServicioFormModal.tsx
// Formulario compartido para crear y editar servicios (lo usan NewServicio y EditServicio).
// - Categoría: selector solo con las categorías existentes de servicios (obligatoria;
//   no se crean categorías nuevas desde aquí).
// - Precio en pesos con formato chileno (InputDecimal, sin decimales).
// - Si la pantalla no entrega las categorías, el modal las carga desde /servicios-gestioo.
import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Wrench, X, Check } from "lucide-react";

import InputDecimal from "./InputDecimal";
import { http } from "../../service/http";

const MAX_DESCRIPCION = 300;

export interface ServicioFormData {
    nombre: string;
    descripcion: string | null;
    precio: number;
    categoria: string;
    duracionHoras: number | null;
}

interface ServicioFormModalProps {
    show: boolean;
    modo: "crear" | "editar";
    servicio?: any;
    onClose: () => void;
    onSave: (data: ServicioFormData) => void;
    apiLoading: boolean;
    categoriasDisponibles?: string[];
}

function esCategoriaReal(c?: string | null) {
    const limpia = (c ?? "").trim();
    if (!limpia) return false;
    return (
        limpia.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase() !==
        "sin categoria"
    );
}

const inputBase =
    "w-full border rounded-xl px-4 py-3 text-sm bg-white outline-none transition focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500";

const ServicioFormModal: React.FC<ServicioFormModalProps> = ({
    show,
    modo,
    servicio,
    onClose,
    onSave,
    apiLoading,
    categoriasDisponibles,
}) => {
    const [nombre, setNombre] = useState("");
    const [descripcion, setDescripcion] = useState("");
    const [precio, setPrecio] = useState<number | null>(null);
    const [duracionHoras, setDuracionHoras] = useState<number | null>(null);
    const [categoriaSel, setCategoriaSel] = useState("");
    const [categoriasCargadas, setCategoriasCargadas] = useState<string[]>([]);
    const [intentoGuardar, setIntentoGuardar] = useState(false);

    // Categorías: las que entrega la pantalla o, si no, las cargadas desde la API.
    const categorias = useMemo(() => {
        const base = categoriasDisponibles?.length ? categoriasDisponibles : categoriasCargadas;
        return [...new Set(base.map((c) => c.trim()).filter(esCategoriaReal))].sort((a, b) =>
            a.localeCompare(b, "es")
        );
    }, [categoriasDisponibles, categoriasCargadas]);

    // Al abrir: cargar categorías si hacen falta.
    useEffect(() => {
        if (!show || categoriasDisponibles?.length) return;

        let cancelado = false;
        http.get("/servicios-gestioo")
            .then((res) => {
                if (cancelado) return;
                const lista: any[] = res.data?.data ?? [];
                setCategoriasCargadas(lista.map((s) => String(s?.categoria ?? "")));
            })
            .catch(() => {
                if (!cancelado) setCategoriasCargadas([]);
            });

        return () => {
            cancelado = true;
        };
    }, [show, categoriasDisponibles]);

    // Al abrir: llenar el formulario (vacío al crear, con el servicio al editar).
    useEffect(() => {
        if (!show) return;

        const s = modo === "editar" ? servicio : null;
        setNombre(s?.nombre ?? "");
        setDescripcion(s?.descripcion ?? "");
        setPrecio(s?.precio != null ? Number(s.precio) : null);
        setDuracionHoras(s?.duracionHoras != null ? Number(s.duracionHoras) : null);
        setCategoriaSel(esCategoriaReal(s?.categoria) ? String(s.categoria).trim() : "");
        setIntentoGuardar(false);
    }, [show, modo, servicio]);

    if (!show || (modo === "editar" && !servicio)) return null;

    // Si el servicio tiene una categoría que no está en la lista, se agrega como opción.
    const opciones =
        categoriaSel && !categorias.includes(categoriaSel)
            ? [categoriaSel, ...categorias]
            : categorias;

    const categoriaFinal = categoriaSel.trim();

    const nombreInvalido = !nombre.trim();
    const categoriaInvalida = !esCategoriaReal(categoriaFinal);
    const precioInvalido = precio == null || precio < 0;
    const hayErrores = nombreInvalido || categoriaInvalida || precioInvalido;

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setIntentoGuardar(true);
        if (hayErrores) return;

        onSave({
            nombre: nombre.trim(),
            descripcion: descripcion.trim() || null,
            precio: Math.round(Number(precio ?? 0)),
            categoria: categoriaFinal.replace(/\s+/g, " "),
            duracionHoras: duracionHoras && duracionHoras > 0 ? duracionHoras : null,
        });
    };

    const borde = (invalido: boolean) =>
        invalido && intentoGuardar ? "border-rose-400" : "border-slate-300";

    return (
        <div className="fixed inset-0 z-[100] bg-black/40 flex items-center justify-center p-4">
            <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] flex flex-col"
            >
                {/* ENCABEZADO */}
                <div className="flex items-start justify-between gap-3 px-6 py-5 border-b border-slate-200">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 text-white">
                            <Wrench size={20} />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-slate-900">
                                {modo === "crear" ? "Nuevo servicio" : "Editar servicio"}
                            </h2>
                            <p className="text-xs text-slate-500">
                                {modo === "crear"
                                    ? "Se agrega al catálogo de servicios para cotizar"
                                    : `SERV-${String(servicio?.id ?? "").padStart(4, "0")}`}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                        title="Cerrar"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* FORMULARIO */}
                <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
                    {/* Nombre */}
                    <div>
                        <label className="block text-sm font-semibold text-slate-700 mb-1">
                            Nombre <span className="text-rose-500">*</span>
                        </label>
                        <input
                            value={nombre}
                            onChange={(e) => setNombre(e.target.value)}
                            placeholder="Ej. Mantención de impresora"
                            className={`${inputBase} ${borde(nombreInvalido)}`}
                            autoFocus
                        />
                        {nombreInvalido && intentoGuardar && (
                            <p className="text-xs text-rose-600 mt-1">El nombre es obligatorio</p>
                        )}
                    </div>

                    {/* Categoría */}
                    <div>
                        <label className="block text-sm font-semibold text-slate-700 mb-1">
                            Categoría <span className="text-rose-500">*</span>
                        </label>
                        <select
                            value={categoriaSel}
                            onChange={(e) => setCategoriaSel(e.target.value)}
                            className={`${inputBase} ${borde(categoriaInvalida)}`}
                        >
                            <option value="">Selecciona una categoría</option>
                            {opciones.map((c) => (
                                <option key={c} value={c}>
                                    {c}
                                </option>
                            ))}
                        </select>

                        {categoriaInvalida && intentoGuardar && (
                            <p className="text-xs text-rose-600 mt-1">La categoría es obligatoria</p>
                        )}
                    </div>

                    {/* Precio y duración */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-semibold text-slate-700 mb-1">
                                Precio <span className="text-rose-500">*</span>
                            </label>
                            <div className="relative">
                                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm text-slate-500">
                                    $
                                </span>
                                <InputDecimal
                                    value={precio}
                                    onChange={setPrecio}
                                    decimales={0}
                                    placeholder="Ej. 42.000"
                                    className={`${inputBase} pl-8 text-right font-semibold ${borde(precioInvalido)}`}
                                />
                            </div>
                            <p className="text-xs text-slate-400 mt-1">Precio de venta en pesos (CLP)</p>
                        </div>

                        <div>
                            <label className="block text-sm font-semibold text-slate-700 mb-1">
                                Duración
                            </label>
                            <div className="relative">
                                <InputDecimal
                                    value={duracionHoras}
                                    onChange={setDuracionHoras}
                                    decimales={1}
                                    placeholder="Ej. 1,5"
                                    className={`${inputBase} border-slate-300 pr-16 text-right`}
                                />
                                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm text-slate-500">
                                    horas
                                </span>
                            </div>
                            <p className="text-xs text-slate-400 mt-1">Opcional</p>
                        </div>
                    </div>

                    {/* Descripción */}
                    <div>
                        <label className="block text-sm font-semibold text-slate-700 mb-1">
                            Descripción
                        </label>
                        <textarea
                            value={descripcion}
                            maxLength={MAX_DESCRIPCION}
                            onChange={(e) => setDescripcion(e.target.value.slice(0, MAX_DESCRIPCION))}
                            rows={3}
                            placeholder="Detalle opcional que se mostrará en la cotización"
                            className={`${inputBase} border-slate-300 resize-none`}
                        />
                        <div className="text-right text-xs text-slate-400">
                            {descripcion.length}/{MAX_DESCRIPCION}
                        </div>
                    </div>

                    {/* BOTONES */}
                    <div className="flex gap-3 pt-2 border-t border-slate-200">
                        <button
                            type="button"
                            onClick={onClose}
                            className="flex-1 px-4 py-3 rounded-xl border border-slate-300 text-slate-700 font-medium hover:bg-slate-50 transition"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={apiLoading}
                            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-white font-semibold bg-gradient-to-r from-cyan-600 to-blue-600 shadow-md hover:shadow-lg transition disabled:opacity-50"
                        >
                            <Check size={18} />
                            {apiLoading
                                ? "Guardando..."
                                : modo === "crear"
                                    ? "Crear servicio"
                                    : "Guardar cambios"}
                        </button>
                    </div>
                </form>
            </motion.div>
        </div>
    );
};

export default ServicioFormModal;