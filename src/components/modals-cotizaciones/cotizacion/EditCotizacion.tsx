// src/components/modals-cotizaciones/cotizacion/EditCotizacion.tsx
import React, { useEffect, useState, useRef } from "react";
import {
    CheckCircleOutlined,
    PrinterOutlined,
    DollarOutlined,
    TagOutlined,
} from "@ant-design/icons";
import {
    type CotizacionGestioo,
    ItemTipoGestioo,
    MonedaCotizacion,
    type CotizacionItemGestioo,
    type SeccionCotizacion,
    type EntidadGestioo
} from "../comun/types";

import { useApi } from "../comun/useApi"; // ajusta la ruta si es necesario

import { formatearPrecio, calcularTotales, estadoConfig, redondearDecimal, itemEnSeccion, ordenarSecciones } from "../comun/utils";
import { useDolarDelDia } from "../comun/DolarDelDia";
import MarcoModalCotizacion, { clasesBotonCotizacion, EtiquetaCotizacion } from "./partes/MarcoModalCotizacion";
import TablaItemsCotizacion from "./partes/TablaItemsCotizacion";
import ResumenCotizacion from "./partes/ResumenCotizacion";
import SeccionesCotizacionPanel from "./partes/SeccionesCotizacionPanel";
import { BloqueClienteCotizacion, BloqueConfiguracionCotizacion, AccionesItemsCotizacion } from "./partes/BloquesCotizacion";
import { useEditarServicioCotizacion } from "./partes/useEditarServicioCotizacion";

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
    // Lápiz de servicio: edita el servicio del catálogo (hook compartido con Nueva cotización) y
    // actualiza todos los ítems de ese servicio. En USD el precio visible se convierte con la tasa.
    const editarServicio = useEditarServicioCotizacion((item, datos, esDelCatalogo) => {
        const servicioId = item.servicioId ?? null;
        const enUSD = cotizacion?.moneda === "USD";
        const tasaActual = cotizacion?.tasaCambio || 1;
        syncItems(
            itemsLocal.map((i) =>
                (esDelCatalogo ? i.servicioId === servicioId : i.id === item.id)
                    ? {
                        ...i,
                        nombre: datos.nombre,
                        descripcion: datos.descripcion ?? "",
                        precioOriginalCLP: datos.precio,
                        precio: enUSD ? redondearDecimal(datos.precio / tasaActual, 2) : datos.precio,
                    }
                    : i
            )
        );
    });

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

    // Cambios desde la tabla compartida (cantidad, IVA, descuento, nombre, sección…):
    // se aplican todos juntos sobre el ítem y se sincroniza una sola vez con el padre.
    const handleCambiosItem = (
        objetivo: CotizacionItemGestioo,
        cambios: Partial<CotizacionItemGestioo>
    ) => {
        syncItems(itemsLocal.map((i) => (i.id === objetivo.id ? { ...i, ...cambios } : i)));
    };

    // Manejo de edición de ítems (abrir modal específico para servicios, o usar flujo existente para productos)
    const handleEditarItem = (item: CotizacionItemGestioo) => {
        if (item.tipo === ItemTipoGestioo.SERVICIO) {
            void editarServicio.abrir(item);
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

    // Totales y desglose financiero: los calcula ResumenCotizacion (compartido con Crear).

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


    // Renderizar el modal completo
    return (
        <MarcoModalCotizacion
            capa="z-[100]"
            titulo={
                <>
                    Editar cotización <span className="text-cyan-700">#{cotizacion.id}</span>
                </>
            }
            etiquetas={
                <>
                    <EtiquetaCotizacion className={estadoConfig[cotizacion.estado]?.color}>
                        {estadoConfig[cotizacion.estado]?.label}
                    </EtiquetaCotizacion>
                    <EtiquetaCotizacion>
                        <DollarOutlined />
                        {moneda === "USD" ? "Dólares (USD)" : "Pesos chilenos (CLP)"}
                    </EtiquetaCotizacion>
                    <EtiquetaCotizacion>
                        <TagOutlined />
                        {cotizacion.tipo}
                    </EtiquetaCotizacion>
                </>
            }
            onClose={onClose}
            pieIzquierda={
                <>
                    <div>
                        Última actualización:{" "}
                        {new Date(cotizacion.updatedAt).toLocaleString("es-CL", {
                            day: "2-digit",
                            month: "2-digit",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                            hour12: false,
                        })}
                    </div>
                    <div>
                        ID: {cotizacion.id} • Creada: {new Date(cotizacion.createdAt).toLocaleDateString("es-CL")}
                    </div>
                </>
            }
            pieAcciones={
                <>
                    <button type="button" onClick={onClose} className={clasesBotonCotizacion.cancelar}>
                        Cancelar
                    </button>

                    <button
                        type="button"
                        onClick={() => {
                            const cotizacionActualizada = { ...cotizacion, items: itemsLocal };
                            onUpdateCotizacion(cotizacionActualizada);
                            onGenerarPDF(cotizacionActualizada);
                        }}
                        className={clasesBotonCotizacion.secundario}
                    >
                        <PrinterOutlined />
                        Generar PDF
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
                            className={clasesBotonCotizacion.secundario}
                        >
                            <DollarOutlined />
                            Facturar
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={onUpdate}
                        disabled={itemsLocal.length === 0 || apiLoading}
                        className={clasesBotonCotizacion.principal}
                    >
                        {apiLoading ? (
                            <>
                                <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                                Guardando...
                            </>
                        ) : (
                            <>
                                <CheckCircleOutlined />
                                Guardar cambios
                            </>
                        )}
                    </button>

                    {onGuardarYEnviar && (
                        <button
                            type="button"
                            onClick={onGuardarYEnviar}
                            disabled={itemsLocal.length === 0 || apiLoading}
                            className={clasesBotonCotizacion.exito}
                        >
                            {apiLoading ? "Procesando..." : "Guardar y enviar"}
                        </button>
                    )}
                </>
            }
            fuera={editarServicio.elemento}
        >
            {/* DATOS DEL CLIENTE + CONFIGURACIÓN (bloques compartidos con Nueva cotización) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start mb-6">
                <BloqueClienteCotizacion
                    entidades={entidades}
                    entidadId={cotizacion.entidadId ?? cotizacion.entidad?.id ?? undefined}
                    onEntidad={(ent) =>
                        onUpdateCotizacion({ ...cotizacion, entidadId: ent.id, entidad: { ...ent } })
                    }
                    personaResponsable={cotizacion.personaResponsable}
                    onPersonaResponsable={(valor) =>
                        onUpdateCotizacion({ ...cotizacion, personaResponsable: valor })
                    }
                    entidadSeleccionada={cotizacion.entidad ?? null}
                    onCambiarDatoEntidad={(campo, valor) =>
                        onUpdateCotizacion({
                            ...cotizacion,
                            entidad: { ...cotizacion.entidad!, [campo]: valor },
                        })
                    }
                />

                <BloqueConfiguracionCotizacion
                    tipo={cotizacion.tipo}
                    onTipo={(tipo) => onUpdateCotizacion({ ...cotizacion, tipo })}
                    estado={cotizacion.estado}
                    onEstado={(estado) => onUpdateCotizacion({ ...cotizacion, estado })}
                    fecha={fechaInputValue}
                    onFecha={(valor) => onUpdateCotizacion({ ...cotizacion, fecha: valor })}
                    moneda={cotizacion.moneda || "CLP"}
                    onMoneda={handleCambioMoneda}
                    tasaCambio={cotizacion.tasaCambio || 1}
                    onTasaCambio={(valor) => onUpdateCotizacion({ ...cotizacion, tasaCambio: valor })}
                    dolarDelDia={dolarDelDia}
                />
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
                    className="mb-4"
                />

                {/* BOTONES DE PRODUCTOS / SERVICIOS (compartidos con Nueva cotización) */}
                <div className="mb-4">
                    <AccionesItemsCotizacion
                        onSeleccionarProducto={onCargarProductos}
                        onCrearProducto={onCrearProducto}
                        onSeleccionarServicio={onCargarServicios}
                    />
                </div>

                {/* TABLA DE ÍTEMS (compartida con Nueva cotización: mismo diseño) */}
                <TablaItemsCotizacion
                    titulo={nombreSeccionActual}
                    descripcion={secciones.find((sec) => sec.id === seccionActual)?.descripcion}
                    items={itemsActivos}
                    moneda={moneda}
                    tasaCambio={tasa}
                    onCambiar={handleCambiosItem}
                    onEliminar={(item) =>
                        handleRemoveItem(itemsLocal.findIndex((i) => i.id === item.id))
                    }
                    onEditar={handleEditarItem}
                    onAbrirCrearEquipo={onAbrirCrearEquipo}
                    onAbrirSeleccionEquipo={onAbrirSeleccionEquipo}
                    onDesvincularEquipo={(item) => {
                        syncItems(
                            itemsLocal.map((i) =>
                                i.id === item.id ? { ...i, equipoId: null, equipo: null } : i
                            )
                        );
                        if (typeof item.id === "number" && item.id > 0) {
                            onVincularEquipo?.(item.id, null);
                        }
                    }}
                    seccionesDestino={[
                        ...(mostrarGeneral ? [{ id: null, nombre: "General (sin título)" }] : []),
                        ...secciones.map((sec) => ({ id: sec.id, nombre: sec.nombre })),
                    ]}
                    onMoverSeccion={(item, seccionId) =>
                        handleCambiosItem(item, { seccionId } as Partial<CotizacionItemGestioo>)
                    }
                />
            </div>

            {/* RESUMEN + COMENTARIOS (compartido con Nueva cotización: mismo diseño) */}
            <ResumenCotizacion
                items={itemsLocal}
                moneda={moneda}
                tasaCambio={tasa}
                comentarios={cotizacion.comentariosCotizacion}
                onComentarios={(texto) =>
                    onUpdateCotizacion({ ...cotizacion, comentariosCotizacion: texto })
                }
                className="mb-8"
            />
        </MarcoModalCotizacion>
    );
};

export default EditCotizacionModal;