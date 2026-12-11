// src/host/OrdenesTaller.tsx
import React, { useEffect, useMemo, useState } from "react";

// ICONS
import {
    ReloadOutlined,
    EyeOutlined,
    PrinterOutlined,
    DeleteOutlined,
    ToolOutlined,
    PlusOutlined,
    CheckCircleOutlined,
    CloseCircleOutlined,
    EditOutlined,
    SwapOutlined,
    HistoryOutlined
} from "@ant-design/icons";
import { MailOutlined, InfoCircleOutlined } from "@ant-design/icons";
import { motion } from "framer-motion";

import { DatePicker, Select, Pagination, Tooltip } from "antd";

import dayjs from "dayjs";

// TYPES    
import type {
    OrigenGestioo,
    Prioridad,
    Area,
    TipoEquipoValue,
    OrdenFormData,
    EntidadGestioo,
    EquipoGestioo,
    DetalleTrabajoGestioo,
    Tecnico,
    EstadoEquipo,
    DestinoEquipoTaller,
} from "../components/modals-gestioo/types";

// TYPES
import {
    normalizeArea,
    normalizeEstado,
    TipoEquipo,
    TipoEquipoLabel,
    EstadoEquipoLabel,
    EstadoEquipoColor,
    DestinoEquipoTallerLabel,
    DestinoEquipoTallerColor,
    DestinoEquipoTallerOptions,
} from "../components/modals-gestioo/types";

// PDF
import { handlePrint } from "../components/modals-gestioo/pdf";

// MODALS
import { ModalEditarEquipo } from "../components/modals-gestioo/EditEquipo";
import { ModalNuevoEquipo } from "../components/modals-gestioo/ModalNuevoEquipo";
import { ModalNuevaEntidad } from "../components/modals-gestioo/ModalNuevaEntidad";
import { ModalOrden } from "../components/modals-gestioo/ModalOrden";
import { ModalEditarEntidad } from "../components/modals-gestioo/ModalEditarEntidad";
import { ModalPreviewOrden } from "../components/modals-gestioo/ModalPreviewOrden";
import SendOrdenModal from "../components/modals-gestioo/SendOrdenModal";
import { ModalHistorialOrden } from "../components/modals-gestioo/ModalHistorialOrden";

import { http } from "../service/http";

import { useAuth } from "../components/hooks/useAuth"

import {
    PDF_ORIGEN_DATA,
    type PdfOrigenKey,
} from "../components/modals-gestioo/pdfOrigen";

/* ===== Helpers de mapeo ===== */
const areaToApi = (a: Area) =>
    a === "entrada" ? "ENTRADA" : a === "domicilio" ? "DOMICILIO" : "SALIDA";

const prioridadToApi = (p: Prioridad) => (p === "baja" ? "BAJA" : p === "alta" ? "ALTA" : "NORMAL");

const estadoToApi = (e: string) => {
    switch (e) {
        case "pendiente":
            return "PENDIENTE";
        case "completada":
            return "FINALIZADO";
        case "cancelada":
            return "CANCELADO";
        default:
            return "PENDIENTE";
    }
};

const estadoEquipoDefaultPorArea = (area: Area): EstadoEquipo => {
    if (area === "salida") return "ACTIVO";
    return "EN_RIDS";
};

const obtenerEstadoEquipoSeleccionado = (
    equipoId: string,
    equipos: EquipoGestioo[]
): EstadoEquipo | "" => {
    if (!equipoId) return "";

    const equipo = equipos.find(
        (eq) => String(eq.id_equipo) === String(equipoId)
    );

    return equipo?.estado ?? "";
};

const safeLower = (v: unknown) => String(v ?? "").toLowerCase();

/* ===== Helpers de validación ===== */
const validarOrdenParaImprimir = (
    o: DetalleTrabajoGestioo
): string | null => {
    if (!o.entidad) return "La orden no tiene una entidad asociada";
    if (!o.equipo) return "La orden no tiene un equipo asociado";
    if (!o.fecha) return "La orden no tiene una fecha válida";
    return null;
};

/* ===== Fecha local Chile (compatible con datetime-local) ===== */
const getDateTimeLocalCL = () => {
    const now = new Date();
    const offset = now.getTimezoneOffset();
    const local = new Date(now.getTime() - offset * 60000);
    return local.toISOString().slice(0, 16);
};

const toDateTimeLocal = (date: string | Date) => {
    const d = new Date(date);
    const offset = d.getTimezoneOffset();
    const local = new Date(d.getTime() - offset * 60000);
    return local.toISOString().slice(0, 16);
};

const toStartOfDay = (value: string) => {
    const date = new Date(`${value}T00:00:00`);
    date.setHours(0, 0, 0, 0);
    return date;
};

const toEndOfDay = (value: string) => {
    const date = new Date(`${value}T23:59:59`);
    date.setHours(23, 59, 59, 999);
    return date;
};

// Componente principal
const OrdenesTaller: React.FC = () => {

    const { isCliente } = useAuth();

    const [origenPdf, setOrigenPdf] = useState<PdfOrigenKey>("RIDS");

    const [printOrigenOpen, setPrintOrigenOpen] = useState(false);
    const [ordenPendientePrint, setOrdenPendientePrint] =
        useState<DetalleTrabajoGestioo | null>(null);

    const [generandoPdf, setGenerandoPdf] = useState(false);

    const [ordenes, setOrdenes] = useState<DetalleTrabajoGestioo[]>([]);
    const [loading, setLoading] = useState(false);

    const existeSalidaParaGrupo = (
        orden: DetalleTrabajoGestioo
    ): boolean => {
        const grupoId =
            orden.ordenGrupoId ??
            orden.id;

        return ordenes.some(
            (item) =>
                (item.ordenGrupoId ?? item.id) === grupoId &&
                item.area === "SALIDA"
        );
    };

    // Función para duplicar orden a SALIDA
    const duplicarOrdenSalida = (
        orden: DetalleTrabajoGestioo
    ) => {
        const grupoId =
            orden.ordenGrupoId ??
            orden.id;

        const salidaExistente =
            ordenes.find(
                (item) =>
                    (item.ordenGrupoId ?? item.id) === grupoId &&
                    item.area === "SALIDA"
            );

        if (salidaExistente) {
            setToast({
                type: "error",
                message:
                    `La orden #${grupoId} ya tiene una salida registrada.`,
            });

            return;
        }

        // Guardamos la orden que se quiere sacar
        setOrdenPendienteSalida(orden);

        // Importante: obligamos a confirmar nuevamente el destino.
        // No heredamos silenciosamente el destino de la entrada.
        setDestinoSalida("SIN_DEFINIR");

        // La nota anterior puede servir como referencia.
        setDestinoSalidaNota(
            orden.destinoEquipoNota ?? ""
        );

        /* Lo realizado se escribe siempre en la salida (no se copia el análisis de entrada) */
        setTrabajoRealizadoSalida("");

        setSalidaOpen(true);
    };

    const confirmarOrdenSalida = async () => {
        if (!ordenPendienteSalida) return;

        if (
            !destinoSalida ||
            destinoSalida === "SIN_DEFINIR"
        ) {
            setToast({
                type: "error",
                message:
                    "Debe confirmar el destino del equipo antes de generar la salida.",
            });

            return;
        }

        if (!trabajoRealizadoSalida.trim()) {
            setToast({
                type: "error",
                message: "Debe detallar el trabajo realizado o el motivo de salida.",
            });

            return;
        }

        const orden = ordenPendienteSalida;

        const grupoId =
            orden.ordenGrupoId ??
            orden.id;

        // Volvemos a comprobar en frontend por seguridad/UX.
        const salidaExistente =
            ordenes.find(
                (item) =>
                    (item.ordenGrupoId ?? item.id) === grupoId &&
                    item.area === "SALIDA"
            );

        if (salidaExistente) {
            setSalidaOpen(false);
            setOrdenPendienteSalida(null);

            setToast({
                type: "error",
                message:
                    `La orden #${grupoId} ya tiene una salida registrada.`,
            });

            return;
        }

        try {
            setCreandoSalida(true);

            const payload = {
                tipoTrabajo:
                    orden.tipoTrabajo,

                descripcion:
                    orden.descripcion,

                detalleTrabajo:
                    trabajoRealizadoSalida.trim(),

                prioridad:
                    orden.prioridad,

                estado:
                    "COMPLETADA",

                notas:
                    orden.notas,

                area:
                    "SALIDA",

                ordenGrupoId:
                    grupoId,

                fecha:
                    new Date().toISOString(),

                fechaIngreso:
                    orden.fechaIngreso ??
                    orden.fecha,

                entidadId:
                    orden.entidad?.id ??
                    null,

                equipoId:
                    orden.equipo?.id_equipo ??
                    null,

                tecnicoId:
                    orden.tecnico?.id_tecnico ??
                    null,

                incluyeCargador:
                    orden.incluyeCargador ??
                    false,

                // Al salir normalmente vuelve a estar operativo.
                estadoEquipo:
                    destinoSalida === "VENTA" ||
                        destinoSalida === "VENTA_EMPRESA"
                        ? "VENDIDO"
                        : "ACTIVO",

                // Destino confirmado AHORA.
                destinoEquipo:
                    destinoSalida,

                destinoEquipoNota:
                    destinoSalidaNota.trim() ||
                    null,
            };

            await http.post(
                "/detalle-trabajo-gestioo",
                payload
            );

            setToast({
                type: "success",
                message:
                    `Salida de la orden #${grupoId} registrada correctamente.`,
            });

            setSalidaOpen(false);
            setOrdenPendienteSalida(null);
            setDestinoSalida("SIN_DEFINIR");
            setDestinoSalidaNota("");
            setTrabajoRealizadoSalida("");

            await fetchOrdenes();
        } catch (err: any) {
            console.error(
                "Error creando salida:",
                err
            );

            setToast({
                type: "error",
                message:
                    err?.response?.data?.error ??
                    err?.message ??
                    "No se pudo crear la orden de salida",
            });
        } finally {
            setCreandoSalida(false);
        }
    };

    const [paginaActual, setPaginaActual] = useState(1);
    const [ordenesPorPagina, setOrdenesPorPagina] = useState(10);

    const [previewOpen, setPreviewOpen] = useState(false);
    const [previewOrden, setPreviewOrden] = useState<DetalleTrabajoGestioo | null>(null);

    const [showSendModal, setShowSendModal] = useState(false);
    const [historialOrden, setHistorialOrden] =
        useState<DetalleTrabajoGestioo | null>(null);
    const [sendOrdenSelected, setSendOrdenSelected] = useState<DetalleTrabajoGestioo | null>(null);

    const [modalOpen, setModalOpen] = useState(false);
    const [editOpen, setEditOpen] = useState(false);
    const [selectedOrden, setSelectedOrden] = useState<DetalleTrabajoGestioo | null>(null);
    const [creating, setCreating] = useState(false);
    const [updating, setUpdating] = useState(false);
    const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

    const [entidades, setEntidades] = useState<EntidadGestioo[]>([]);
    const [equipos, setEquipos] = useState<EquipoGestioo[]>([]);

    const [busquedaEquipo, setBusquedaEquipo] = useState("");

    const [tecnicos, setTecnicos] = useState<Tecnico[]>([]);

    const [formData, setFormData] = useState<OrdenFormData>({
        tipoTrabajo: "",
        descripcion: "",
        prioridad: "normal",
        estado: "pendiente",
        notas: "",
        area: "entrada",
        fecha: getDateTimeLocalCL(),
        tipoEntidad: "EMPRESA",
        origenEntidad: "",
        entidadId: "",
        equipoId: "",
        estadoEquipo: "",
        incluyeCargador: false,
        destinoEquipo: "SIN_DEFINIR",
        destinoEquipoNota: "",
    });

    const [estadoFiltro, setEstadoFiltro] = useState<"todas" | "pendiente" | "completada" | "cancelada">("todas");
    const [areaFiltro, setAreaFiltro] = useState<"todas" | Area>("todas");
    const [origenFiltro, setOrigenFiltro] = useState<"todas" | OrigenGestioo>("todas");
    const [empresaFiltro, setEmpresaFiltro] = useState<string>("todas");
    const [tecnicoFiltro, setTecnicoFiltro] = useState<number | "todos">("todos");
    const [destinoFiltro, setDestinoFiltro] = useState<"todos" | DestinoEquipoTaller>("todos");
    const [fechaRangoFiltro, setFechaRangoFiltro] = useState<
        [dayjs.Dayjs | null, dayjs.Dayjs | null] | null
    >(null);

    /* ======= Fetch ======= */
    const fetchOrdenes = async () => {
        try {
            setLoading(true);
            const { data } = await http.get("/detalle-trabajo-gestioo");

            const lista = Array.isArray(data) ? data : data.data ?? data.items ?? [];
            lista.sort((a: any, b: any) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());
            setOrdenes(lista);
        } catch (e) {
            console.error("Error al cargar órdenes:", e);
            setToast({ type: "error", message: "Error al cargar las órdenes de trabajo" });
        } finally {
            setLoading(false);
        }
    };

    const fetchSelectData = async () => {
        try {
            const { data } = await http.get("/entidades");
            setEntidades(data.data ?? data.items ?? data ?? []);
        } catch (err) {
            console.error("Error cargando entidades:", err);
            setEntidades([]);
        }
    };

    useEffect(() => {
        fetchOrdenes();
        fetchSelectData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Cargar equipos con normalización de tipo para evitar problemas en el select
    useEffect(() => {
        const cargarEquipos = async () => {
            try {
                const { data } = await http.get("/equipos", {
                    params: { pageSize: 1000 }
                });

                const list = Array.isArray(data) ? data : data.items ?? [];

                const normalized = list.map((e: any) => ({
                    ...e,
                    tipo: (e.tipo ?? TipoEquipo.GENERICO) as TipoEquipoValue,
                }));

                setEquipos(normalized);
            } catch (e) {
                console.error("Error cargando equipos:", e);
                setEquipos([]);
            }
        };

        cargarEquipos();
    }, []);

    useEffect(() => {
        const toastTimer = setTimeout(() => setToast(null), 4000);
        return () => clearTimeout(toastTimer);
    }, [toast]);

    useEffect(() => {
        const cargarTecnicos = async () => {
            try {
                const { data } = await http.get("/tecnicos");

                const list = Array.isArray(data) ? data : data.items ?? [];
                setTecnicos(list.filter((t: Tecnico) => t.status));
            } catch (err) {
                console.error("Error cargando técnicos", err);
            }
        };

        cargarTecnicos();
    }, []);

    /* ======= Crear ======= */
    const handleCreate = async () => {
        if (!formData.tipoTrabajo.trim()) {
            setToast({ type: "error", message: "El tipo de trabajo es obligatorio" });
            return;
        }
        if (!formData.equipoId) {
            setToast({ type: "error", message: "Debe seleccionar un equipo asociado" });
            return;
        }
        if (!formData.tecnicoId) {
            setToast({ type: "error", message: "Debe seleccionar un técnico responsable" });
            return;
        }

        setCreating(true);

        // Nota: el backend maneja los campos faltantes con valores por defecto o nulos, pero aquí hacemos validaciones básicas para mejorar la experiencia del usuario y evitar errores comunes. El payload se construye con cuidado para asegurar que los datos estén en el formato esperado por la API, especialmente para campos como fecha y selectores. Cualquier error se captura y muestra al usuario mediante el sistema de toast. Después de crear la orden, se resetea el formulario, se cierra el modal y se recargan las órdenes para reflejar el nuevo registro.
        try {
            const payload = {
                tipoTrabajo: formData.tipoTrabajo.trim() || "General",
                descripcion: formData.descripcion.trim() || null,
                detalleTrabajo: (formData.detalleTrabajo ?? "").trim() || null,
                prioridad: prioridadToApi(formData.prioridad),
                estado: estadoToApi(formData.estado),
                notas: formData.notas || null,
                area: areaToApi(formData.area),
                fecha: formData.fecha ? new Date(formData.fecha).toISOString() : undefined,
                entidadId: Number(formData.entidadId),
                equipoId: Number(formData.equipoId),
                estadoEquipo: formData.estadoEquipo || null,
                tecnicoId: formData.tecnicoId ? Number(formData.tecnicoId) : null,
                incluyeCargador: formData.incluyeCargador,

                destinoEquipo: formData.destinoEquipo,
                destinoEquipoNota: formData.destinoEquipoNota.trim() || null,
            };

            await http.post("/detalle-trabajo-gestioo", payload);

            setToast({
                type: "success",
                message:
                    formData.area === "salida"
                        ? "Salida directa registrada"
                        : "Trabajo creado exitosamente",
            });

            setFormData({
                tipoTrabajo: "",
                descripcion: "",
                prioridad: "normal",
                estado: "pendiente",
                notas: "",
                area: "entrada",
                fecha: getDateTimeLocalCL(),
                tipoEntidad: "EMPRESA",
                origenEntidad: "TODOS",
                entidadId: "",
                equipoId: "",
                estadoEquipo: "",
                tecnicoId: "",
                incluyeCargador: false,
                destinoEquipo: "SIN_DEFINIR",
                destinoEquipoNota: "",
            });

            setModalOpen(false);
            fetchOrdenes();
        } catch (error) {
            console.error("❌ Error en frontend:", error);
            setToast({ type: "error", message: (error as Error).message || "Error al crear el trabajo" });
        } finally {
            setCreating(false);
        }
    };

    const openPreviewModal = (orden: DetalleTrabajoGestioo) => {
        setPreviewOrden(orden);
        setPreviewOpen(true);
    };

    /* ======= Editar ======= */
    const openEditModal = (o: DetalleTrabajoGestioo) => {
        setSelectedOrden(o);
        setFormData({
            tipoTrabajo: o.tipoTrabajo ?? "",
            descripcion: o.descripcion ?? "",
            detalleTrabajo: o.detalleTrabajo ?? "",
            prioridad: (o.prioridad?.toLowerCase() ?? "normal") as Prioridad,
            estado: normalizeEstado(o.estado),
            notas: o.notas ?? "",
            area: normalizeArea(o.area) as Area,
            fecha: o.fecha ? toDateTimeLocal(o.fecha) : getDateTimeLocalCL(),
            tipoEntidad: o.entidad?.tipo ?? "EMPRESA",
            origenEntidad: o.entidad?.origen ?? "",
            entidadId: String(o.entidad?.id ?? ""),
            equipoId: String(o.equipo?.id_equipo ?? ""),
            estadoEquipo:
                o.equipo?.estado ??
                estadoEquipoDefaultPorArea(normalizeArea(o.area) as Area),
            tecnicoId: o.tecnico?.id_tecnico ? String(o.tecnico.id_tecnico) : "",
            incluyeCargador: o.incluyeCargador ?? false,
            destinoEquipo: (o.destinoEquipo ?? "SIN_DEFINIR") as DestinoEquipoTaller,
            destinoEquipoNota: o.destinoEquipoNota ?? "",
        });
        setEditOpen(true);
    };

    // UPDATE
    const handleUpdate = async () => {
        if (!selectedOrden) return;

        if (!formData.tipoTrabajo.trim()) {
            setToast({ type: "error", message: "El tipo de trabajo es obligatorio" });
            return;
        }

        // Área original y nueva
        const originalArea = selectedOrden.area;
        const nuevaArea = areaToApi(formData.area);
        const grupoId =
            selectedOrden.ordenGrupoId ??
            selectedOrden.id;

        // ¿Debe duplicar a SALIDA?
        const debeDuplicar =
            originalArea !== "SALIDA" && nuevaArea === "SALIDA";

        if (debeDuplicar) {
            const salidaExistente =
                ordenes.find(
                    (item) =>
                        (item.ordenGrupoId ?? item.id) === grupoId &&
                        item.area === "SALIDA" &&
                        item.id !== selectedOrden.id
                );

            if (salidaExistente) {
                setToast({
                    type: "error",
                    message:
                        `La orden #${grupoId} ya tiene una salida registrada.`,
                });

                return;
            }
        }

        setUpdating(true);

        try {
            const payload = {
                tipoTrabajo: formData.tipoTrabajo,
                descripcion: formData.descripcion || null,
                detalleTrabajo: (formData.detalleTrabajo ?? "").trim() || null,
                prioridad: prioridadToApi(formData.prioridad),
                estado: estadoToApi(formData.estado),
                notas: formData.notas || null,
                area: nuevaArea,
                fecha: formData.fecha
                    ? new Date(formData.fecha).toISOString()
                    : undefined,
                entidadId: formData.entidadId ? Number(formData.entidadId) : null,
                equipoId: formData.equipoId ? Number(formData.equipoId) : null,
                estadoEquipo: formData.estadoEquipo || estadoEquipoDefaultPorArea(formData.area),
                tecnicoId: formData.tecnicoId ? Number(formData.tecnicoId) : null,
                incluyeCargador: formData.incluyeCargador,
                destinoEquipo: formData.destinoEquipo,
                destinoEquipoNota: formData.destinoEquipoNota.trim() || null,
                ordenGrupoId: grupoId,
                fechaIngreso:
                    selectedOrden.fechaIngreso ??
                    selectedOrden.fecha,
            };

            // DUPLICAR (ENTRADA → SALIDA)
            if (debeDuplicar) {
                await http.post("/detalle-trabajo-gestioo", payload);

                setToast({
                    type: "success",
                    message: "Orden de SALIDA creada correctamente",
                });
            } else {
                // ✏️ EDICIÓN NORMAL
                await http.put(`/detalle-trabajo-gestioo/${selectedOrden.id}`, payload);

                setToast({
                    type: "success",
                    message: "Orden actualizada correctamente",
                });
            }

            setEditOpen(false);
            fetchOrdenes();
        } catch (err: any) {
            console.error(
                "Error guardando orden:",
                err
            );

            setToast({
                type: "error",
                message:
                    err?.response?.data?.error ??
                    err?.message ??
                    "Error al guardar cambios",
            });
        } finally {
            setUpdating(false);
        }
    };

    /* ======= Eliminar ======= */
    const handleDelete = async (id: number) => {
        if (!confirm("¿Eliminar este trabajo?")) return;
        try {
            await http.delete(`/detalle-trabajo-gestioo/${id}`);

            setOrdenes((prev) => prev.filter((o) => o.id !== id));
            setToast({ type: "success", message: "Trabajo eliminado correctamente" });
        } catch {
            setToast({ type: "error", message: "Error al eliminar el trabajo" });
        }
    };

    /* ======= Filtrado base: empresa, técnico, origen y búsqueda ======= */
    const filteredBase = useMemo(() => {
        const q = safeLower(busquedaEquipo).trim();
        const qNumber = Number(busquedaEquipo);

        return ordenes.filter((o) => {
            const matchesOrigen =
                origenFiltro === "todas" ||
                o.entidad?.origen === origenFiltro;

            const matchesEmpresa =
                empresaFiltro === "todas" ||
                o.entidad?.nombre === empresaFiltro;

            const matchesTecnico =
                tecnicoFiltro === "todos" ||
                o.tecnico?.id_tecnico === tecnicoFiltro;

            const tipoLabel = o.equipo?.tipo
                ? safeLower(
                    TipoEquipoLabel[
                    o.equipo.tipo as TipoEquipoValue
                    ]
                )
                : "";

            const matchesBusquedaTexto =
                !q ||
                safeLower(o.entidad?.nombre).includes(q) ||
                safeLower(o.entidad?.rut).includes(q) ||
                safeLower(o.numeroOrden).includes(q) ||
                safeLower(o.tipoTrabajo).includes(q) ||
                safeLower(o.descripcion).includes(q) ||
                safeLower(o.equipo?.marca).includes(q) ||
                safeLower(o.equipo?.modelo).includes(q) ||
                safeLower(o.equipo?.serial).includes(q) ||
                safeLower(o.tecnico?.nombre).includes(q) ||
                tipoLabel.includes(q);

            const matchesOrdenId =
                Boolean(q) &&
                !Number.isNaN(qNumber) &&
                (
                    o.ordenGrupoId === qNumber ||
                    o.id === qNumber
                );

            return (
                matchesOrigen &&
                matchesEmpresa &&
                matchesTecnico &&
                (
                    matchesBusquedaTexto ||
                    matchesOrdenId
                )
            );
        });
    }, [
        ordenes,
        origenFiltro,
        empresaFiltro,
        tecnicoFiltro,
        busquedaEquipo,
    ]);

    /* ======= Filtrado final: estado y área sobre el filtro base ======= */
    const filtered = useMemo(() => {
        return filteredBase.filter((o) => {
            const matchesEstado =
                estadoFiltro === "todas" ||
                normalizeEstado(o.estado) === estadoFiltro;

            const matchesArea =
                areaFiltro === "todas" ||
                normalizeArea(o.area) === areaFiltro;

            const matchesDestino =
                destinoFiltro === "todos" ||
                (o.destinoEquipo ?? "SIN_DEFINIR") === destinoFiltro;

            const fechaOrden = o.fecha ? dayjs(o.fecha) : null;

            const fechaDesde = fechaRangoFiltro?.[0]?.startOf("day") ?? null;
            const fechaHasta = fechaRangoFiltro?.[1]?.endOf("day") ?? null;

            const matchesFecha =
                !fechaDesde ||
                !fechaHasta ||
                Boolean(
                    fechaOrden &&
                    fechaOrden.isAfter(fechaDesde.subtract(1, "millisecond")) &&
                    fechaOrden.isBefore(fechaHasta.add(1, "millisecond"))
                );

            return (
                matchesEstado &&
                matchesArea &&
                matchesDestino &&
                matchesFecha
            );
        });
    }, [
        filteredBase,
        estadoFiltro,
        areaFiltro,
        destinoFiltro,
        fechaRangoFiltro,
    ]);

    const ordenesPaginadas = useMemo(() => {
        const inicio = (paginaActual - 1) * ordenesPorPagina;
        const fin = inicio + ordenesPorPagina;

        return filtered.slice(inicio, fin);
    }, [filtered, paginaActual, ordenesPorPagina]);

    useEffect(() => {
        setPaginaActual(1);
    }, [
        busquedaEquipo,
        estadoFiltro,
        areaFiltro,
        origenFiltro,
        empresaFiltro,
        tecnicoFiltro,
        destinoFiltro,
        fechaRangoFiltro,
    ]);

    const [showNewEntidadModal, setShowNewEntidadModal] = useState(false);
    const [showNuevoEquipoModal, setShowNuevoEquipoModal] = useState(false);
    const [showEditEntidadModal, setShowEditEntidadModal] = useState(false);
    const [showEditEquipoModal, setShowEditEquipoModal] = useState(false);

    const [equipoEditando, setEquipoEditando] = useState<EquipoGestioo | null>(null);

    const [salidaOpen, setSalidaOpen] = useState(false);

    const [ordenPendienteSalida, setOrdenPendienteSalida] =
        useState<DetalleTrabajoGestioo | null>(null);

    const [destinoSalida, setDestinoSalida] =
        useState<DestinoEquipoTaller>("SIN_DEFINIR");

    const [destinoSalidaNota, setDestinoSalidaNota] =
        useState("");

    const [trabajoRealizadoSalida, setTrabajoRealizadoSalida] =
        useState("");

    const [creandoSalida, setCreandoSalida] =
        useState(false);

    const conteoPorEstado = useMemo(() => {
        const base = {
            todas: filteredBase.length,
            pendiente: 0,
            completada: 0,
            cancelada: 0,
        };

        filteredBase.forEach((o) => {
            const estado = normalizeEstado(o.estado) as keyof typeof base;

            if (base[estado] !== undefined) {
                base[estado]++;
            }
        });

        return base;
    }, [filteredBase]);

    const conteoPorArea = useMemo(() => {
        const base = {
            todas: filteredBase.length,
            entrada: 0,
            domicilio: 0,
            salida: 0,
        };

        filteredBase.forEach((o) => {
            const area = normalizeArea(o.area) as keyof typeof base;

            if (base[area] !== undefined) {
                base[area]++;
            }
        });

        return base;
    }, [filteredBase]);

    {/*
    const generarCotizacionDesdeOrden = async (orden: DetalleTrabajoGestioo) => {
        const numeroOrden = orden.numeroOrden;

        if (!numeroOrden) {
            setToast({
                type: "error",
                message: "Esta orden no tiene número de orden asignado"
            });
            return;
        }

        if (orden.cotizacionId) {
            setToast({
                type: "error",
                message: "Esta orden ya tiene una cotización asociada"
            });
            return;
        }

        if (!window.confirm(`¿Generar cotización desde la orden ${numeroOrden}?`)) return;

        try {
            const res = await fetch(
                `${API_URL}/detalle-trabajo-gestioo/ordenes/${numeroOrden}/generar-cotizacion`,
                {
                    method: "POST",
                    credentials: "include",
                }
            );

            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.error || "Error al generar cotización");
            }

            const data = await res.json();

            setToast({
                type: "success",
                message: "Cotización creada correctamente"
            });

            fetchOrdenes();

        } catch (error) {
            setToast({
                type: "error",
                message: (error as Error).message
            });
        }
    }; */}

    const abrirModalImpresion = (orden: DetalleTrabajoGestioo) => {
        const error = validarOrdenParaImprimir(orden);

        if (error) {
            setToast({
                type: "error",
                message: error,
            });
            return;
        }

        setOrdenPendientePrint(orden);
        setOrigenPdf("RIDS");
        setPrintOrigenOpen(true);
    };

    const confirmarImpresion = async () => {
        if (!ordenPendientePrint || generandoPdf) return;

        try {
            setGenerandoPdf(true);

            // Permite que React pinte el loading antes de iniciar la generación pesada
            await new Promise((resolve) => setTimeout(resolve, 50));

            await Promise.resolve(handlePrint(ordenPendientePrint, origenPdf));

            setPrintOrigenOpen(false);
            setOrdenPendientePrint(null);
        } catch (error) {
            console.error("Error al generar PDF:", error);

            setToast({
                type: "error",
                message: "No se pudo generar el PDF de la orden.",
            });
        } finally {
            setGenerandoPdf(false);
        }
    };

    // incluye múltiples filtros, acciones y modales. Se han aplicado estilos modernos con Tailwind CSS para lograr una apariencia limpia y profesional, y se han añadido animaciones suaves para mejorar la experiencia del usuario. La tabla de órdenes es completamente responsive y permite un scroll horizontal en pantallas pequeñas sin perder la estructura ni la usabilidad. Además, se han implementado contadores dinámicos en los filtros para mostrar la cantidad de órdenes en cada categoría, lo que facilita la navegación y el análisis rápido de la información.
    return (
        <div className="min-h-screen relative overflow-hidden bg-gradient-to-b from-white via-white to-cyan-50">
            {/* Fondo decorativo */}
            <div className="pointer-events-none absolute inset-0 -z-10">
                <div className="absolute inset-0 [background:radial-gradient(circle_at_1px_1px,rgba(14,165,233,0.08)_1px,transparent_0)_0_0/22px_22px]" />
                <div className="absolute -top-32 -left-32 w-[60vw] max-w-[520px] aspect-square rounded-full blur-3xl bg-gradient-to-br from-cyan-200 to-indigo-200 opacity-40" />
                <div className="absolute -bottom-40 -right-40 w-[65vw] max-w-[560px] aspect-square rounded-full blur-3xl bg-gradient-to-tr from-fuchsia-200 to-cyan-200 opacity-40" />
            </div>

            {/* Contenido principal */}
            <div className="px-4 sm:px-6 lg:px-8 max-w-[1800px] mx-auto mt-6">
                <div className="rounded-3xl border border-cyan-200 bg-white/80 backdrop-blur-xl shadow-sm p-6">
                    <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
                        <div>
                            <h1 className="text-3xl font-extrabold text-slate-900 flex items-center gap-2">
                                <ToolOutlined className="text-cyan-600" />
                                Órdenes de Taller
                            </h1>
                            <p className="text-slate-600 text-sm mt-1">Control y seguimiento de trabajos técnicos.</p>
                        </div>

                        {/* Acciones principales */}
                        <div className="flex flex-wrap gap-3">
                            {!isCliente && (
                                <button
                                    onClick={() => {
                                        setFormData({
                                            tipoTrabajo: "",
                                            descripcion: "",
                                            prioridad: "normal",
                                            estado: "pendiente",
                                            notas: "",
                                            area: "entrada",
                                            fecha: getDateTimeLocalCL(),
                                            tipoEntidad: "EMPRESA",
                                            origenEntidad: "",
                                            entidadId: "",
                                            equipoId: "",
                                            estadoEquipo: "",
                                            incluyeCargador: false,
                                            destinoEquipo: "SIN_DEFINIR",
                                            destinoEquipoNota: "",
                                        });
                                        setModalOpen(true);
                                    }}
                                    className="inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-sm font-medium text-white bg-gradient-to-tr from-emerald-600 to-cyan-600 hover:brightness-110 transition shadow"
                                >
                                    <PlusOutlined /> Nueva Orden
                                </button>
                            )}

                            <button
                                onClick={fetchOrdenes}
                                className="inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-sm font-medium text-cyan-800 border border-cyan-200 bg-white hover:bg-cyan-50 transition"
                            >
                                <ReloadOutlined /> Recargar
                            </button>
                        </div>
                    </div>

                    {/* Filtros rápidos */}
                    <div className="mt-4 flex flex-wrap gap-4 items-center">
                        <div className="mt-4">
                            <input
                                type="text"
                                placeholder="Buscar por entidad, N° orden, equipo, serie o técnico..."
                                value={busquedaEquipo}
                                onChange={(e) => setBusquedaEquipo(e.target.value)}
                                className="border border-cyan-200 rounded-xl px-4 py-2 text-sm w-full md:w-72 focus:ring-2 focus:ring-cyan-400"
                            />
                        </div>

                        {/* Estado */}
                        <div className="flex flex-wrap gap-2">
                            {(["todas", "pendiente", "completada", "cancelada"] as const).map(
                                (estado) => (
                                    <button
                                        key={estado}
                                        onClick={() => setEstadoFiltro(estado)}
                                        className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium transition border ${estadoFiltro === estado
                                            ? "bg-cyan-600 text-white border-cyan-600"
                                            : "bg-white text-cyan-700 border-cyan-200 hover:bg-cyan-50"
                                            }`}
                                    >
                                        <span>
                                            {estado === "todas"
                                                ? "Todas"
                                                : estado.charAt(0).toUpperCase() + estado.slice(1)}
                                        </span>

                                        <span
                                            className={`px-2 py-0.5 rounded-full text-xs font-semibold ${estadoFiltro === estado
                                                ? "bg-white/20 text-white"
                                                : "bg-cyan-100 text-cyan-700"
                                                }`}
                                        >
                                            {conteoPorEstado[estado]}
                                        </span>
                                    </button>
                                )
                            )}
                        </div>

                        {/* Área */}
                        <div className="flex flex-wrap gap-2">
                            {(["todas", "entrada", "domicilio", "salida"] as const).map(
                                (area) => (
                                    <button
                                        key={area}
                                        onClick={() => setAreaFiltro(area)}
                                        className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium transition border ${areaFiltro === area
                                            ? "bg-indigo-600 text-white border-indigo-600"
                                            : "bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50"
                                            }`}
                                    >
                                        <span>
                                            {area === "todas"
                                                ? "Todas"
                                                : area.charAt(0).toUpperCase() + area.slice(1)}
                                        </span>

                                        <span
                                            className={`px-2 py-0.5 rounded-full text-xs font-semibold ${areaFiltro === area
                                                ? "bg-white/20 text-white"
                                                : "bg-indigo-100 text-indigo-700"
                                                }`}
                                        >
                                            {conteoPorArea[area]}
                                        </span>
                                    </button>
                                )
                            )}
                        </div>

                        {/* Empresas*/}
                        {!isCliente && (
                            <>
                                <div className="min-w-[250px]">
                                    <Select
                                        showSearch
                                        placeholder="Filtrar por empresa"
                                        value={empresaFiltro}
                                        onChange={(value) => setEmpresaFiltro(value)}
                                        style={{ width: 250 }}
                                        optionFilterProp="label"
                                        size="middle"
                                        className="custom-empresa-select"
                                        options={[
                                            { value: "todas", label: "Todas las empresas" },
                                            ...Array.from(
                                                new Set(
                                                    ordenes
                                                        .map((o) => o.entidad?.nombre)
                                                        .filter(Boolean)
                                                )
                                            ).map((e) => ({
                                                value: e,
                                                label: e,
                                            })),
                                        ]}
                                    />
                                </div>

                                {/* Técnicos */}
                                <div className="min-w-[220px]">
                                    <Select
                                        placeholder="Todos los técnicos"
                                        value={tecnicoFiltro}
                                        onChange={(value) => setTecnicoFiltro(value)}
                                        style={{ width: 220 }}
                                        options={[
                                            { value: "todos", label: "Todos los técnicos" },
                                            ...tecnicos.map((t) => ({
                                                value: t.id_tecnico,
                                                label: t.nombre,
                                            })),
                                        ]}
                                    />
                                </div>

                                {/* Destino */}
                                <div className="min-w-[220px]">
                                    <Select
                                        placeholder="Todos los destinos"
                                        value={destinoFiltro}
                                        onChange={(value) => setDestinoFiltro(value)}
                                        style={{ width: 220 }}
                                        options={[
                                            { value: "todos", label: "Todos los destinos" },
                                            ...DestinoEquipoTallerOptions,
                                        ]}
                                    />
                                </div>

                                {/* Rango de fechas */}
                                <div className="min-w-[280px]">
                                    <DatePicker.RangePicker
                                        value={fechaRangoFiltro}
                                        onChange={(dates) => {
                                            setFechaRangoFiltro(
                                                dates
                                                    ? [dates[0], dates[1]]
                                                    : null
                                            );
                                        }}
                                        format="DD/MM/YYYY"
                                        placeholder={["Desde", "Hasta"]}
                                        style={{ width: 280 }}
                                        allowClear
                                    />
                                </div>

                                {fechaRangoFiltro && (
                                    <button
                                        type="button"
                                        onClick={() => setFechaRangoFiltro(null)}
                                        className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-50"
                                    >
                                        Limpiar fechas
                                    </button>
                                )}
                            </>
                        )}
                    </div>
                </div>

                {/* Tabla */}
                <section className="mt-6 rounded-3xl border border-cyan-200 bg-white shadow-sm">
                    {/* Contenedor con scroll horizontal - ESTO ES CLAVE */}
                    <div className="overflow-x-auto rounded-3xl">
                        <table className="min-w-full text-sm">
                            <thead className="bg-gradient-to-r from-cyan-50 to-indigo-50 border-b border-cyan-200 text-slate-800">
                                <tr>
                                    {[
                                        "ID",
                                        "Tipo Trabajo",
                                        "Estado",
                                        "Área",
                                        "Equipo",
                                        "Estado equipo",
                                        "Destino",
                                        "Empresa",
                                        "Técnico",
                                        "Fecha ingreso",
                                        "Acciones",
                                    ].map((h) => (
                                        <th
                                            key={h}
                                            className={`text-left px-4 py-3 font-semibold whitespace-nowrap ${h === "Acciones" ? "w-40" :
                                                h === "Tipo Trabajo" ? "w-48" :  // NUEVO
                                                    h === "ID" ? "w-12" :
                                                        h === "Prioridad" || h === "Estado" || h === "Área" ? "w-28" : ""
                                                }`}
                                        >
                                            {h}
                                        </th>
                                    ))}
                                </tr>
                            </thead>

                            {/* Cuerpo de la tabla */}
                            <tbody>
                                {loading ? (
                                    <tr>
                                        <td colSpan={11} className="py-10 text-center text-slate-500">
                                            Cargando...
                                        </td>
                                    </tr>
                                ) : filtered.length === 0 ? (
                                    <tr>
                                        <td colSpan={11} className="py-10 text-center text-slate-500">
                                            Sin resultados.
                                        </td>
                                    </tr>
                                ) : (
                                    // Listado de órdenes
                                    ordenesPaginadas.map((o) => {

                                        // Determinar fecha a mostrar según área
                                        const fechaMostrar = o.fecha;

                                        // Render fila
                                        return (
                                            <tr
                                                key={o.id}
                                                className="border-t border-cyan-100 odd:bg-white even:bg-slate-50/40 hover:bg-cyan-50/60"
                                            >
                                                {/* ID */}
                                                <td className="px-4 py-3 w-16 align-middle">
                                                    <div className="flex flex-col leading-tight">
                                                        <span className="font-semibold text-slate-800">
                                                            #{o.ordenGrupoId ?? o.id}
                                                        </span>
                                                        <span className="text-xs text-slate-400 italic">
                                                            {o.area === "SALIDA" ? "Salida" : "Ingreso"}
                                                        </span>
                                                    </div>
                                                </td>

                                                {/* Tipo trabajo */}
                                                <td className="px-4 py-3 w-48 max-w-[12rem] align-middle" title={o.tipoTrabajo}>
                                                    <p className="line-clamp-3 text-sm text-slate-700">
                                                        {o.tipoTrabajo}
                                                    </p>
                                                    {o.descripcion && (
                                                        <p className="line-clamp-2 text-xs text-slate-400 mt-0.5">
                                                            {o.descripcion}
                                                        </p>
                                                    )}
                                                </td>

                                                {/* Estado */}
                                                <td className="px-4 py-3 w-28 align-middle">
                                                    <span
                                                        className={`px-2 py-0.5 rounded-full text-sm font-semibold ring-1 ${normalizeEstado(o.estado) === "completada"
                                                            ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                                                            : normalizeEstado(o.estado) === "cancelada"
                                                                ? "bg-rose-50 text-rose-700 ring-rose-200"
                                                                : "bg-amber-50 text-amber-700 ring-amber-200"
                                                            }`}
                                                    >
                                                        {normalizeEstado(o.estado)}
                                                    </span>
                                                </td>

                                                {/* Área */}
                                                <td className="px-4 py-3 w-28 align-middle">
                                                    <span
                                                        className={`px-2 py-0.5 rounded-full text-sm font-semibold ring-1 ${o.area === "ENTRADA"
                                                            ? "bg-sky-50 text-sky-700 ring-sky-200"
                                                            : o.area === "DOMICILIO"
                                                                ? "bg-amber-50 text-amber-700 ring-amber-200"
                                                                : "bg-emerald-50 text-emerald-700 ring-emerald-200"
                                                            }`}
                                                    >
                                                        {normalizeArea(o.area)}
                                                    </span>
                                                </td>

                                                {/* Equipo */}
                                                <td className="px-4 py-3 align-middle">
                                                    {o.equipo
                                                        ? `${o.equipo.marca} ${o.equipo.modelo}`
                                                        : "—"}
                                                </td>

                                                <td className="px-4 py-3 align-middle">
                                                    {o.equipo?.estado ? (
                                                        <span
                                                            className={`px-2 py-0.5 rounded-full text-xs font-semibold ring-1 ${EstadoEquipoColor[o.equipo.estado] ??
                                                                "bg-slate-50 text-slate-700 ring-slate-200"
                                                                }`}
                                                        >
                                                            {EstadoEquipoLabel[o.equipo.estado] ?? o.equipo.estado}
                                                        </span>
                                                    ) : (
                                                        <span className="text-slate-400 italic">Sin estado</span>
                                                    )}
                                                </td>

                                                <td className="px-4 py-3 align-middle">
                                                    {o.destinoEquipo ? (
                                                        <span
                                                            className={`px-2 py-0.5 rounded-full text-xs font-semibold ring-1 ${DestinoEquipoTallerColor[o.destinoEquipo] ??
                                                                "bg-slate-50 text-slate-600 ring-slate-200"
                                                                }`}
                                                        >
                                                            {DestinoEquipoTallerLabel[o.destinoEquipo] ?? o.destinoEquipo}
                                                        </span>
                                                    ) : (
                                                        <span className="text-slate-400 italic">Sin definir</span>
                                                    )}

                                                    {o.destinoEquipoNota && (
                                                        <p className="text-[11px] text-slate-400 mt-1 line-clamp-1">
                                                            {o.destinoEquipoNota}
                                                        </p>
                                                    )}
                                                </td>

                                                {/* Empresa */}
                                                <td className="px-4 py-3 align-middle">
                                                    {o.entidad?.nombre ?? "—"}
                                                </td>

                                                {/* Cotización 
                                                <td className="px-4 py-3 align-middle">
                                                    {o.cotizacion ? (
                                                        <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-purple-50 text-purple-700 ring-1 ring-purple-200">
                                                            #{o.cotizacion.id} - {o.cotizacion.estado}
                                                        </span>
                                                    ) : (
                                                        <span className="text-slate-400 italic text-xs">
                                                            Sin cotizar
                                                        </span>
                                                    )}
                                                </td> */}

                                                {/* Técnico */}
                                                <td className="px-4 py-3 align-middle">
                                                    {o.tecnico ? (
                                                        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
                                                            {o.tecnico.nombre}
                                                        </span>
                                                    ) : (
                                                        <span className="text-slate-400 italic">
                                                            Sin asignar
                                                        </span>
                                                    )}
                                                </td>

                                                {/* Fecha ingreso / salida */}
                                                <td className="px-4 py-3 whitespace-nowrap text-slate-700 align-middle text-center">
                                                    <div className="flex flex-col leading-tight">
                                                        <span className="font-medium">
                                                            {fechaMostrar
                                                                ? new Date(fechaMostrar).toLocaleDateString(
                                                                    "es-CL",
                                                                    {
                                                                        day: "2-digit",
                                                                        month: "2-digit",
                                                                        year: "numeric",
                                                                    }
                                                                )
                                                                : "—"}
                                                        </span>

                                                        <span className="text-xs text-slate-500">
                                                            {fechaMostrar
                                                                ? new Date(fechaMostrar).toLocaleTimeString(
                                                                    "es-CL",
                                                                    {
                                                                        hour: "2-digit",
                                                                        minute: "2-digit",
                                                                        hour12: false,
                                                                    }
                                                                )
                                                                : ""}
                                                        </span>

                                                        <span className="text-[13px] text-slate-400 italic">
                                                            {o.area === "SALIDA"
                                                                ? "Salida"
                                                                : "Ingreso"}
                                                        </span>
                                                    </div>
                                                </td>

                                                {/* Acciones */}
                                                <td className="px-4 py-3 min-w-[180px] whitespace-nowrap align-middle">
                                                    <div className="flex gap-2 justify-center items-center">
                                                        <button
                                                            onClick={() => openPreviewModal(o)}
                                                            className="rounded-lg border border-slate-200 bg-white text-slate-700 p-2 hover:bg-slate-50"
                                                            title="Ver orden"
                                                        >
                                                            <EyeOutlined />
                                                        </button>
                                                        {!isCliente && (
                                                            <>
                                                                <button
                                                                    onClick={() => openEditModal(o)}
                                                                    className="rounded-lg border border-cyan-200 bg-white/90 text-cyan-800 p-2 hover:bg-cyan-50"
                                                                    title="Editar orden"
                                                                >
                                                                    <EditOutlined />
                                                                </button>

                                                                <button
                                                                    onClick={() => setHistorialOrden(o)}
                                                                    className="rounded-lg border border-slate-200 bg-white text-slate-700 p-2 hover:bg-slate-50"
                                                                    title="Historial de la orden"
                                                                >
                                                                    <HistoryOutlined />
                                                                </button>

                                                                {o.area !== "SALIDA" &&
                                                                    !existeSalidaParaGrupo(o) && (
                                                                        <button
                                                                            onClick={() =>
                                                                                duplicarOrdenSalida(o)
                                                                            }
                                                                            className="rounded-lg border border-emerald-200 text-emerald-700 p-2 hover:bg-emerald-50"
                                                                            title="Generar orden de salida"
                                                                        >
                                                                            <SwapOutlined />
                                                                        </button>
                                                                    )}
                                                            </>
                                                        )}

                                                        <button
                                                            onClick={() => abrirModalImpresion(o)}
                                                            disabled={generandoPdf}
                                                            className="rounded-lg border border-indigo-200 text-indigo-700 p-2 hover:bg-indigo-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
                                                            title="Imprimir orden"
                                                        >
                                                            <PrinterOutlined />
                                                        </button>
                                                        <button
                                                            onClick={() => {
                                                                // abrir modal de envío
                                                                setSendOrdenSelected(o);
                                                                setShowSendModal(true);
                                                            }}
                                                            className="rounded-lg border border-cyan-200 text-cyan-700 p-2 hover:bg-cyan-50"
                                                            title="Enviar orden por correo"
                                                        >
                                                            <MailOutlined />
                                                        </button>
                                                        {/*
                                                        {o.area !== "SALIDA" && (
                                                            <button
                                                                onClick={() => generarCotizacionDesdeOrden(o)}
                                                                className="rounded-lg border border-purple-200 text-purple-700 p-2 hover:bg-purple-50"
                                                                title="Generar cotización"
                                                            >
                                                                <FileTextOutlined />
                                                            </button>
                                                        )} */}

                                                        {!isCliente && (
                                                            <>

                                                                <button
                                                                    onClick={() => handleDelete(o.id)}
                                                                    className="rounded-lg border border-rose-200 text-rose-700 p-2 hover:bg-rose-50"
                                                                    title="Eliminar orden"
                                                                >
                                                                    <DeleteOutlined />
                                                                </button>
                                                            </>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>

                        </table>
                    </div>
                    <div className="flex flex-col gap-3 border-t border-cyan-100 bg-slate-50/60 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="text-sm text-slate-500">
                            Mostrando{" "}
                            <span className="font-semibold text-slate-700">
                                {filtered.length === 0
                                    ? 0
                                    : (paginaActual - 1) * ordenesPorPagina + 1}
                            </span>{" "}
                            a{" "}
                            <span className="font-semibold text-slate-700">
                                {Math.min(
                                    paginaActual * ordenesPorPagina,
                                    filtered.length
                                )}
                            </span>{" "}
                            de{" "}
                            <span className="font-semibold text-slate-700">
                                {filtered.length}
                            </span>{" "}
                            órdenes
                        </div>

                        <Pagination
                            current={paginaActual}
                            pageSize={ordenesPorPagina}
                            total={filtered.length}
                            showSizeChanger
                            pageSizeOptions={["10", "20", "50", "100"]}
                            onChange={(page, pageSize) => {
                                setPaginaActual(page);
                                setOrdenesPorPagina(pageSize);
                            }}
                            onShowSizeChange={(_current, size) => {
                                setPaginaActual(1);
                                setOrdenesPorPagina(size);
                            }}
                        />
                    </div>
                </section>
            </div>

            {previewOpen && previewOrden && (
                <ModalPreviewOrden
                    orden={previewOrden}
                    onClose={() => {
                        setPreviewOpen(false);
                        setPreviewOrden(null);
                    }}
                    onPrint={() => abrirModalImpresion(previewOrden)}
                />
            )}

            {!isCliente && historialOrden && (
                <ModalHistorialOrden
                    ordenId={historialOrden.id}
                    ordenNumero={historialOrden.ordenGrupoId ?? historialOrden.id}
                    onClose={() => setHistorialOrden(null)}
                />
            )}

            {showSendModal && (
                <SendOrdenModal
                    show={showSendModal}
                    onClose={() => { setShowSendModal(false); setSendOrdenSelected(null); }}
                    orden={sendOrdenSelected}
                />
            )}

            {salidaOpen && ordenPendienteSalida && (
                <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 px-4">
                    <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl border border-slate-200">

                        {/* Header */}
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <h2 className="text-lg font-bold text-slate-900">
                                    Confirmar salida del equipo
                                </h2>

                                <p className="text-sm text-slate-500 mt-1">
                                    Confirma el destino del equipo antes de registrar
                                    su salida del taller.
                                </p>
                            </div>

                            <button
                                type="button"
                                disabled={creandoSalida}
                                onClick={() => {
                                    setSalidaOpen(false);
                                    setOrdenPendienteSalida(null);
                                    setDestinoSalida("SIN_DEFINIR");
                                    setDestinoSalidaNota("");
                                }}
                                className="text-slate-400 hover:text-slate-700 disabled:opacity-50"
                            >
                                ×
                            </button>
                        </div>

                        {/* Resumen */}
                        <div className="mt-5 rounded-xl border border-cyan-100 bg-cyan-50 p-4">
                            <div className="grid grid-cols-2 gap-3 text-sm">

                                <div>
                                    <span className="block text-xs text-slate-500">
                                        Orden
                                    </span>

                                    <span className="font-semibold text-slate-800">
                                        #
                                        {ordenPendienteSalida.ordenGrupoId ??
                                            ordenPendienteSalida.id}
                                    </span>
                                </div>

                                <div>
                                    <span className="block text-xs text-slate-500">
                                        Empresa
                                    </span>

                                    <span className="font-semibold text-slate-800">
                                        {ordenPendienteSalida.entidad?.nombre ?? "—"}
                                    </span>
                                </div>

                                <div className="col-span-2">
                                    <span className="block text-xs text-slate-500">
                                        Equipo
                                    </span>

                                    <span className="font-semibold text-slate-800">
                                        {ordenPendienteSalida.equipo
                                            ? `${ordenPendienteSalida.equipo.marca} ${ordenPendienteSalida.equipo.modelo}`
                                            : "—"}
                                    </span>

                                    {ordenPendienteSalida.equipo?.serial && (
                                        <span className="block text-xs text-slate-500 mt-0.5">
                                            S/N: {ordenPendienteSalida.equipo.serial}
                                        </span>
                                    )}
                                </div>

                            </div>
                        </div>

                        {/* Destino */}
                        <div className="mt-5">
                            <label className="block text-sm font-semibold text-slate-700 mb-2">
                                Destino del equipo
                                <span className="text-rose-500"> *</span>
                                <Tooltip zIndex={10000} title="Hacia dónde va efectivamente el equipo al salir del taller. Queda en el historial de salida.">
                                    <InfoCircleOutlined className="ml-1 text-slate-400 cursor-help" />
                                </Tooltip>
                            </label>

                            <Select
                                value={
                                    destinoSalida === "SIN_DEFINIR"
                                        ? undefined
                                        : destinoSalida
                                }
                                onChange={(value) =>
                                    setDestinoSalida(
                                        value as DestinoEquipoTaller
                                    )
                                }
                                style={{
                                    width: "100%",
                                }}
                                placeholder="Seleccionar destino..."
                                getPopupContainer={(triggerNode) => triggerNode.parentElement!}
                                options={DestinoEquipoTallerOptions.filter(
                                    (option) =>
                                        option.value !== "SIN_DEFINIR"
                                )}
                            />

                            <p className="mt-2 text-xs text-slate-500">
                                Este destino quedará registrado en el historial
                                de salida del equipo.
                            </p>
                        </div>

                        {/* Trabajo realizado / motivo de salida (obligatorio) */}
                        <div className="mt-4">
                            <label className="block text-sm font-semibold text-slate-700 mb-2">
                                Trabajo realizado / motivo de salida <span className="text-rose-500">*</span>
                                <Tooltip zIndex={10000} title="Qué se hizo en el taller (reparaciones, repuestos, instalaciones) o por qué el equipo sale sin reparar. Se imprime en el PDF de la orden.">
                                    <InfoCircleOutlined className="ml-1 text-slate-400 cursor-help" />
                                </Tooltip>
                            </label>

                            <textarea
                                value={trabajoRealizadoSalida}
                                onChange={(e) =>
                                    setTrabajoRealizadoSalida(
                                        e.target.value
                                    )
                                }
                                rows={4}
                                placeholder="Ej: Se reemplazó el disco por SSD 480 GB y se reinstaló Windows..."
                                className="w-full resize-none rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
                            />
                        </div>

                        {/* Nota */}
                        <div className="mt-4">
                            <label className="block text-sm font-semibold text-slate-700 mb-2">
                                Observación del destino
                                <Tooltip zIndex={10000} title="Detalle del destino: quién retira o recibe, sucursal, comprador, motivo de la baja, etc.">
                                    <InfoCircleOutlined className="ml-1 text-slate-400 cursor-help" />
                                </Tooltip>
                            </label>

                            <textarea
                                value={destinoSalidaNota}
                                onChange={(e) =>
                                    setDestinoSalidaNota(
                                        e.target.value
                                    )
                                }
                                rows={3}
                                placeholder="Ej: Equipo entregado al cliente Juan Pérez..."
                                className="w-full resize-none rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
                            />
                        </div>

                        {/* Advertencia */}
                        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
                            <p className="text-xs text-amber-800">
                                Al confirmar, se registrará la salida del equipo y
                                la orden de ingreso quedará cerrada.
                            </p>
                        </div>

                        {/* Acciones */}
                        <div className="mt-6 flex justify-end gap-3">
                            <button
                                type="button"
                                disabled={creandoSalida}
                                onClick={() => {
                                    setSalidaOpen(false);
                                    setOrdenPendienteSalida(null);
                                    setDestinoSalida("SIN_DEFINIR");
                                    setDestinoSalidaNota("");
                                }}
                                className="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                            >
                                Cancelar
                            </button>

                            <button
                                type="button"
                                disabled={
                                    creandoSalida ||
                                    destinoSalida === "SIN_DEFINIR" ||
                                    !trabajoRealizadoSalida.trim()
                                }
                                onClick={confirmarOrdenSalida}
                                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {creandoSalida ? (
                                    <>
                                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                                        Registrando...
                                    </>
                                ) : (
                                    <>
                                        <SwapOutlined />
                                        Confirmar salida
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {printOrigenOpen && ordenPendientePrint && (
                <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 px-4">
                    <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200">
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <h2 className="text-lg font-bold text-slate-900">
                                    Seleccionar origen del PDF
                                </h2>
                                <p className="text-sm text-slate-500 mt-1">
                                    Elige la empresa emisora antes de imprimir la orden.
                                </p>
                            </div>

                            <button
                                onClick={() => {
                                    if (generandoPdf) return;

                                    setPrintOrigenOpen(false);
                                    setOrdenPendientePrint(null);
                                }}
                                disabled={generandoPdf}
                                className="text-slate-400 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
                                title="Cerrar"
                            >
                                ×
                            </button>
                        </div>

                        <div className="mt-5">
                            <label className="block text-sm font-medium text-slate-700 mb-2">
                                Empresa emisora
                            </label>

                            <select
                                value={origenPdf}
                                onChange={(e) => setOrigenPdf(e.target.value as PdfOrigenKey)}
                                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
                            >
                                <option value="RIDS">
                                    {PDF_ORIGEN_DATA.RIDS.nombre}
                                </option>

                                <option value="ECONNET">
                                    {PDF_ORIGEN_DATA.ECONNET.nombre}
                                </option>

                                <option value="OTRO">
                                    Usar datos del cliente
                                </option>
                            </select>

                            <p className="mt-2 text-xs text-slate-400">
                                Esto solo cambia el encabezado y datos de empresa del PDF.
                            </p>
                            <p className="mt-2 text-xs text-slate-400">
                                La generación del PDF puede tardar unos segundos, por favor espera sin cerrar esta ventana...
                            </p>
                        </div>

                        <div className="mt-6 flex justify-end gap-3">
                            <button
                                onClick={() => {
                                    if (generandoPdf) return;

                                    setPrintOrigenOpen(false);
                                    setOrdenPendientePrint(null);
                                }}
                                disabled={generandoPdf}
                                className={`rounded-xl border border-slate-200 px-4 py-2 text-sm ${generandoPdf
                                    ? "text-slate-400 cursor-not-allowed opacity-60"
                                    : "text-slate-700 hover:bg-slate-50"
                                    }`}
                            >
                                Cancelar
                            </button>

                            <button
                                onClick={confirmarImpresion}
                                disabled={generandoPdf}
                                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium text-white transition ${generandoPdf
                                    ? "bg-indigo-400 cursor-not-allowed opacity-70"
                                    : "bg-indigo-600 hover:bg-indigo-700"
                                    }`}
                            >
                                {generandoPdf ? (
                                    <>
                                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                                        Generando PDF...
                                    </>
                                ) : (
                                    <>
                                        <PrinterOutlined />
                                        Imprimir
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ===== Modal Crear ===== */}
            {!isCliente && modalOpen && (
                <ModalOrden
                    key="create-modal"
                    title="Nueva Orden de Trabajo"
                    isEditing={false}
                    onClose={() => setModalOpen(false)}
                    formData={formData}
                    setFormData={setFormData}
                    equipos={equipos}
                    entidades={entidades}
                    onSubmit={handleCreate}
                    loading={creating}
                    buttonLabel="Crear"
                    setShowNewEntidadModal={setShowNewEntidadModal}
                    setShowNuevoEquipoModal={setShowNuevoEquipoModal}
                    setShowEditEntidadModal={setShowEditEntidadModal}
                    setShowEditEquipoModal={setShowEditEquipoModal}
                    setEntidades={setEntidades}
                    setEquipoEditando={setEquipoEditando}

                    tecnicos={tecnicos}
                />
            )}

            {/* ===== Modal Editar ===== */}
            {!isCliente && editOpen && selectedOrden && (
                <ModalOrden
                    key={`edit-modal-${selectedOrden.id}`}
                    title={`Editar Orden #${selectedOrden.ordenGrupoId ?? selectedOrden.id}`}
                    isEditing={true}
                    originalArea={normalizeArea(selectedOrden.area) as Area}
                    onClose={() => setEditOpen(false)}
                    formData={formData}
                    setFormData={setFormData}
                    equipos={equipos}
                    entidades={entidades}
                    onSubmit={handleUpdate}
                    loading={updating}
                    buttonLabel="Guardar cambios"
                    setShowNewEntidadModal={setShowNewEntidadModal}
                    setShowNuevoEquipoModal={setShowNuevoEquipoModal}
                    setShowEditEntidadModal={setShowEditEntidadModal}
                    setShowEditEquipoModal={setShowEditEquipoModal}
                    setEntidades={setEntidades}
                    setEquipoEditando={setEquipoEditando}

                    tecnicos={tecnicos}
                />
            )}

            {/* ===== Modales Entidad/Equipo ===== */}
            {showNewEntidadModal && (
                <ModalNuevaEntidad
                    tipoEntidad={formData.tipoEntidad}
                    onClose={() => setShowNewEntidadModal(false)}
                    onSaved={async (nuevoId) => {
                        setShowNewEntidadModal(false);

                        try {
                            const { data } = await http.get("/entidades", {
                                params: {
                                    tipo: formData.tipoEntidad,
                                    ...(formData.tipoEntidad === "EMPRESA" &&
                                        formData.origenEntidad &&
                                        formData.origenEntidad !== "TODOS"
                                        ? { origen: formData.origenEntidad }
                                        : {}),
                                },
                            });

                            const lista = Array.isArray(data)
                                ? data
                                : Array.isArray(data?.data)
                                    ? data.data
                                    : Array.isArray(data?.items)
                                        ? data.items
                                        : [];

                            setEntidades(lista);

                            setFormData((prev) => ({
                                ...prev,
                                entidadId: String(nuevoId),
                            }));
                        } catch (err) {
                            console.error("Error recargando entidades:", err);

                            setFormData((prev) => ({
                                ...prev,
                                entidadId: String(nuevoId),
                            }));
                        }
                    }}
                />
            )}

            {showEditEntidadModal && formData.entidadId && (
                <ModalEditarEntidad
                    entidadId={formData.entidadId}
                    onClose={() => setShowEditEntidadModal(false)}
                    onSaved={() => {
                        setShowEditEntidadModal(false);
                        fetchSelectData();
                        setFormData((prev) => ({ ...prev }));
                    }}
                />
            )}

            {showNuevoEquipoModal && (
                <ModalNuevoEquipo
                    onClose={() => setShowNuevoEquipoModal(false)}
                    onSaved={async (nuevoId) => {
                        try {
                            const { data } = await http.get("/equipos", {
                                params: { pageSize: 1000 }
                            });
                            const list = Array.isArray(data) ? data : data.items ?? [];

                            const normalized = list.map((e: any) => ({
                                ...e,
                                tipo: (e.tipo ?? TipoEquipo.GENERICO) as TipoEquipoValue,
                            }));

                            setEquipos(normalized);

                            // ahora sí existe en el select
                            setFormData((prev) => ({
                                ...prev,
                                equipoId: String(nuevoId),
                            }));
                        } catch (err) {
                            console.error("Error recargando equipos:", err);
                        }
                    }}
                />

            )}

            {/* ===== Modal Editar Equipo ===== */}
            {showEditEquipoModal && equipoEditando && (
                <ModalEditarEquipo
                    equipo={equipoEditando}
                    onClose={() => {
                        setShowEditEquipoModal(false);
                        setEquipoEditando(null);
                    }}
                    onSaved={() => {
                        setShowEditEquipoModal(false);
                        setEquipoEditando(null);

                        const cargarEquipos = async () => {
                            const { data } = await http.get("/equipos", {
                                params: { pageSize: 1000 }
                            });
                            const list = Array.isArray(data) ? data : data.items ?? [];
                            const normalized = (list as any[]).map((e) => ({
                                ...e,
                                tipo: (e.tipo ?? TipoEquipo.GENERICO) as TipoEquipoValue,
                            }));
                            setEquipos(normalized);
                        };
                        cargarEquipos();
                    }}
                />
            )}

            {/* Toast */}
            {toast && (
                <motion.div
                    initial={{ y: -40, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: -40, opacity: 0 }}
                    className={`fixed top-5 right-5 z-50 flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-white ${toast.type === "success" ? "bg-green-600" : "bg-rose-600"
                        }`}
                >
                    {toast.type === "success" ? <CheckCircleOutlined /> : <CloseCircleOutlined />}
                    <span>{toast.message}</span>
                </motion.div>
            )}
        </div>
    );
};

export default OrdenesTaller;
