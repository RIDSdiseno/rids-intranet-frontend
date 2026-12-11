// src/components/modals-gestioo/ModalOrden.tsx
import React, { useMemo, useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import {
    PlusOutlined,
    EditOutlined,
    InfoCircleOutlined,
} from "@ant-design/icons";
import { Select, Tooltip } from "antd";

import { http } from "../../service/http";

// TYPES
import type {
    OrdenFormData,
    EntidadGestioo,
    EquipoGestioo,
    Tecnico,
    Prioridad,
    Area,
    OrigenGestioo,
    OrigenGestiooFiltro,
    EstadoEquipo,
    DestinoEquipoTaller,
} from "./types";

import {
    TipoEquipoLabel,
    EstadoEquipoLabel,
    DestinoEquipoTallerOptions,
    etiquetaDetalleTrabajo,
} from "./types";

// Orden explícito de los estados que se muestran en el selector de estado del equipo.
// Generamos las <option> a partir de aquí para no desincronizarnos de EstadoEquipoLabel.
const ESTADOS_EQUIPO: EstadoEquipo[] = [
    "ACTIVO",
    "EN_STOCK",
    "EN_RIDS",
    "DADO_DE_BAJA",
    "EN_GARANTIA",
    "EN_TALLER_EXTERNO",
    "VENDIDO",
];

// Normaliza texto para búsquedas: minúsculas y sin tildes.
const normalizeSearch = (value: unknown) =>
    String(value ?? "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");

export interface ModalOrdenProps {
    title: string;
    onClose: () => void;
    onSubmit: () => void;

    formData: OrdenFormData;
    setFormData: React.Dispatch<React.SetStateAction<OrdenFormData>>;

    entidades: EntidadGestioo[];
    equipos: EquipoGestioo[];
    tecnicos: Tecnico[];

    loading: boolean;
    buttonLabel: string;

    isEditing?: boolean;
    originalArea?: Area;

    setShowNewEntidadModal: React.Dispatch<React.SetStateAction<boolean>>;
    setShowNuevoEquipoModal: React.Dispatch<React.SetStateAction<boolean>>;
    setShowEditEntidadModal: React.Dispatch<React.SetStateAction<boolean>>;
    setShowEditEquipoModal: React.Dispatch<React.SetStateAction<boolean>>;

    setEntidades: React.Dispatch<React.SetStateAction<EntidadGestioo[]>>;
    setEquipoEditando: React.Dispatch<React.SetStateAction<EquipoGestioo | null>>;
}

export const ModalOrden: React.FC<ModalOrdenProps> = ({
    title,
    onClose,
    onSubmit,
    formData,
    setFormData,
    entidades,
    equipos,
    tecnicos,
    loading,
    buttonLabel,
    isEditing = false,
    originalArea,
    setShowNewEntidadModal,
    setShowNuevoEquipoModal,
    setShowEditEntidadModal,
    setShowEditEquipoModal,
    setEntidades,
    setEquipoEditando,
}) => {
    // Equipos que se ofrecen en el selector. Si hay una entidad seleccionada,
    // mostramos solo sus equipos; si no, mostramos todos.
    const equiposParaSelect = useMemo(() => {
        if (!formData.entidadId) return equipos;

        return equipos.filter((eq) => {
            // ⚠️ AJUSTA "entidadId"/"id_entidad" al nombre real del campo que
            // relaciona el equipo con su entidad en EquipoGestioo.
            const rel = eq as Partial<
                Record<"entidadId" | "id_entidad", string | number>
            >;
            const equipoEntidadId = rel.entidadId ?? rel.id_entidad;

            // Si el equipo no trae relación con entidad, no lo ocultamos
            // (evita listas vacías por un campo ausente).
            if (equipoEntidadId == null) return true;

            return String(equipoEntidadId) === String(formData.entidadId);
        });
    }, [equipos, formData.entidadId]);

    const normalizeText = (value: unknown) =>
        String(value ?? "")
            .toLowerCase()
            .normalize("NFD")                 // separa letras y tildes
            .replace(/[\u0300-\u036f]/g, "")  // elimina tildes
            .trim();

    const normalizeRut = (value: unknown) =>
        normalizeText(value).replace(/[^0-9k]/g, ""); // solo números y K

    const [busquedaEntidad, setBusquedaEntidad] = useState("");

    // Estado para mensaje de error
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    // Limpiar mensaje de error al cambiar campos del formulario
    useEffect(() => {
        setErrorMsg(null);
    }, [
        formData.tipoTrabajo,
        formData.descripcion,
        formData.detalleTrabajo,
        formData.entidadId,
        formData.equipoId,
        formData.tecnicoId,
        formData.estadoEquipo,
        formData.destinoEquipo,
        formData.destinoEquipoNota,
    ]);

    // Filtrar entidades según búsqueda
    const entidadesFiltradas = useMemo(() => {
        const q = normalizeText(busquedaEntidad);

        if (!q) return entidades;

        return entidades.filter((ent) => {
            const nombre = normalizeText(ent.nombre);
            const rut = normalizeRut(ent.rut);

            return nombre.includes(q) || rut.includes(normalizeRut(q));
        });
    }, [entidades, busquedaEntidad]);

    useEffect(() => {
        if (entidadesFiltradas.length === 1) {
            setFormData((prev) => ({
                ...prev,
                entidadId: String(entidadesFiltradas[0].id),
            }));
        }
    }, [entidadesFiltradas, setFormData]);

    useEffect(() => {
        const params: Record<string, string> = {
            tipo: formData.tipoEntidad,
        };

        if (
            formData.tipoEntidad === "EMPRESA" &&
            formData.origenEntidad &&
            formData.origenEntidad !== "TODOS"
        ) {
            params.origen = formData.origenEntidad;
        }

        http.get("/entidades", { params })
            .then(({ data }) => {
                const lista = Array.isArray(data)
                    ? data
                    : Array.isArray(data?.data)
                        ? data.data
                        : Array.isArray(data?.items)
                            ? data.items
                            : [];

                setEntidades(lista);
            })
            .catch((err) => {
                console.error("Error cargando entidades:", err);
                setEntidades([]);
            });
    }, [
        formData.tipoEntidad,
        formData.origenEntidad,
        setEntidades,
    ]);

    const isFirstRender = useRef(true);
    const prevEquipoId = useRef(formData.equipoId);

    // Añadir setFormData a las dependencias para evitar el warning de exhaustive-deps
    // y evitar stale closures
    useEffect(() => {
        if (isFirstRender.current) {
            isFirstRender.current = false;
            prevEquipoId.current = formData.equipoId;
            return;
        }

        if (prevEquipoId.current === formData.equipoId) return;
        prevEquipoId.current = formData.equipoId;

        if (!formData.equipoId) {
            setFormData((prev) => ({ ...prev, estadoEquipo: "" }));
            return;
        }

        const equipoSeleccionado = equipos.find(
            (eq) => String(eq.id_equipo) === String(formData.equipoId)
        );

        if (equipoSeleccionado?.estado) {
            setFormData((prev) => ({
                ...prev,
                estadoEquipo: equipoSeleccionado.estado as EstadoEquipo,
            }));
        } else {
            setFormData((prev) => ({ ...prev, estadoEquipo: "" }));
        }
    }, [formData.equipoId, equipos, setFormData]); // ← añadir setFormData

    // Función para validar y enviar el formulario
    const handleSubmitWithValidation = () => {
        if (!formData.descripcion.trim()) {
            setErrorMsg("Debe ingresar la descripción del estado del equipo.");
            return;
        }

        if (formData.area === "salida" && !(formData.detalleTrabajo ?? "").trim()) {
            setErrorMsg("Debe detallar el trabajo realizado o el motivo de salida.");
            return;
        }

        if (!formData.tipoTrabajo.trim()) {
            setErrorMsg("Debe indicar el tipo de trabajo.");
            return;
        }

        if (!formData.entidadId) {
            setErrorMsg("Debe seleccionar una entidad.");
            return;
        }

        if (formData.equipoId && !formData.estadoEquipo) {
            setErrorMsg("Debe seleccionar el estado del equipo.");
            return;
        }

        if (!formData.equipoId) {
            setErrorMsg("Debe seleccionar un equipo.");
            return;
        }

        if (!formData.tecnicoId) {
            setErrorMsg("Debe asignar un técnico responsable.");
            return;
        }

        if (
            formData.area === "salida" &&
            (
                !formData.destinoEquipo ||
                formData.destinoEquipo === "SIN_DEFINIR"
            )
        ) {
            setErrorMsg(
                "Debe confirmar el destino del equipo para registrar la salida."
            );
            return;
        }

        // ✅ OK
        setErrorMsg(null);
        onSubmit();
    };

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-0 sm:p-4">
            <motion.div
                initial={{ scale: 0.96, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.25 }}
                className="bg-white shadow-2xl w-full relative flex flex-col
                    h-[100dvh] sm:h-auto sm:max-h-[90vh]
                    max-w-none sm:max-w-5xl lg:max-w-6xl
                    rounded-none sm:rounded-3xl"
            >
                {/* Header (fijo) */}
                <div className="shrink-0 border-b border-cyan-100 px-4 sm:px-6 py-4">
                    <div className="flex items-center justify-between gap-3">
                        <h2 className="text-xl sm:text-2xl font-bold text-slate-800 truncate">{title}</h2>
                        <button
                            onClick={onClose}
                            className="shrink-0 text-slate-400 hover:text-slate-600 text-xl w-9 h-9 flex items-center justify-center rounded-full hover:bg-slate-100 transition-colors"
                            aria-label="Cerrar modal"
                        >
                            ✕
                        </button>
                    </div>
                </div>

                {/* Contenido principal - Scrollable */}
                <div className="flex-1 overflow-y-auto">
                    <div className="p-4 sm:p-6 lg:p-8 space-y-6 lg:space-y-8">
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8">
                            {/* Columna Izquierda */}
                            <div className="space-y-5 sm:space-y-6">
                                {/* Descripción */}
                                <div>
                                    <label className="block text-sm font-semibold text-slate-700 mb-2">
                                        Descripción del Estado<span className="text-rose-500">*</span>
                                        <Tooltip title="Cómo llega o se encuentra el equipo: estado físico (golpes, rayas, piezas faltantes) y la falla que presenta o reporta el cliente.">
                                            <InfoCircleOutlined className="ml-1 text-slate-400 cursor-help" />
                                        </Tooltip>
                                    </label>
                                    <textarea
                                        placeholder="Describe detalladamente el estado del equipo..."
                                        required
                                        value={formData.descripcion}
                                        onChange={(e) => setFormData({ ...formData, descripcion: e.target.value })}
                                        className="w-full border border-cyan-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-cyan-400 focus:border-cyan-400 transition-all resize-none"
                                        rows={4}
                                    />
                                </div>
                                {/* Detalle del trabajo: análisis de entrada / trabajo realizado en la salida */}
                                <div>
                                    <label className="block text-sm font-semibold text-slate-700 mb-2">
                                        {etiquetaDetalleTrabajo(formData.area)}
                                        <span className="text-rose-500">*</span>
                                        <Tooltip title={formData.area === "salida"
                                            ? "Qué se hizo en el taller (reparaciones, repuestos, instalaciones) o por qué el equipo sale sin reparar. Se imprime en el PDF de la orden."
                                            : "Diagnóstico o análisis inicial y el trabajo que se planea realizar. Al dar salida se reemplaza por lo realizado; lo anterior queda en el historial."}>
                                            <InfoCircleOutlined className="ml-1 text-slate-400 cursor-help" />
                                        </Tooltip>
                                    </label>
                                    <textarea
                                        placeholder={
                                            formData.area === "salida"
                                                ? "Qué se hizo en el taller o por qué se da salida al equipo..."
                                                : "Diagnóstico inicial y trabajo a realizar..."
                                        }
                                        value={formData.detalleTrabajo ?? ""}
                                        onChange={(e) => setFormData({ ...formData, detalleTrabajo: e.target.value })}
                                        className="w-full border border-cyan-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-cyan-400 focus:border-cyan-400 transition-all resize-none"
                                        rows={4}
                                    />
                                </div>
                                {/* Tipo de Trabajo */}
                                <div>
                                    <label className="block text-sm font-semibold text-slate-700 mb-2">
                                        Tipo de Trabajo <span className="text-rose-500">*</span>
                                        <Tooltip title="Categoría breve del servicio. Ej: mantención, formateo, cambio de disco, diagnóstico.">
                                            <InfoCircleOutlined className="ml-1 text-slate-400 cursor-help" />
                                        </Tooltip>
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="Ej: Reparación, Mantenimiento, Instalación..."
                                        value={formData.tipoTrabajo}
                                        onChange={(e) => setFormData({ ...formData, tipoTrabajo: e.target.value })}
                                        className="w-full border border-cyan-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-cyan-400 focus:border-cyan-400 transition-all"
                                        required
                                    />
                                </div>

                                {/* Notas */}
                                <div>
                                    <label className="block text-sm font-semibold text-slate-700 mb-2">
                                        Notas / Observaciones Técnico
                                        <Tooltip title="Comentarios internos del técnico: accesorios recibidos, advertencias, acuerdos con el cliente, etc.">
                                            <InfoCircleOutlined className="ml-1 text-slate-400 cursor-help" />
                                        </Tooltip>
                                    </label>
                                    <textarea
                                        placeholder="Observaciones adicionales, comentarios especiales..."
                                        value={formData.notas}
                                        onChange={(e) => setFormData({ ...formData, notas: e.target.value })}
                                        className="w-full border border-cyan-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-cyan-400 focus:border-cyan-400 transition-all resize-none"
                                        rows={3}
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-medium text-slate-600 mb-1">
                                        {formData.area === "salida"
                                            ? "Destino confirmado del equipo"
                                            : "Destino previsto del equipo"}

                                        {formData.area === "salida" && (
                                            <span className="text-rose-500"> *</span>
                                        )}
                                        <Tooltip title={formData.area === "salida"
                                            ? "Hacia dónde va efectivamente el equipo al salir del taller. Queda en el historial de salida."
                                            : "Hacia dónde se espera que vaya el equipo al terminar el trabajo. Se puede ajustar al dar salida."}>
                                            <InfoCircleOutlined className="ml-1 text-slate-400 cursor-help" />
                                        </Tooltip>
                                    </label>

                                    <Select
                                        value={formData.destinoEquipo}
                                        onChange={(value) =>
                                            setFormData((prev) => ({
                                                ...prev,
                                                destinoEquipo: value as DestinoEquipoTaller,
                                            }))
                                        }
                                        style={{ width: "100%" }}
                                        options={DestinoEquipoTallerOptions}
                                        placeholder="Seleccionar destino..."
                                    />

                                    <p className="text-xs text-slate-500 mt-1">
                                        Define el destino final del equipo: venta, venta a empresa, RIDS, cliente o baja.
                                    </p>
                                </div>

                                <div>
                                    <label className="block text-xs font-medium text-slate-600 mb-1">
                                        Nota destino equipo
                                        <Tooltip title="Detalle del destino: quién retira o recibe, sucursal, comprador, motivo de la baja, etc.">
                                            <InfoCircleOutlined className="ml-1 text-slate-400 cursor-help" />
                                        </Tooltip>
                                    </label>

                                    <textarea
                                        value={formData.destinoEquipoNota}
                                        onChange={(e) =>
                                            setFormData((prev) => ({
                                                ...prev,
                                                destinoEquipoNota: e.target.value,
                                            }))
                                        }
                                        className="w-full border border-cyan-200 rounded-xl px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-cyan-400 resize-none"
                                        rows={2}
                                        placeholder="Ej: Equipo destinado a venta luego de cambio de SSD..."
                                    />
                                </div>
                            </div>

                            {/* Columna Derecha */}
                            <div className="space-y-5 sm:space-y-6">
                                {/* Configuración Rápida */}
                                <div className="bg-cyan-50 rounded-2xl p-4 sm:p-5 border border-cyan-200">
                                    <h3 className="text-sm font-semibold text-cyan-800 mb-3 flex items-center gap-2">
                                        <span className="w-2 h-2 bg-cyan-500 rounded-full"></span>
                                        Configuración Rápida
                                    </h3>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-medium text-slate-600 mb-1">Prioridad</label>
                                            <select
                                                value={formData.prioridad}
                                                onChange={(e) => setFormData({ ...formData, prioridad: e.target.value as Prioridad })}
                                                className="w-full border border-cyan-200 rounded-xl px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-cyan-400"
                                            >
                                                <option value="baja"> Baja</option>
                                                <option value="normal"> Normal</option>
                                                <option value="alta"> Alta</option>
                                            </select>
                                        </div>

                                        <div>
                                            <label className="block text-xs font-medium text-slate-600 mb-1">
                                                Estado
                                                <Tooltip title="Estado de la orden (no del equipo): pendiente = en curso, completada = trabajo terminado, cancelada = no se realizará.">
                                                    <InfoCircleOutlined className="ml-1 text-slate-400 cursor-help" />
                                                </Tooltip>
                                            </label>
                                            <select
                                                value={formData.estado}
                                                onChange={(e) => setFormData({ ...formData, estado: e.target.value as OrdenFormData["estado"] })}
                                                className="w-full border border-cyan-200 rounded-xl px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-cyan-400"
                                            >
                                                <option value="pendiente"> Pendiente</option>
                                                <option value="completada"> Completada</option>
                                                <option value="cancelada"> Cancelada</option>
                                            </select>
                                        </div>

                                        <div>
                                            <label className="block text-xs font-medium text-slate-600 mb-1">
                                                Área
                                                <Tooltip title="Entrada: el equipo ingresa al taller. Domicilio: atención en dependencias del cliente. Salida: el equipo deja el taller; al crear una orden nueva es una «salida directa» sin ingreso previo. Una vez en salida, el área ya no se puede cambiar.">
                                                    <InfoCircleOutlined className="ml-1 text-slate-400 cursor-help" />
                                                </Tooltip>
                                            </label>
                                            <select
                                                value={formData.area}
                                                disabled={isEditing && originalArea === "salida"}
                                                onChange={(e) => {
                                                    const nuevaArea =
                                                        e.target.value as Area;

                                                    setFormData((prev) => ({
                                                        ...prev,
                                                        area: nuevaArea,

                                                        /* Al pasar a salida se escribe lo realizado (la entrada conserva su análisis) */
                                                        detalleTrabajo:
                                                            nuevaArea === "salida" && prev.area !== "salida"
                                                                ? ""
                                                                : prev.detalleTrabajo,

                                                        fechaIngreso:
                                                            nuevaArea === "salida"
                                                                ? prev.fechaIngreso ??
                                                                prev.fecha
                                                                : prev.fechaIngreso,
                                                    }));
                                                }}
                                                className={`w-full border rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-cyan-400 ${isEditing &&
                                                    originalArea === "salida"
                                                    ? "border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed"
                                                    : "border-cyan-200 bg-white"
                                                    }`}
                                            >
                                                <option value="entrada">
                                                    Entrada
                                                </option>

                                                <option value="domicilio">
                                                    Domicilio
                                                </option>

                                                {isEditing ? (
                                                    <option value="salida">
                                                        Salida
                                                    </option>
                                                ) : (
                                                    <option value="salida">
                                                        Salida directa (sin ingreso)
                                                    </option>
                                                )}
                                            </select>
                                        </div>

                                        <div>
                                            <label className="block text-xs font-medium text-slate-600 mb-1">
                                                {formData.area === "salida"
                                                    ? "Fecha de salida"
                                                    : "Fecha de ingreso"}
                                            </label>

                                            <input
                                                type="datetime-local"
                                                value={formData.fecha}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, fecha: e.target.value })
                                                }
                                                className="w-full border border-cyan-200 rounded-xl px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-cyan-400"
                                            />

                                            {/* AQUÍ VA EXACTAMENTE */}
                                            {isEditing &&
                                                originalArea !== "salida" &&
                                                formData.area === "salida" && (
                                                    <p className="text-xs text-amber-700 mt-1">
                                                        Al guardar se creará un nuevo registro de salida
                                                        asociado a esta misma orden, manteniendo el ingreso
                                                        original en el historial.
                                                    </p>
                                                )}

                                            {isEditing &&
                                                originalArea === "salida" && (
                                                    <p className="text-xs text-slate-500 mt-1">
                                                        Este registro corresponde a la salida del equipo.
                                                        El área no puede modificarse.
                                                    </p>
                                                )}
                                        </div>

                                        <div className="mt-4 sm:col-span-2">
                                            <label className="block text-xs font-medium text-slate-600 mb-1">
                                                Técnico Responsable <span className="text-rose-500">*</span>
                                            </label>

                                            <select
                                                required
                                                value={formData.tecnicoId ?? ""}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, tecnicoId: e.target.value })
                                                }
                                                className="w-full border border-cyan-200 rounded-xl px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-cyan-400"
                                            >
                                                <option value="">— Sin asignar —</option>

                                                {tecnicos.map((t) => (
                                                    <option key={t.id_tecnico} value={t.id_tecnico}>
                                                        {t.nombre}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>
                                </div>

                                {/* Información del Cliente */}
                                <div className="bg-indigo-50 rounded-2xl p-4 sm:p-5 border border-indigo-200">
                                    <h3 className="text-sm font-semibold text-indigo-800 mb-3 flex items-center gap-2">
                                        <span className="w-2 h-2 bg-indigo-500 rounded-full"></span>
                                        Información del Cliente
                                    </h3>

                                    <div className="space-y-3">
                                        {/* Tipo de Entidad */}
                                        <div>
                                            <label className="block text-xs font-medium text-slate-600 mb-1">Tipo de Entidad</label>

                                            <select
                                                value={formData.tipoEntidad}
                                                onChange={(e) => {
                                                    const tipo = e.target.value as "EMPRESA" | "PERSONA";

                                                    setFormData({
                                                        ...formData,
                                                        tipoEntidad: tipo,
                                                        entidadId: "",
                                                        equipoId: "",
                                                        estadoEquipo: "",
                                                        origenEntidad: tipo === "EMPRESA" ? "TODOS" : "",
                                                    });
                                                }}
                                                className="w-full border border-indigo-200 rounded-xl px-3 py-2 text-sm"
                                            >
                                                <option value="EMPRESA">Empresa</option>
                                                <option value="PERSONA">Persona</option>
                                            </select>
                                        </div>

                                        {/* Origen (solo si es empresa) */}
                                        {formData.tipoEntidad === "EMPRESA" && (
                                            <div>
                                                <label className="block text-xs font-medium text-slate-600 mb-1">
                                                    Filtrar por origen
                                                    <Tooltip title="Solo filtra la lista de entidades por su origen; no se guarda en la orden.">
                                                        <InfoCircleOutlined className="ml-1 text-slate-400 cursor-help" />
                                                    </Tooltip>
                                                </label>

                                                <select
                                                    value={formData.origenEntidad || "TODOS"}
                                                    onChange={(e) => {
                                                        const origen = e.target.value as OrigenGestiooFiltro;

                                                        setFormData({
                                                            ...formData,
                                                            origenEntidad: origen,
                                                            entidadId: "",
                                                        });
                                                    }}
                                                    className="w-full border border-indigo-200 rounded-xl px-3 py-2 text-sm"
                                                >
                                                    <option value="TODOS">Todos los orígenes</option>
                                                    <option value="RIDS">RIDS</option>
                                                    <option value="ECONNET">ECONNET</option>
                                                    <option value="OTRO">OTRO</option>
                                                </select>

                                                <div className="mt-2 rounded-xl border border-cyan-100 bg-cyan-50 px-3 py-2 text-xs text-cyan-700">
                                                    Puedes seleccionar empresas de todos los orígenes. El origen solo sirve para filtrar la lista, no para crear empresas separadas.
                                                </div>
                                            </div>
                                        )}

                                        {/* Entidad */}
                                        <div>
                                            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                                <label className="block text-sm font-semibold text-slate-700">
                                                    Entidad <span className="text-rose-500">*</span>
                                                </label>

                                                <div className="flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setShowNewEntidadModal(true);
                                                        }}
                                                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                                                    >
                                                        <PlusOutlined />
                                                        Nueva {formData.tipoEntidad === "EMPRESA" ? "empresa" : "persona"}
                                                    </button>

                                                    {formData.entidadId && (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setShowEditEntidadModal(true);
                                                            }}
                                                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-200 bg-cyan-50 px-2.5 py-1.5 text-xs font-medium text-cyan-700 hover:bg-cyan-100"
                                                        >
                                                            <EditOutlined />
                                                            Editar
                                                        </button>
                                                    )}
                                                </div>
                                            </div>

                                            <Select
                                                showSearch
                                                popupMatchSelectWidth={false}
                                                placeholder="Seleccione entidad…"
                                                value={formData.entidadId || undefined}
                                                disabled={entidades.length === 0}
                                                className="w-full"
                                                optionFilterProp="label"
                                                onChange={(value) =>
                                                    setFormData({ ...formData, entidadId: value })
                                                }
                                                filterOption={(input, option) => {
                                                    const normalize = (text: string) =>
                                                        text
                                                            .toLowerCase()
                                                            .normalize("NFD")
                                                            .replace(/[\u0300-\u036f]/g, "");

                                                    const normalizeRut = (rut: string) =>
                                                        rut.replace(/\./g, "").replace(/-/g, "");

                                                    const search = normalize(input);
                                                    const label = normalize(String(option?.label ?? ""));
                                                    const rut = normalizeRut(String((option as any)?.rut ?? ""));

                                                    return (
                                                        label.includes(search) ||
                                                        rut.includes(normalizeRut(input))
                                                    );
                                                }}
                                                options={entidades.map((ent) => ({
                                                    value: String(ent.id),
                                                    label: `${ent.nombre}${ent.rut ? ` (${ent.rut})` : ""}${ent.origen ? ` · ${ent.origen}` : ""}`,
                                                    rut: ent.rut,
                                                    origen: ent.origen,
                                                }))}
                                            />

                                            {formData.tipoEntidad === "EMPRESA" && (
                                                <p className="text-xs text-slate-500 mt-1">
                                                    Mostrando {entidades.length} empresas
                                                    {formData.origenEntidad && formData.origenEntidad !== "TODOS"
                                                        ? ` del origen ${formData.origenEntidad}`
                                                        : " de todos los orígenes"}
                                                </p>
                                            )}

                                        </div>

                                    </div>
                                </div>

                                {/* Información del Equipo */}
                                <div className="bg-emerald-50 rounded-2xl p-4 sm:p-5 border border-emerald-200">
                                    <h3 className="text-sm font-semibold text-emerald-800 mb-3 flex items-center gap-2">
                                        <span className="w-2 h-2 bg-emerald-500 rounded-full"></span>
                                        Información del Equipo
                                    </h3>

                                    <div className="space-y-3">
                                        {/* Equipo (búsqueda integrada en el Select) */}
                                        <div>
                                            <div className="flex justify-between items-center mb-1">
                                                <label className="block text-xs font-medium text-slate-600">
                                                    Equipo <span className="text-rose-500">*</span>
                                                </label>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        if (!formData.equipoId) {
                                                            setShowNuevoEquipoModal(true);
                                                        } else {
                                                            const equipo = equipos.find(
                                                                (e) => String(e.id_equipo) === formData.equipoId
                                                            );
                                                            if (!equipo) {
                                                                setErrorMsg("El equipo seleccionado ya no está disponible.");
                                                                return;
                                                            }
                                                            setEquipoEditando(equipo);
                                                            setShowEditEquipoModal(true);
                                                        }
                                                    }}
                                                    className={`p-2 rounded-xl text-white transition-all duration-200 ${formData.equipoId ? "bg-amber-500 hover:bg-amber-600" : "bg-emerald-600 hover:bg-emerald-700"
                                                        }`}
                                                    title={formData.equipoId ? "Editar equipo" : "Nuevo equipo"}
                                                >
                                                    {formData.equipoId ? <EditOutlined /> : <PlusOutlined />}
                                                </button>
                                            </div>

                                            <Select
                                                showSearch
                                                popupMatchSelectWidth={false}
                                                placeholder="Buscar por marca, modelo, serie o tipo…"
                                                value={formData.equipoId || undefined}
                                                className="w-full"
                                                optionFilterProp="label"
                                                notFoundContent="No hay equipos disponibles"
                                                onChange={(value) =>
                                                    setFormData((prev) => ({ ...prev, equipoId: value }))
                                                }
                                                filterOption={(input, option) =>
                                                    normalizeSearch(option?.label).includes(
                                                        normalizeSearch(input)
                                                    )
                                                }
                                                options={equiposParaSelect.map((eq) => ({
                                                    value: String(eq.id_equipo),
                                                    label: `${eq.marca} ${eq.modelo} · ${TipoEquipoLabel[eq.tipo] ?? "Sin tipo"
                                                        }${eq.serial ? ` — S/N: ${eq.serial}` : " — S/N: N/A"}`,
                                                }))}
                                            />

                                            {!formData.entidadId && (
                                                <p className="text-xs text-amber-600 mt-1">
                                                    Mostrando equipos de todas las empresas
                                                </p>
                                            )}
                                        </div>

                                        <div>
                                            <label className="block text-xs font-medium text-slate-600 mb-1">
                                                Estado del equipo <span className="text-rose-500">*</span>
                                                <Tooltip title="Estado del equipo en el inventario (activo, en stock, en garantía, dado de baja…). Se precarga con su estado actual.">
                                                    <InfoCircleOutlined className="ml-1 text-slate-400 cursor-help" />
                                                </Tooltip>
                                            </label>

                                            <select
                                                value={formData.estadoEquipo ?? ""}
                                                disabled={!formData.equipoId}  // ← deshabilitar sin equipo
                                                onChange={(e) =>
                                                    setFormData((prev) => ({
                                                        ...prev,
                                                        estadoEquipo: e.target.value as EstadoEquipo,
                                                    }))
                                                }
                                                className={`w-full border rounded-xl px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-emerald-400 transition-colors ${!formData.equipoId
                                                    ? "border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed"
                                                    : "border-emerald-200 focus:ring-emerald-400"
                                                    }`}
                                            >
                                                <option value="">
                                                    {formData.equipoId
                                                        ? "Seleccionar estado..."
                                                        : "Seleccione un equipo primero"}
                                                </option>

                                                {ESTADOS_EQUIPO.map((estado) => (
                                                    <option key={estado} value={estado}>
                                                        {EstadoEquipoLabel[estado]}
                                                    </option>
                                                ))}
                                            </select>

                                            {formData.equipoId && formData.estadoEquipo && (
                                                <p className="text-xs text-slate-500 mt-1">
                                                    {formData.area === "salida"
                                                        ? "Para una salida, normalmente el equipo vuelve a quedar Activo."
                                                        : "Para una entrada o trabajo, normalmente queda En RIDS."}
                                                </p>
                                            )}
                                        </div>
                                        {/* Checkbox cargador */}
                                        <div className="flex items-center gap-3 mt-3">
                                            <input
                                                id="incluyeCargador"
                                                type="checkbox"
                                                checked={formData.incluyeCargador}
                                                onChange={(e) =>
                                                    setFormData({
                                                        ...formData,
                                                        incluyeCargador: e.target.checked,
                                                    })
                                                }
                                                className="w-4 h-4 text-emerald-600 border-emerald-300 rounded focus:ring-emerald-500"
                                            />

                                            <label
                                                htmlFor="incluyeCargador"
                                                className="text-sm font-medium text-slate-700 cursor-pointer"
                                            >
                                                El equipo incluye cargador completo
                                            </label>
                                        </div>
                                    </div>
                                </div>

                                {/* fin columna derecha */}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Mensaje de error (fijo, con padding consistente) */}
                {errorMsg && (
                    <div className="shrink-0 px-4 sm:px-6 pb-3">
                        <div className="rounded-xl border border-rose-200 bg-rose-50 text-rose-700 px-4 py-3 text-sm">
                            {errorMsg}
                        </div>
                    </div>
                )}

                {/* Footer (fijo) */}
                <div className="shrink-0 border-t border-cyan-100 px-4 sm:px-6 py-4 bg-slate-50 rounded-b-none sm:rounded-b-3xl">
                    <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
                        <p className="text-xs text-slate-500 text-center sm:text-left">
                            Los campos marcados con <span className="text-rose-500">*</span> son obligatorios
                        </p>

                        <div className="flex flex-col-reverse sm:flex-row gap-3 w-full sm:w-auto">
                            <button
                                onClick={onClose}
                                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 transition-all duration-200 font-medium"
                            >
                                Cancelar
                            </button>

                            <button
                                onClick={handleSubmitWithValidation}
                                disabled={
                                    loading ||
                                    !formData.tipoTrabajo.trim() ||
                                    !formData.equipoId ||
                                    !formData.estadoEquipo ||
                                    !formData.tecnicoId ||
                                    !formData.entidadId ||
                                    !formData.descripcion.trim() ||
                                    (formData.area === "salida" && !(formData.detalleTrabajo ?? "").trim()) ||
                                    (
                                        formData.area === "salida" &&
                                        (
                                            !formData.destinoEquipo ||
                                            formData.destinoEquipo === "SIN_DEFINIR"
                                        )
                                    )
                                }
                                className={`w-full sm:w-auto px-6 py-2.5 rounded-xl text-white font-medium transition-all duration-200 ${loading
                                    ? "bg-cyan-400 cursor-not-allowed"
                                    : "bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-700 hover:to-blue-700 shadow-lg hover:shadow-xl"
                                    } disabled:opacity-50 disabled:cursor-not-allowed`}
                            >
                                {loading ? (
                                    <span className="flex items-center justify-center gap-2">
                                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                        Procesando...
                                    </span>
                                ) : (
                                    buttonLabel
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            </motion.div>
        </div>
    );
};