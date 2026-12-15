// src/components/modals-cotizaciones/EditCotizacion.tsx
import React, { useEffect, useState, useRef } from "react";
import { Select } from "antd";
import { motion } from "framer-motion";
import {
    DeleteOutlined,
    CheckCircleOutlined,
    PrinterOutlined,
    UserOutlined,
    SettingOutlined,
    PlusOutlined,
    FileTextOutlined,
    DollarOutlined,
    TagOutlined,
    InfoCircleOutlined,
    EditOutlined,
    SearchOutlined
} from "@ant-design/icons";
import {
    type CotizacionGestioo,
    EstadoCotizacionGestioo,
    TipoCotizacionGestioo,
    ItemTipoGestioo,
    MonedaCotizacion,
    type CotizacionItemGestioo,
    type OrigenEntidadGestioo,
    type SeccionCotizacion,
    type EntidadGestioo
} from "./types";

import { useApi } from "./UseApi"; // ajusta la ruta si es necesario

import { formatearPrecio, calcularTotales, calcularValoresItem, estadoConfig, redondearDecimal, normalizarCLP, formatearMontoFinal, itemEnSeccion, ordenarSecciones } from "./utils";
import EditServicioModal from "./EditServicio";
import InputDecimal from "./InputDecimal";
import { useDolarDelDia, AvisoDolarDelDia } from "./DolarDelDia";
import SeccionesCotizacionPanel from "./SeccionesCotizacionPanel";

interface EditCotizacionModalProps {
    show: boolean;
    cotizacion: CotizacionGestioo | null;
    onClose: () => void;
    onUpdate: () => void;
    onGenerarPDF: (cotizacionActualizada: CotizacionGestioo) => void;
    onCargarProductos: () => void;
    onCargarServicios: () => void;
    onUpdateCotizacion: (cotizacion: CotizacionGestioo) => void;
    apiLoading: boolean;
    onCrearProducto: () => void;
    onUpdateRealTime?: (itemActualizado: any) => void;
    onEditarProducto: (item: CotizacionItemGestioo) => void; // ESTA
    onItemChange: (index: number, field: string, value: any) => void;
    onAbrirCrearEquipo?: (item: CotizacionItemGestioo) => void;  // NUEVO
    onVincularEquipo?: (itemId: number, equipoId: number | null) => void;  // NUEVO
    onAbrirSeleccionEquipo?: (item: CotizacionItemGestioo) => void;
    onGuardarYEnviar?: () => void;
    /** Sección donde el padre agrega productos/servicios (null = «General (sin título)»). */
    seccionActiva?: number | null;
    onSeccionActivaChange?: (seccionId: number | null) => void;
    /** Entidades para cambiar el cliente de la cotización. */
    entidades?: EntidadGestioo[];
}

// Configuración de estados para mostrar en el badge
const EditCotizacionModal: React.FC<EditCotizacionModalProps> = ({
    show,
    cotizacion,
    onClose,
    onUpdate,
    onGenerarPDF,
    onCargarProductos,
    onCargarServicios,
    onUpdateCotizacion,
    apiLoading,
    onCrearProducto,
    onUpdateRealTime,
    onEditarProducto,
    onAbrirCrearEquipo,
    onVincularEquipo,
    onAbrirSeleccionEquipo,
    onGuardarYEnviar,
    seccionActiva,
    onSeccionActivaChange,
    entidades = [],
}) => {

    // ==========================
    // ESTADO MODALES INTERNOS
    // ==========================
    const [showEditServicio, setShowEditServicio] = useState(false);
    const [servicioAEditar, setServicioAEditar] = useState<any>(null);

    // ==========================
    // ESTADO LOCAL DE ÍTEMS
    // ==========================
    const [itemsLocal, setItemsLocal] = useState<CotizacionItemGestioo[]>([]);

    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const { fetchApi: apiFetch } = useApi();

    // Dólar observado del día: al editar NO cambia la tasa guardada; solo se ofrece «Usar».
    const dolarDelDia = useDolarDelDia(show);

    // Sincronizar estado local de ítems con la cotización cada vez que se abra el modal o cambie la cotización
    useEffect(() => {
        if (show && cotizacion) {
            setItemsLocal(cotizacion.items || []);
        }
    }, [show, cotizacion]);

    // ==========================
    // SECCIONES
    // ==========================
    const [seccionActivaLocal, setSeccionActivaLocal] = useState<number | null>(null);

    const cambiarSeccionActiva = (seccionId: number | null) => {
        setSeccionActivaLocal(seccionId);
        onSeccionActivaChange?.(seccionId);
    };

    // Al abrir otra cotización: activar su primera sección (o «General» si no tiene)
    useEffect(() => {
        if (show && cotizacion) {
            const primera = ordenarSecciones(cotizacion.secciones)[0]?.id ?? null;
            cambiarSeccionActiva(primera);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [show, cotizacion?.id]);

    if (!show || !cotizacion) return null;

    const handleActualizarItem = (itemEditado: any) => {
        const newItems = itemsLocal.map(i =>
            i.id === itemEditado.id
                ? {
                    ...i,
                    nombre: itemEditado.nombre ?? i.nombre,
                    descripcion:
                        itemEditado.descripcion !== undefined
                            ? itemEditado.descripcion.trim().slice(0, 150)
                            : i.descripcion ?? "",
                    precioCosto: itemEditado.precioCosto ?? i.precioCosto,
                    porcGanancia: itemEditado.porcGanancia ?? i.porcGanancia,
                    precioOriginalCLP: itemEditado.precioOriginalCLP ?? i.precioOriginalCLP,
                    precio: itemEditado.precio ?? i.precio,
                    imagen: itemEditado.imagen ?? i.imagen,
                    sku: itemEditado.codigo ?? i.sku,
                }
                : i
        );

        setItemsLocal(newItems);
        onUpdateCotizacion({ ...cotizacion, items: newItems });
    };

    // Helper para aplicar cambios y sincronizar con el padre
    const syncItems = (newItems: CotizacionItemGestioo[]) => {
        setItemsLocal(newItems);
        onUpdateCotizacion({
            ...cotizacion,
            items: newItems,
        });
    };

    // ==========================
    // MANEJO DE MONEDA
    // ==========================
    const moneda: MonedaCotizacion = cotizacion.moneda || "CLP";
    const tasa = cotizacion.tasaCambio || 1;

    const handleCambioMoneda = (
        nuevaMoneda: "CLP" | "USD"
    ) => {
        const tasaCambio =
            cotizacion.tasaCambio ||
            1;

        const itemsActualizados =
            itemsLocal.map(
                (item) => {
                    const realCLP =
                        Number(
                            item.precioOriginalCLP ||
                            0
                        );

                    return {
                        ...item,

                        /*
                         * Mantener como máximo dos decimales
                         * en el precio visible.
                         */
                        precio:
                            nuevaMoneda === "USD"
                                ? redondearDecimal(
                                    realCLP /
                                    tasaCambio,
                                    2
                                )
                                : redondearDecimal(
                                    realCLP,
                                    2
                                ),
                    };
                }
            );

        setItemsLocal(
            itemsActualizados
        );

        onUpdateCotizacion({
            ...cotizacion,
            moneda:
                nuevaMoneda,
            items:
                itemsActualizados,
        });
    };

    // Manejo de cambios en campos de ítems (precio, cantidad, descripción, etc.)
    const handleItemChange = (
        index: number,
        campo: keyof CotizacionItemGestioo,
        valor: any
    ) => {
        const items = [...itemsLocal];
        const item = { ...items[index] };

        if (campo === "precio") {
            const precioNum =
                redondearDecimal(
                    Number(valor) || 0,
                    2
                );

            const precioCLP =
                cotizacion.moneda === "USD"
                    ? redondearDecimal(
                        precioNum *
                        (
                            cotizacion.tasaCambio ||
                            1
                        ),
                        2
                    )
                    : precioNum;

            item.precioOriginalCLP =
                precioCLP;

            item.precio =
                precioNum;
        } else {
            (item as any)[campo] =
                valor;
        }

        items[index] = item;
        syncItems(items);
    };

    // Manejo de edición de ítems (abrir modal específico para servicios, o usar flujo existente para productos)
    const handleEditarItem = (item: CotizacionItemGestioo) => {
        if (item.tipo === ItemTipoGestioo.SERVICIO) {
            setServicioAEditar(item);
            setShowEditServicio(true);
            return;
        }

        // Productos siguen usando el flujo existente
        onEditarProducto(item);
    };

    // ==========================
    // MANEJO DE ÍTEMS
    // ==========================
    const handleRemoveItem = (index: number) => {
        const newItems = itemsLocal.filter((_, i) => i !== index);
        syncItems(newItems);
    };

    const handleAddItem = (tipo: ItemTipoGestioo) => {
        const tempId = `temp-${Date.now()}-${Math.random().toString(16).slice(2)}`;

        const newItem: any = {
            id: tempId,
            cotizacionId: cotizacion.id,
            tipo,
            descripcion: tipo === ItemTipoGestioo.ADICIONAL ? "Descuento adicional" : null,
            cantidad: 1,
            precio: 0,
            precioOriginalCLP: 0, // 👈 IMPORTANTE: agregar este campo
            porcentaje: tipo === ItemTipoGestioo.ADICIONAL ? 10 : 0,
            tieneDescuento: tipo === ItemTipoGestioo.ADICIONAL,
            seccionId: seccionActual,
            createdAt: new Date().toISOString(),
        };

        if (tipo === ItemTipoGestioo.PRODUCTO) {
            newItem.tieneIVA = true;
        }

        const newItems = [...itemsLocal, newItem];
        syncItems(newItems);
    };

    // ==========================
    // FECHA
    // ==========================
    const fechaInputValue = (() => {
        try {
            const d = new Date(cotizacion.fecha);
            const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
            return local.toISOString().slice(0, 16);
        } catch {
            return "";
        }
    })();

    // CALCULAR TOTALES EN TIEMPO REAL
    const { subtotalBruto, descuentos, subtotal, iva, total } =
        calcularTotales(itemsLocal);

    // =====================================================
    // SECCIONES (null = «General (sin título)», cotizaciones antiguas)
    // =====================================================
    const secciones = ordenarSecciones(cotizacion.secciones);

    const hayItemsSinSeccion = itemsLocal.some((i) =>
        itemEnSeccion(i, null, secciones)
    );

    const mostrarGeneral = hayItemsSinSeccion || secciones.length === 0;

    const seccionPedida =
        seccionActiva !== undefined ? seccionActiva : seccionActivaLocal;

    const seccionActual: number | null =
        seccionPedida === null
            ? mostrarGeneral ? null : secciones[0]?.id ?? null
            : secciones.some((s) => s.id === seccionPedida)
                ? seccionPedida
                : mostrarGeneral ? null : secciones[0]?.id ?? null;

    if (seccionActual !== seccionPedida) {
        // Sección eliminada o vacía: avisar al padre en el próximo ciclo
        queueMicrotask(() => cambiarSeccionActiva(seccionActual));
    }

    const itemsDeSeccion = (seccionId: number | null) =>
        itemsLocal.filter((i) => itemEnSeccion(i, seccionId, secciones));

    const itemsActivos = itemsDeSeccion(seccionActual);

    const nombreSeccionActual =
        secciones.find((s) => s.id === seccionActual)?.nombre ??
        "General (sin título)";

    const hayVariosGrupos = secciones.length + (mostrarGeneral ? 1 : 0) > 1;

    const guardarSecciones = (
        nuevas: SeccionCotizacion[],
        nuevosItems?: CotizacionItemGestioo[]
    ) => {
        if (nuevosItems) setItemsLocal(nuevosItems);

        onUpdateCotizacion({
            ...cotizacion,
            secciones: nuevas.map((s, idx) => ({ ...s, orden: idx })),
            ...(nuevosItems ? { items: nuevosItems } : {}),
        });
    };

    const agregarSeccion = () => {
        const nueva: SeccionCotizacion = {
            id: -Date.now(), // id temporal (negativo): el backend crea la sección real
            nombre: `Sección ${secciones.length + 1}`,
            descripcion: "",
            orden: secciones.length,
        };

        guardarSecciones([...secciones, nueva]);
        cambiarSeccionActiva(nueva.id);
    };

    const eliminarSeccion = (seccionId: number) => {
        const itemsSeccion = itemsDeSeccion(seccionId);

        if (
            itemsSeccion.length > 0 &&
            !window.confirm(
                `La sección tiene ${itemsSeccion.length} ítem(s). Se eliminarán junto con la sección. ¿Continuar?`
            )
        ) {
            return;
        }

        const restantes = secciones.filter((s) => s.id !== seccionId);
        const nuevosItems = itemsLocal.filter((i) => i.seccionId !== seccionId);

        guardarSecciones(restantes, nuevosItems);

        if (seccionActual === seccionId) {
            cambiarSeccionActiva(restantes[0]?.id ?? null);
        }
    };

    const actualizarSeccion = (
        seccionId: number,
        campo: "nombre" | "descripcion",
        valor: string
    ) => {
        guardarSecciones(
            secciones.map((s) => (s.id === seccionId ? { ...s, [campo]: valor } : s))
        );
    };

    const puedeEliminarSeccion = () =>
        secciones.length > 1 || hayItemsSinSeccion;

    // =====================================================
    // DESGLOSE FINANCIERO
    // =====================================================

    // Costo original total de productos
    const costoOriginalProductos = itemsLocal.reduce(
        (acc, item) => {
            if (
                item.tipo !== ItemTipoGestioo.PRODUCTO
            ) {
                return acc;
            }

            const costoUnitario =
                Number(item.precioCosto || 0);

            const cantidad =
                Number(item.cantidad || 1);

            return (
                acc +
                costoUnitario * cantidad
            );
        },
        0
    );

    // Precio de venta bruto SOLO de productos
    const ventaBrutaProductos = itemsLocal.reduce(
        (acc, item) => {
            if (
                item.tipo !== ItemTipoGestioo.PRODUCTO
            ) {
                return acc;
            }

            const precioVenta =
                Number(
                    item.precioOriginalCLP ??
                    item.precio ??
                    0
                );

            const cantidad =
                Number(item.cantidad || 1);

            return (
                acc +
                precioVenta * cantidad
            );
        },
        0
    );

    // Ganancia comercial antes de descuentos
    const gananciaBrutaProductos =
        Math.max(
            0,
            ventaBrutaProductos -
            costoOriginalProductos
        );

    // Total de servicios antes de descuentos
    const ventaBrutaServicios = itemsLocal.reduce(
        (acc, item) => {
            if (
                item.tipo !== ItemTipoGestioo.SERVICIO
            ) {
                return acc;
            }

            const precio =
                Number(
                    item.precioOriginalCLP ??
                    item.precio ??
                    0
                );

            const cantidad =
                Number(item.cantidad || 1);

            return acc + precio * cantidad;
        },
        0
    );

    // Margen promedio ponderado de productos
    const margenPromedio =
        ventaBrutaProductos > 0
            ? (
                gananciaBrutaProductos /
                ventaBrutaProductos
            ) * 100
            : 0;

    // Ganancia después de descuentos.
    // Se calcula contra el costo de productos.
    // Ojo: si existen servicios, se muestran aparte.
    const resultadoDespuesDescuentos =
        subtotal -
        costoOriginalProductos;

    // Renderizar el modal completo
    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[100] p-3">
            <motion.div
                initial={{ scale: 0.95, opacity: 0, y: 20 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.95, opacity: 0, y: 20 }}
                transition={{ duration: 0.2 }}
                className="
            bg-white
            rounded-2xl
            shadow-2xl
            w-[96vw]
max-w-[1800px]
            h-[92vh]
            relative
            flex
            flex-col
            overflow-hidden
        "
            >
                {/* HEADER */}
                <div className="sticky top-0 z-10 bg-gradient-to-r from-slate-50 to-white px-8 py-6 border-b border-slate-200">
                    <div className="flex justify-between items-center">
                        <div className="flex items-center gap-4">
                            <div className="p-3 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 text-white shadow-lg">
                                <FileTextOutlined className="text-xl" />
                            </div>
                            <div>
                                <h1 className="text-2xl font-bold text-slate-800">
                                    Editar Cotización{" "}
                                    <span className="text-blue-600">#{cotizacion.id}</span>
                                </h1>
                                <div className="flex items-center gap-3 mt-2">
                                    {/* ESTADO BADGE */}
                                    <div
                                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold ${estadoConfig[cotizacion.estado]?.color
                                            }`}
                                    >
                                        {estadoConfig[cotizacion.estado]?.label}
                                    </div>
                                    <div className="text-slate-500 text-sm">
                                        <DollarOutlined className="mr-1" />
                                        {moneda === "USD"
                                            ? "Dólares (USD)"
                                            : "Pesos Chilenos (CLP)"}
                                    </div>
                                    <div className="text-slate-500 text-sm">
                                        <TagOutlined className="mr-1" />
                                        {cotizacion.tipo}
                                    </div>
                                </div>
                            </div>
                        </div>
                        <button
                            onClick={onClose}
                            className="p-3 hover:bg-slate-100 rounded-xl transition-all duration-200 text-slate-500 hover:text-slate-700"
                        >
                            <div className="text-xl font-light">×</div>
                        </button>
                    </div>
                </div>

                {/* CONTENIDO PRINCIPAL */}
                <div className="flex-1 overflow-y-auto">
                    <div className="p-4 lg:p-6 xl:p-8">
                        {/* GRID PRINCIPAL */}
                        <div className="grid grid-cols-1 xl:grid-cols-3 gap-8 mb-8">
                            {/* DATOS DEL CLIENTE */}
                            <div className="xl:col-span-2">
                                <div className="bg-gradient-to-br from-white to-slate-50 rounded-2xl border border-slate-200 p-6 shadow-sm">
                                    <div className="flex items-center justify-between mb-6">
                                        <div className="flex items-center gap-3">
                                            <div className="p-2.5 rounded-lg bg-cyan-100 text-cyan-700">
                                                <UserOutlined className="text-lg" />
                                            </div>
                                            <h3 className="text-xl font-bold text-slate-800">
                                                Datos del Cliente
                                            </h3>
                                        </div>
                                        <div className="text-sm text-slate-500 bg-slate-100 px-3 py-1.5 rounded-lg">
                                            Cliente ID: {cotizacion.entidad?.id || "N/A"}
                                        </div>
                                    </div>

                                    {/* SELECCIÓN DE ENTIDAD (cambia el cliente de la cotización) */}
                                    <div className="mb-5 p-4 rounded-xl border border-cyan-200 bg-cyan-50/40">
                                        <label className="block text-sm font-semibold text-slate-700 mb-2">
                                            Cliente de la cotización
                                        </label>
                                        <Select
                                            showSearch
                                            className="w-full"
                                            size="large"
                                            placeholder="Buscar entidad por nombre o RUT…"
                                            value={
                                                cotizacion.entidadId ??
                                                cotizacion.entidad?.id ??
                                                undefined
                                            }
                                            onChange={(value: number) => {
                                                const seleccionada = entidades.find(
                                                    (ent) => ent.id === value
                                                );
                                                if (!seleccionada) return;

                                                onUpdateCotizacion({
                                                    ...cotizacion,
                                                    entidadId: seleccionada.id,
                                                    entidad: { ...seleccionada },
                                                });
                                            }}
                                            filterOption={(input, option) => {
                                                const normalizar = (texto: string) =>
                                                    texto
                                                        .toLowerCase()
                                                        .normalize("NFD")
                                                        .replace(/\p{Diacritic}/gu, "");

                                                const normalizarRut = (rut: string) =>
                                                    rut.replace(/[.\-\s]/g, "").toLowerCase();

                                                const busqueda = normalizar(input);
                                                const etiqueta = normalizar(String(option?.label ?? ""));
                                                const rut = normalizarRut(String(option?.rut ?? ""));

                                                return (
                                                    etiqueta.includes(busqueda) ||
                                                    (normalizarRut(input).length > 0 &&
                                                        rut.includes(normalizarRut(input)))
                                                );
                                            }}
                                            options={entidades.map((ent) => ({
                                                value: ent.id,
                                                label: `${ent.nombre}${ent.rut ? ` (${ent.rut})` : ""}${ent.origen ? ` · ${ent.origen}` : ""}`,
                                                rut: ent.rut ?? "",
                                            }))}
                                            notFoundContent="No se encontraron entidades"
                                        />
                                        <p className="text-xs text-slate-500 mt-2">
                                            Elegir otra entidad cambia el cliente de esta cotización.
                                            Los campos de abajo editan los datos de la entidad seleccionada.
                                        </p>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                        <div className="md:col-span-2">
                                            <label className="block text-sm font-semibold text-slate-700 mb-2">
                                                Razón Social{" "}
                                                <span className="text-rose-500">*</span>
                                            </label>
                                            <input
                                                type="text"
                                                value={cotizacion.entidad?.nombre || ""}
                                                onChange={(e) =>
                                                    onUpdateCotizacion({
                                                        ...cotizacion,
                                                        entidad: {
                                                            ...cotizacion.entidad!,
                                                            nombre: e.target.value,
                                                        },
                                                    })
                                                }
                                                className="w-full border-2 border-slate-200 rounded-xl px-4 py-3.5 text-base focus:outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-200 transition-all"
                                                placeholder="Ingrese nombre de la entidad"
                                                required
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-sm font-semibold text-slate-700 mb-2">
                                                RUT
                                            </label>
                                            <input
                                                type="text"
                                                value={cotizacion.entidad?.rut || ""}
                                                onChange={(e) =>
                                                    onUpdateCotizacion({
                                                        ...cotizacion,
                                                        entidad: {
                                                            ...cotizacion.entidad!,
                                                            rut: e.target.value,
                                                        },
                                                    })
                                                }
                                                className="w-full border-2 border-slate-200 rounded-xl px-4 py-3.5 text-base focus:outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-200 transition-all"
                                                placeholder="00.000.000-0"
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-sm font-semibold text-slate-700 mb-2">
                                                Origen <span className="text-rose-500">*</span>
                                            </label>
                                            <div className="relative">
                                                <select
                                                    value={cotizacion.entidad?.origen || ""}
                                                    onChange={(e) => {
                                                        const origenValue = e.target.value as OrigenEntidadGestioo | "";

                                                        onUpdateCotizacion({
                                                            ...cotizacion,
                                                            entidad: {
                                                                ...cotizacion.entidad!,
                                                                origen: origenValue === "" ? null : origenValue,
                                                            },
                                                        });
                                                    }}
                                                    className="w-full border-2 border-slate-200 rounded-xl px-4 py-3.5 text-base focus:outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-200 transition-all appearance-none bg-white"
                                                    required
                                                >
                                                    <option value="">Seleccionar origen</option>
                                                    <option value="RIDS">RIDS</option>
                                                    <option value="ECONNET">ECONNET</option>
                                                    <option value="OTRO">OTRO</option>
                                                </select>
                                                <div className="absolute right-4 top-1/2 transform -translate-y-1/2 text-slate-400">
                                                    ▼
                                                </div>
                                            </div>
                                        </div>

                                        <div>
                                            <label className="block text-sm font-semibold text-slate-700 mb-2">
                                                Correo Electrónico
                                            </label>
                                            <input
                                                type="email"
                                                value={cotizacion.entidad?.correo || ""}
                                                onChange={(e) =>
                                                    onUpdateCotizacion({
                                                        ...cotizacion,
                                                        entidad: {
                                                            ...cotizacion.entidad!,
                                                            correo: e.target.value,
                                                        },
                                                    })
                                                }
                                                className="w-full border-2 border-slate-200 rounded-xl px-4 py-3.5 text-base focus:outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-200 transition-all"
                                                placeholder="cliente@empresa.com"
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-sm font-semibold text-slate-700 mb-2">
                                                Teléfono
                                            </label>
                                            <input
                                                type="text"
                                                value={cotizacion.entidad?.telefono || ""}
                                                onChange={(e) =>
                                                    onUpdateCotizacion({
                                                        ...cotizacion,
                                                        entidad: {
                                                            ...cotizacion.entidad!,
                                                            telefono: e.target.value,
                                                        },
                                                    })
                                                }
                                                className="w-full border-2 border-slate-200 rounded-xl px-4 py-3.5 text-base focus:outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-200 transition-all"
                                                placeholder="+56 9 1234 5678"
                                            />
                                        </div>

                                        <div className="md:col-span-2">
                                            <label className="block text-sm font-semibold text-slate-700 mb-2">
                                                Dirección
                                            </label>
                                            <input
                                                type="text"
                                                value={cotizacion.entidad?.direccion || ""}
                                                onChange={(e) =>
                                                    onUpdateCotizacion({
                                                        ...cotizacion,
                                                        entidad: {
                                                            ...cotizacion.entidad!,
                                                            direccion: e.target.value,
                                                        },
                                                    })
                                                }
                                                className="w-full border-2 border-slate-200 rounded-xl px-4 py-3.5 text-base focus:outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-200 transition-all"
                                                placeholder="Av. Principal 123, Ciudad"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* CONFIGURACIÓN */}
                            <div>
                                <div className="bg-gradient-to-br from-white to-blue-50 rounded-2xl border border-blue-100 p-6 shadow-sm h-full">
                                    <div className="flex items-center gap-3 mb-6">
                                        <div className="p-2.5 rounded-lg bg-blue-100 text-blue-700">
                                            <SettingOutlined className="text-lg" />
                                        </div>


                                        <h3 className="text-xl font-bold text-slate-800">
                                            Configuración
                                        </h3>
                                    </div>

                                    <div className="space-y-5">
                                        <div>
                                            <div>
                                                <label className="block text-sm font-semibold text-slate-700 mb-3">
                                                    Estado <span className="text-rose-500">*</span>
                                                </label>

                                                <div className="flex flex-wrap gap-3">
                                                    {Object.entries(estadoConfig)
                                                        .filter(([key]) => key !== "FACTURADA")
                                                        .map(([key, config]) => {
                                                            const estado = key as EstadoCotizacionGestioo;
                                                            const isActive = cotizacion.estado === estado;

                                                            return (
                                                                <button
                                                                    key={estado}
                                                                    type="button"
                                                                    onClick={() =>
                                                                        onUpdateCotizacion({
                                                                            ...cotizacion,
                                                                            estado,
                                                                        })
                                                                    }
                                                                    className={`
            px-4 py-2 rounded-full border text-sm font-semibold
            transition-all duration-200
            ${isActive ? config.active : config.color}
          `}
                                                                >
                                                                    {config.label}
                                                                </button>
                                                            );
                                                        })}
                                                </div>
                                            </div>
                                        </div>

                                        <div>
                                            <label className="block text-sm font-semibold text-slate-700 mb-2">
                                                Tipo de Cotización{" "}
                                                <span className="text-rose-500">*</span>
                                            </label>
                                            <select
                                                value={cotizacion.tipo}
                                                onChange={(e) =>
                                                    onUpdateCotizacion({
                                                        ...cotizacion,
                                                        tipo: e.target.value as TipoCotizacionGestioo,
                                                    })
                                                }
                                                className="w-full border-2 border-blue-200 rounded-xl px-4 py-3.5 text-base focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 transition-all appearance-none bg-white"
                                                required
                                            >
                                                <option value={TipoCotizacionGestioo.CLIENTE}>
                                                    Cliente
                                                </option>
                                                <option value={TipoCotizacionGestioo.INTERNA}>
                                                    Interna
                                                </option>
                                                <option value={TipoCotizacionGestioo.PROVEEDOR}>
                                                    Proveedor
                                                </option>
                                            </select>
                                        </div>

                                        <div>
                                            <label className="block text-sm font-semibold text-slate-700 mb-2">
                                                Fecha de Cotización{" "}
                                                <span className="text-rose-500">*</span>
                                            </label>
                                            <div className="relative">
                                                <input
                                                    type="datetime-local"
                                                    value={fechaInputValue}
                                                    onChange={(e) =>
                                                        onUpdateCotizacion({
                                                            ...cotizacion,
                                                            fecha: e.target.value,
                                                        })
                                                    }
                                                    className="w-full border-2 border-blue-200 rounded-xl px-4 py-3.5 text-base focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 transition-all bg-white"
                                                    required
                                                />
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-2 gap-4">
                                            <div>
                                                <label className="block text-sm font-semibold text-slate-700 mb-2">
                                                    Moneda
                                                </label>
                                                <div className="relative">
                                                    <select
                                                        value={cotizacion.moneda}
                                                        onChange={(e) =>
                                                            handleCambioMoneda(
                                                                e.target.value as MonedaCotizacion
                                                            )
                                                        }
                                                        className="w-full border-2 border-blue-200 rounded-xl px-4 py-3.5 text-base focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 transition-all appearance-none bg-white"
                                                    >
                                                        <option value="CLP">
                                                            🇨🇱 CLP - Pesos Chilenos
                                                        </option>
                                                        <option value="USD">
                                                            🇺🇸 USD - Dólares Americanos
                                                        </option>
                                                    </select>
                                                    <div className="absolute right-4 top-1/2 transform -translate-y-1/2 text-slate-400">
                                                        ▼
                                                    </div>
                                                </div>
                                            </div>

                                            {cotizacion.moneda === "USD" && (
                                                <div>
                                                    <label className="block text-sm font-semibold text-slate-700 mb-2">
                                                        Tasa de Cambio
                                                    </label>
                                                    <div className="relative">
                                                        {/* Acepta decimales: «950,25» o «950.25» */}
                                                        <InputDecimal
                                                            value={cotizacion.tasaCambio || 1}
                                                            miles={false}
                                                            onChange={(tasa) => {
                                                                if (tasa === null || tasa < 1) return;
                                                                onUpdateCotizacion({
                                                                    ...cotizacion,
                                                                    tasaCambio: tasa,
                                                                });
                                                            }}
                                                            className="w-full border-2 border-blue-200 rounded-xl px-4 py-3.5 text-base focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 transition-all bg-white pr-12"
                                                            placeholder="Ej: 950,25"
                                                        />
                                                        <div className="absolute right-4 top-1/2 transform -translate-y-1/2 text-slate-500 text-sm">
                                                            CLP
                                                        </div>
                                                    </div>
                                                    <AvisoDolarDelDia
                                                        dolar={dolarDelDia}
                                                        tasaActual={cotizacion.tasaCambio}
                                                        onUsar={(valor) =>
                                                            onUpdateCotizacion({
                                                                ...cotizacion,
                                                                tasaCambio: valor,
                                                            })
                                                        }
                                                        className="mt-2"
                                                    />
                                                </div>
                                            )}
                                        </div>

                                        {cotizacion.moneda === "USD" && (
                                            <div className="p-4 bg-blue-50 rounded-xl border border-blue-200">
                                                <div className="flex items-center gap-2 text-blue-700 mb-2">
                                                    <InfoCircleOutlined />
                                                    <span className="font-medium">
                                                        Información de cambio
                                                    </span>
                                                </div>
                                                <p className="text-sm text-blue-600">
                                                    Tasa actual:{" "}
                                                    <strong>
                                                        1 USD ={" "}
                                                        {tasa.toLocaleString("es-CL")} CLP
                                                    </strong>
                                                </p>
                                                <p className="text-xs text-blue-500 mt-1">
                                                    {moneda === "USD"
                                                        ? "Mostrando valores en dólares (USD)"
                                                        : "Mostrando valores en pesos chilenos (CLP)"}
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* SECCIÓN DE ÍTEMS */}
                        <div className="mb-8">
                            <SeccionesCotizacionPanel
                                secciones={secciones}
                                seccionActiva={seccionActual}
                                mostrarGeneral={mostrarGeneral}
                                totalTexto={(seccionId) =>
                                    formatearPrecio(
                                        calcularTotales(itemsDeSeccion(seccionId)).total,
                                        moneda,
                                        tasa
                                    )
                                }
                                cantidadItems={(seccionId) => itemsDeSeccion(seccionId).length}
                                onSeleccionar={cambiarSeccionActiva}
                                onAgregar={agregarSeccion}
                                onEliminar={eliminarSeccion}
                                onActualizar={actualizarSeccion}
                                puedeEliminar={puedeEliminarSeccion}
                            />

                            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                                <div>
                                    <h3 className="text-2xl font-bold text-slate-800">
                                        Ítems de la Cotización
                                    </h3>
                                    <p className="text-slate-600 mt-2">
                                        Agregue productos, servicios o descuentos
                                    </p>
                                </div>
                                <div className="flex flex-wrap gap-3">
                                    <button
                                        type="button"
                                        onClick={onCargarProductos}
                                        className="inline-flex items-center gap-3 px-5 py-3 bg-gradient-to-r from-cyan-600 to-cyan-700 text-white rounded-xl hover:from-cyan-700 hover:to-cyan-800 transition-all duration-200 shadow-md hover:shadow-lg font-medium"
                                    >
                                        <PlusOutlined />
                                        <span>Productos</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={onCrearProducto}
                                        className="inline-flex items-center gap-3 px-5 py-3 bg-gradient-to-r from-indigo-600 to-indigo-700 text-white rounded-xl hover:from-indigo-700 hover:to-indigo-800 transition-all duration-200 shadow-md hover:shadow-lg font-medium"
                                    >
                                        <PlusOutlined />
                                        <span>Crear Producto</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={onCargarServicios}
                                        className="inline-flex items-center gap-3 px-5 py-3 bg-gradient-to-r from-emerald-600 to-emerald-700 text-white rounded-xl hover:from-emerald-700 hover:to-emerald-800 transition-all duration-200 shadow-md hover:shadow-lg font-medium"
                                    >
                                        <PlusOutlined />
                                        <span>Servicios</span>
                                    </button>
                                </div>
                            </div>

                            {/* TABLA DE ITEMS */}
                            <div className="bg-white rounded-2xl border border-slate-200 shadow-lg">
                                <div className="bg-gradient-to-r from-slate-50 to-white px-4 py-3 border-b border-slate-200">
                                    <div className="flex justify-between items-center">
                                        <div className="flex items-center gap-3">
                                            <h4 className="text-lg font-bold text-slate-800">
                                                {nombreSeccionActual}
                                            </h4>
                                            <span className="bg-cyan-100 text-cyan-800 text-sm font-medium px-3 py-1 rounded-full">
                                                {itemsActivos.length} ítems
                                            </span>
                                        </div>
                                        <div className="text-right">
                                            <div className="text-sm text-slate-600">
                                                Total sección · Total cotización {formatearPrecio(total, moneda, tasa)}
                                            </div>
                                            <div className="text-2xl font-bold text-slate-900">
                                                {formatearPrecio(calcularTotales(itemsActivos).total, moneda, tasa)}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* TABLA DE ÍTEMS */}
                                <div className="border border-slate-200 rounded-2xl overflow-hidden">
                                    <div className="w-full overflow-x-auto">
                                        <table className="w-full min-w-[1380px] table-fixed text-sm">
                                            <thead className="bg-slate-100 border-b border-slate-200">
                                                <tr>
                                                    <th className="px-4 py-3 text-left text-sm font-semibold text-slate-700 w-[32%]">
                                                        Nombre
                                                    </th>

                                                    <th className="px-2 py-3 text-center text-sm font-semibold text-slate-700 w-[6%]">
                                                        Cant.
                                                    </th>

                                                    <th className="px-3 py-3 text-center text-sm font-semibold text-slate-700 w-[11%]">
                                                        P. Unitario ({moneda === "USD" ? "US$" : "$"})
                                                    </th>

                                                    <th className="px-3 py-3 text-center text-sm font-semibold text-slate-700 w-[8%]">
                                                        % Margen
                                                    </th>

                                                    <th className="px-3 py-3 text-center text-sm font-semibold text-slate-700 w-[8%]">
                                                        IVA
                                                    </th>

                                                    <th className="px-3 py-3 text-center text-sm font-semibold text-slate-700 w-[8%]">
                                                        % Desc
                                                    </th>

                                                    <th className="px-3 py-3 text-right text-sm font-semibold text-slate-700 w-[12%]">
                                                        Neto sin IVA
                                                    </th>

                                                    <th className="px-3 py-3 text-right text-sm font-semibold text-slate-700 w-[12%]">
                                                        Total con IVA
                                                    </th>

                                                    <th className="px-2 py-3 text-center text-sm font-semibold text-slate-700 w-[6%]">
                                                        Acción
                                                    </th>

                                                    <th className="px-2 py-3 text-center text-sm font-semibold text-slate-700 w-[9%]">
                                                        Equipo
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {itemsActivos.length === 0 ? (
                                                    <tr>
                                                        <td colSpan={10} className="px-6 py-12 text-center">
                                                            <div className="flex flex-col items-center justify-center">
                                                                <div className="p-4 rounded-full bg-slate-100 mb-4">
                                                                    <FileTextOutlined className="text-3xl text-slate-400" />
                                                                </div>
                                                                <h4 className="text-lg font-medium text-slate-700 mb-2">
                                                                    No hay ítems en esta sección
                                                                </h4>
                                                                <p className="text-slate-500 mb-6">
                                                                    Agregue productos, servicios o descuentos para comenzar
                                                                </p>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ) : (
                                                    // Renderizar cada ítem en una fila de la tabla
                                                    itemsLocal.map((item, index) => {
                                                        // Solo la sección activa (el índice sigue siendo el de itemsLocal)
                                                        if (!itemEnSeccion(item, seccionActual, secciones)) {
                                                            return null;
                                                        }

                                                        const valores = calcularValoresItem(item);

                                                        const precioCosto = Number(item.precioCosto || 0);
                                                        const cantidad = Number(item.cantidad || 1);

                                                        const costoTotalCLP = precioCosto * cantidad;

                                                        //  PRECIO BASE REAL (NO AFECTADO POR DESCUENTO)
                                                        const precioBaseCLP = Number(item.precioOriginalCLP || 0);
                                                        const costoCLP = Number(item.precioCosto || 0);

                                                        //  GANANCIA REAL (NO CAMBIA CON DESCUENTO)
                                                        const gananciaItemCLP =
                                                            item.tipo === ItemTipoGestioo.PRODUCTO && costoCLP > 0
                                                                ? (precioBaseCLP - costoCLP) * cantidad
                                                                : 0;

                                                        //  % GANANCIA REAL
                                                        const margenGanancia =
                                                            item.tipo ===
                                                                ItemTipoGestioo.PRODUCTO
                                                                ? normalizarCLP(
                                                                    item.porcGanancia
                                                                )
                                                                : 0;

                                                        // Si el ítem es un producto, mostrar el precio original (sin descuento) debajo del input de precio, formateado en CLP para referencia, incluso si la moneda actual es USD
                                                        return (
                                                            <tr
                                                                key={item.id}
                                                                className={`border-b border-slate-100 last:border-b-0 hover:bg-slate-50/50 transition-colors ${item.tipo ===
                                                                    ItemTipoGestioo.ADICIONAL
                                                                    ? "bg-rose-50/30 hover:bg-rose-50/50"
                                                                    : ""
                                                                    }`}
                                                            >

                                                                {/* NOMBRE */}
                                                                <td className="px-4 py-3 align-top">
                                                                    <input
                                                                        value={item.nombre || ""}
                                                                        title={item.nombre || ""}
                                                                        readOnly={item.tipo === ItemTipoGestioo.PRODUCTO}
                                                                        onChange={(e) =>
                                                                            handleItemChange(
                                                                                index,
                                                                                "nombre",
                                                                                e.target.value
                                                                            )
                                                                        }
                                                                        className="w-full max-w-[520px] border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-200 transition-all text-sm"
                                                                        placeholder="Nombre del ítem"
                                                                    />

                                                                    {hayVariosGrupos && (
                                                                        <select
                                                                            title="Mover a otra sección"
                                                                            value={
                                                                                item.seccionId != null &&
                                                                                    secciones.some((s) => s.id === item.seccionId)
                                                                                    ? String(item.seccionId)
                                                                                    : ""
                                                                            }
                                                                            onChange={(e) =>
                                                                                handleItemChange(
                                                                                    index,
                                                                                    "seccionId",
                                                                                    e.target.value === ""
                                                                                        ? null
                                                                                        : Number(e.target.value)
                                                                                )
                                                                            }
                                                                            className="mt-1 w-full max-w-[520px] border border-slate-200 rounded-lg px-2 py-1 text-xs text-slate-600 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-cyan-200"
                                                                        >
                                                                            {mostrarGeneral && (
                                                                                <option value="">Sección: General (sin título)</option>
                                                                            )}
                                                                            {secciones.map((s) => (
                                                                                <option key={s.id} value={String(s.id)}>
                                                                                    Sección: {s.nombre}
                                                                                </option>
                                                                            ))}
                                                                        </select>
                                                                    )}
                                                                </td>

                                                                {/* CANTIDAD */}
                                                                <td className="px-4 py-3 align-top">
                                                                    <div className="flex items-center justify-center mt-1">
                                                                        <input
                                                                            type="number"
                                                                            min={1}
                                                                            step={1}
                                                                            value={item.cantidad || 1}
                                                                            disabled={item.tipo === ItemTipoGestioo.ADICIONAL}
                                                                            onChange={(e) => {
                                                                                const rawValue =
                                                                                    e.currentTarget
                                                                                        .valueAsNumber;

                                                                                const cantidad =
                                                                                    Number.isNaN(rawValue)
                                                                                        ? 1
                                                                                        : Math.max(
                                                                                            1,
                                                                                            Math.trunc(
                                                                                                rawValue
                                                                                            )
                                                                                        );

                                                                                handleItemChange(
                                                                                    index,
                                                                                    "cantidad",
                                                                                    cantidad
                                                                                );
                                                                            }}
                                                                            className={[
                                                                                "w-14 h-10",
                                                                                "px-1 py-1",
                                                                                "border border-slate-200 rounded-lg",
                                                                                "text-center text-sm",
                                                                                "focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:border-cyan-400",
                                                                                "transition",
                                                                                item.tipo === ItemTipoGestioo.ADICIONAL
                                                                                    ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                                                                                    : "bg-white",
                                                                            ].join(" ")}
                                                                        />
                                                                    </div>
                                                                </td>

                                                                {/* PRECIO UNITARIO */}
                                                                <td className="px-3 py-3 text-center align-middle whitespace-nowrap">
                                                                    <div className="flex flex-col items-center gap-1">

                                                                        <input
                                                                            type="text"
                                                                            inputMode="numeric"
                                                                            readOnly={
                                                                                item.tipo === ItemTipoGestioo.PRODUCTO
                                                                            }
                                                                            disabled={
                                                                                item.tipo === ItemTipoGestioo.SERVICIO
                                                                            }
                                                                            value={
                                                                                item.precio === null ||
                                                                                    item.precio === undefined
                                                                                    ? ""
                                                                                    : Number(item.precio).toLocaleString(
                                                                                        "es-CL",
                                                                                        {
                                                                                            minimumFractionDigits: 0,
                                                                                            maximumFractionDigits: 2,
                                                                                        }
                                                                                    )
                                                                            }
                                                                            onChange={(e) => {
                                                                                if (
                                                                                    item.tipo === ItemTipoGestioo.PRODUCTO ||
                                                                                    item.tipo === ItemTipoGestioo.SERVICIO
                                                                                ) {
                                                                                    return;
                                                                                }

                                                                                const value = Number(
                                                                                    e.target.value
                                                                                        .replace(/\./g, "")
                                                                                        .replace(/[^\d]/g, "")
                                                                                ) || 0;

                                                                                handleItemChange(
                                                                                    index,
                                                                                    "precio",
                                                                                    value
                                                                                );
                                                                            }}
                                                                            className={`
    w-full min-w-[125px] max-w-[150px]
    px-3 py-2
    border border-slate-200
    rounded-lg
    text-right
    text-sm
    transition-all
    ${item.tipo === ItemTipoGestioo.SERVICIO
                                                                                    ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                                                                                    : item.tipo === ItemTipoGestioo.PRODUCTO
                                                                                        ? "bg-slate-50 text-slate-700 cursor-not-allowed"
                                                                                        : "bg-white focus:outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-200"
                                                                                }
`}
                                                                        />

                                                                        {/* COSTO ORIGINAL */}
                                                                        {item.tipo === ItemTipoGestioo.PRODUCTO && precioCosto > 0 && (
                                                                            <div className="text-[11px] text-slate-500 whitespace-nowrap">
                                                                                Costo:{" "}
                                                                                {formatearPrecio(
                                                                                    precioCosto,
                                                                                    moneda,
                                                                                    tasa
                                                                                )}
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                </td>

                                                                {/* % GANANCIA */}
                                                                <td className="px-3 py-3 text-center">
                                                                    {item.tipo === ItemTipoGestioo.PRODUCTO ? (
                                                                        <div className="flex flex-col items-center">
                                                                            <div
                                                                                className={`text-sm font-semibold ${margenGanancia > 0 ? "text-emerald-600" : "text-slate-500"
                                                                                    }`}
                                                                            >
                                                                                {redondearDecimal(
                                                                                    margenGanancia,
                                                                                    2
                                                                                ).toLocaleString("es-CL", {
                                                                                    minimumFractionDigits: 0,
                                                                                    maximumFractionDigits: 2,
                                                                                })}%
                                                                            </div>

                                                                            {gananciaItemCLP > 0 && (
                                                                                <div className="text-xs text-emerald-500 mt-1">
                                                                                    + {formatearPrecio(gananciaItemCLP, moneda, tasa)}
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    ) : (
                                                                        <span className="text-slate-300">—</span>
                                                                    )}
                                                                </td>

                                                                {/* IVA */}
                                                                <td className="px-4 py-3 text-center">
                                                                    {item.tipo !== ItemTipoGestioo.ADICIONAL ? (
                                                                        <div className="flex flex-col items-center gap-1">
                                                                            <input
                                                                                type="checkbox"
                                                                                checked={item.tieneIVA || false}
                                                                                onChange={(e) =>
                                                                                    handleItemChange(index, "tieneIVA", e.target.checked)
                                                                                }
                                                                                className="w-4 h-4 text-cyan-600 border-slate-300 rounded"
                                                                            />

                                                                            {item.tieneIVA && valores.iva > 0 && (
                                                                                <span className="text-[11px] text-slate-500 whitespace-nowrap">
                                                                                    {formatearPrecio(valores.iva, moneda, tasa)}
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                    ) : (
                                                                        <span className="text-slate-300">—</span>
                                                                    )}
                                                                </td>

                                                                {/* DESCUENTO */}
                                                                <td className="px-4 py-3 text-center">
                                                                    <div className="flex items-center justify-center gap-2">

                                                                        {/* Checkbox */}
                                                                        <input
                                                                            type="checkbox"
                                                                            checked={item.tieneDescuento || false}
                                                                            onChange={(e) => {
                                                                                const checked = e.target.checked;

                                                                                handleItemChange(index, "tieneDescuento", checked);

                                                                                // Si se apaga el descuento → limpiar porcentaje
                                                                                if (!checked) {
                                                                                    handleItemChange(index, "porcentaje", 0);
                                                                                }
                                                                            }}
                                                                            className="w-4 h-4"
                                                                        />

                                                                        {/* Input SIEMPRE visible, pero desactivado si el checkbox no está activo */}
                                                                        <input
                                                                            type="number"
                                                                            min={0}
                                                                            max={100}
                                                                            step={0.01}
                                                                            inputMode="decimal"
                                                                            value={
                                                                                item.porcentaje ?? 0
                                                                            }
                                                                            disabled={
                                                                                !item.tieneDescuento
                                                                            }
                                                                            onChange={(e) => {
                                                                                /*
                                                                                 * Permitir porcentajes enteros o
                                                                                 * decimales de hasta dos posiciones.
                                                                                 */
                                                                                const rawValue =
                                                                                    e.currentTarget
                                                                                        .valueAsNumber;

                                                                                const value =
                                                                                    Number.isNaN(rawValue)
                                                                                        ? 0
                                                                                        : Math.min(
                                                                                            100,
                                                                                            Math.max(
                                                                                                0,
                                                                                                rawValue
                                                                                            )
                                                                                        );

                                                                                handleItemChange(
                                                                                    index,
                                                                                    "porcentaje",
                                                                                    value
                                                                                );
                                                                            }}
                                                                            className={`w-16 border rounded px-2 py-1 text-sm text-center ${item.tieneDescuento
                                                                                ? "border-slate-300 bg-white"
                                                                                : "bg-slate-100 text-slate-400"
                                                                                }`}
                                                                        />
                                                                        <span className="text-xs">%</span>
                                                                    </div>
                                                                </td>

                                                                {/* NETO */}
                                                                <td className="px-3 py-3 text-right align-middle whitespace-nowrap">
                                                                    <span className="inline-block min-w-max text-sm font-medium tabular-nums">
                                                                        {item.tipo === ItemTipoGestioo.ADICIONAL
                                                                            ? "—"
                                                                            : formatearPrecio(
                                                                                valores.neto,
                                                                                moneda,
                                                                                tasa
                                                                            )}
                                                                    </span>
                                                                </td>

                                                                {/* SUBTOTAL / TOTAL ITEM */}
                                                                <td className="px-3 py-3 text-right align-middle whitespace-nowrap">
                                                                    <span className="inline-block min-w-max text-sm font-bold text-slate-900 tabular-nums">
                                                                        {item.tipo === ItemTipoGestioo.ADICIONAL
                                                                            ? "—"
                                                                            : formatearPrecio(
                                                                                valores.total,
                                                                                moneda,
                                                                                tasa
                                                                            )}
                                                                    </span>
                                                                </td>

                                                                {/* ACCIÓN */}
                                                                <td className="px-4 py-3 text-center">
                                                                    <div className="flex items-center justify-center gap-2">
                                                                        {item.tipo !== ItemTipoGestioo.ADICIONAL && (
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => handleEditarItem(item)}
                                                                                className="p-2 text-slate-500 hover:text-slate-700"
                                                                            >
                                                                                <EditOutlined />
                                                                            </button>
                                                                        )}
                                                                        <button
                                                                            type="button"
                                                                            onClick={() =>
                                                                                handleRemoveItem(index)
                                                                            }
                                                                            className="p-2 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors duration-200"
                                                                            title="Eliminar ítem"
                                                                        >
                                                                            <DeleteOutlined className="text-lg" />
                                                                        </button>
                                                                    </div>
                                                                </td>
                                                                {/* EQUIPO */}
                                                                <td className="px-4 py-4 text-center">
                                                                    {item.tipo !== ItemTipoGestioo.ADICIONAL ? (
                                                                        item.equipoId ? (
                                                                            <div className="flex flex-col items-center gap-1">
                                                                                <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-50 border border-green-200 rounded-lg text-xs text-green-700 font-medium max-w-[120px] truncate">
                                                                                    {item.equipo?.serial ?? `#${item.equipoId}`}
                                                                                </span>
                                                                                <button
                                                                                    onClick={() => {
                                                                                        const updated = itemsLocal.map(i =>
                                                                                            i.id === item.id ? { ...i, equipoId: null, equipo: null } : i
                                                                                        );
                                                                                        syncItems(updated);
                                                                                        if (typeof item.id === "number" && item.id > 0) {
                                                                                            onVincularEquipo?.(item.id, null);
                                                                                        }
                                                                                    }}
                                                                                    className="text-red-400 hover:text-red-600 text-xs underline"
                                                                                >
                                                                                    Desvincular
                                                                                </button>
                                                                            </div>
                                                                        ) : (
                                                                            <div className="flex flex-col items-center gap-1">
                                                                                <button
                                                                                    onClick={() => onAbrirCrearEquipo?.(item)}
                                                                                    className="inline-flex items-center gap-1 px-2 py-1 border border-dashed border-cyan-300 text-cyan-600 rounded-lg text-xs hover:bg-cyan-50 transition whitespace-nowrap"
                                                                                >
                                                                                    <PlusOutlined /> Crear
                                                                                </button>
                                                                                <button
                                                                                    onClick={() => onAbrirSeleccionEquipo?.(item)}
                                                                                    className="inline-flex items-center gap-1 px-2 py-1 border border-dashed border-emerald-300 text-emerald-600 rounded-lg text-xs hover:bg-emerald-50 transition whitespace-nowrap"
                                                                                >
                                                                                    <SearchOutlined /> Existente
                                                                                </button>
                                                                            </div>
                                                                        )
                                                                    ) : (
                                                                        <span className="text-slate-300">—</span>
                                                                    )}
                                                                </td>
                                                            </tr>
                                                        );
                                                    })
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>

                                {/* PIE DE TABLA CON TOTALES Y MONEDA */}
                                {itemsLocal.length > 0 && (
                                    <div className="px-4 py-3 bg-slate-50 border-t border-slate-200">
                                        <div className="flex justify-between items-center">
                                            <div className="text-sm text-slate-600">
                                                Mostrando {itemsLocal.length} ítem
                                                {itemsLocal.length !== 1 ? "s" : ""}
                                            </div>
                                            <div className="text-sm font-medium text-slate-700">
                                                Moneda:{" "}
                                                {moneda === "USD"
                                                    ? "Dólares (USD)"
                                                    : "Pesos Chilenos (CLP)"}
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* DETALLE DE PRODUCTOS (FUERA DE LA TABLA) */}
                                {itemsLocal.some(
                                    (i) => i.tipo !== ItemTipoGestioo.ADICIONAL && i.descripcion
                                ) && (
                                        <div className="mt-6 bg-slate-50 rounded-xl border border-slate-200 p-5">
                                            <h4 className="text-sm font-semibold text-slate-700 mb-3">
                                                Detalle de productos de esta cotización
                                            </h4>

                                            <ul className="space-y-2 text-sm text-slate-600">
                                                {itemsLocal
                                                    .filter(
                                                        (item) =>
                                                            item.tipo !== ItemTipoGestioo.ADICIONAL &&
                                                            item.descripcion
                                                    )
                                                    .map((item, idx) => (
                                                        <li key={`${item.id}-desc-${idx}`}>
                                                            <span className="font-medium text-slate-800">
                                                                {item.nombre}
                                                            </span>
                                                            {": "}
                                                            <span>{item.descripcion}</span>
                                                        </li>
                                                    ))}
                                            </ul>
                                        </div>
                                    )}
                            </div>
                        </div>

                        {/* RESUMEN + COMENTARIOS */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
                            <div className="bg-gradient-to-br from-white to-slate-50 rounded-2xl border border-slate-200 p-6 shadow-sm">
                                <div className="flex items-center justify-between mb-6">
                                    <h3 className="text-xl font-bold text-slate-800">
                                        Resumen Financiero
                                    </h3>
                                    <div className="text-sm font-medium text-slate-600 bg-slate-100 px-3 py-1 rounded-lg">
                                        {moneda === "USD"
                                            ? "USD - Dólares"
                                            : "CLP - Pesos Chilenos"}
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
                                                tasa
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
                                                ).toLocaleString("es-CL", {
                                                    minimumFractionDigits: 0,
                                                    maximumFractionDigits: 2,
                                                })}%
                                            </div>
                                        </div>

                                        <div className="font-bold text-emerald-600 tabular-nums">
                                            +{" "}
                                            {formatearMontoFinal(
                                                gananciaBrutaProductos,
                                                moneda,
                                                tasa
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
                                                    tasa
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
                                                tasa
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
                                                    tasa
                                                )}`
                                                : formatearMontoFinal(
                                                    0,
                                                    moneda,
                                                    tasa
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
                                                tasa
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
                                                    tasa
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
                                                tasa
                                            )}
                                        </div>
                                    </div>

                                    {/* EQUIVALENTE CLP (`total` ya está en CLP: no se multiplica por la tasa) */}
                                    {moneda === "USD" && (
                                        <div className="mt-4 pt-4 border-t border-slate-200 flex justify-between text-sm">
                                            <span className="text-slate-500">
                                                Equivalente en CLP
                                            </span>

                                            <span className="font-semibold text-slate-700 tabular-nums">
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
                                    className="w-full h-48 border-2 border-slate-200 rounded-xl px-4 py-3 text-base focus:outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-200 transition-all resize-none bg-white"
                                    placeholder="Agregue comentarios, notas o instrucciones especiales para esta cotización..."
                                    value={cotizacion.comentariosCotizacion ?? ""}
                                    onChange={(e) =>
                                        onUpdateCotizacion({
                                            ...cotizacion,
                                            comentariosCotizacion: e.target.value,
                                        })
                                    }
                                />

                                <div className="mt-4 text-sm text-slate-500">
                                    <InfoCircleOutlined className="mr-2" />
                                    Estos comentarios serán visibles en el documento PDF
                                    generado
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* FOOTER */}
                <div className="sticky bottom-0 bg-white border-t border-slate-200 px-8 py-6 shadow-lg">
                    <div className="flex flex-col md:flex-row justify-between items-center gap-6">
                        <div className="text-sm text-slate-500">
                            <div>
                                Última actualización:{" "}
                                {new Date(
                                    cotizacion.updatedAt
                                ).toLocaleString("es-CL", {
                                    day: "2-digit",
                                    month: "2-digit",
                                    year: "numeric",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                    second: "2-digit",
                                    hour12: false,
                                })}
                            </div>

                            <div className="mt-1">
                                ID: {cotizacion.id} • Creada:{" "}
                                {new Date(
                                    cotizacion.createdAt
                                ).toLocaleDateString("es-CL")}
                            </div>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-4">
                            <button
                                type="button"
                                onClick={onClose}
                                className="px-8 py-3.5 rounded-xl bg-white text-slate-700 border-2 border-slate-300 hover:bg-slate-50 hover:border-slate-400 transition-all duration-200 font-semibold shadow-sm"
                            >
                                Cancelar
                            </button>

                            <button
                                type="button"
                                onClick={() => {
                                    const cotizacionActualizada = {
                                        ...cotizacion,
                                        items: itemsLocal,
                                    };

                                    onUpdateCotizacion(cotizacionActualizada);
                                    onGenerarPDF(cotizacionActualizada);
                                }}
                                className="px-8 py-3.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white hover:from-indigo-700 hover:to-purple-700 transition-all duration-200 font-semibold shadow-lg hover:shadow-xl flex items-center justify-center gap-3"
                            >
                                <PrinterOutlined className="text-lg" />
                                <span>Generar PDF</span>
                            </button>

                            {cotizacion.estado === "APROBADA" && (
                                <button
                                    type="button"
                                    onClick={async () => {
                                        try {
                                            await apiFetch(`/cotizaciones/${cotizacion.id}/facturar`, {
                                                method: "POST",
                                            });

                                            onUpdate();
                                        } catch (error) {
                                            console.error(error);
                                        }
                                    }}
                                    className="px-8 py-3.5 rounded-xl bg-purple-600 text-white hover:bg-purple-700 transition-all font-semibold shadow-lg flex items-center gap-3"
                                >
                                    <DollarOutlined />
                                    Facturar
                                </button>
                            )}

                            <button
                                type="button"
                                onClick={onUpdate}
                                disabled={itemsLocal.length === 0 || apiLoading}
                                className="px-8 py-3.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 text-white hover:from-cyan-700 hover:to-blue-700 transition-all duration-200 font-semibold shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3"
                            >
                                {apiLoading ? (
                                    <>
                                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                        <span>Guardando...</span>
                                    </>
                                ) : (
                                    <>
                                        <CheckCircleOutlined className="text-lg" />
                                        <span>Guardar Cambios</span>
                                    </>
                                )}
                            </button>

                            {onGuardarYEnviar && (
                                <button
                                    type="button"
                                    onClick={onGuardarYEnviar}
                                    disabled={itemsLocal.length === 0 || apiLoading}
                                    className="px-8 py-3.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 transition-all duration-200 font-semibold shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3"
                                >
                                    {apiLoading ? (
                                        <>
                                            <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                            <span>Procesando...</span>
                                        </>
                                    ) : (
                                        <>
                                            <span>Guardar y Enviar</span>
                                        </>
                                    )}
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </motion.div>

            <EditServicioModal
                show={showEditServicio}
                servicio={servicioAEditar}
                apiLoading={apiLoading}
                onClose={() => {
                    setShowEditServicio(false);
                    setServicioAEditar(null);
                }}
                onSave={(data) => {
                    if (!servicioAEditar) return;

                    const newItems = itemsLocal.map(i =>
                        i.id === servicioAEditar.id
                            ? {
                                ...i,
                                nombre: data.nombre,
                                descripcion: data.descripcion,
                                precio: data.precio,
                                precioOriginalCLP: data.precio,
                                categoria: data.categoria,
                                duracionHoras: data.duracionHoras,
                            }
                            : i
                    );

                    syncItems(newItems);
                    setShowEditServicio(false);
                    setServicioAEditar(null);
                }}
            />
        </div>
    );
};

export default EditCotizacionModal;
