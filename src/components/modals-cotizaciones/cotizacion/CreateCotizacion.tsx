// src/components/modals-cotizaciones/cotizacion/CreateCotizacion.tsx
import React, { useState } from "react";
import type {
    FormData,
    EntidadGestioo,
    SeccionCotizacion,
    CotizacionItemGestioo
} from "../comun/types";
import { ItemTipoGestioo } from "../comun/types";
import { formatearPrecio, calcularTotales, estadoConfig } from "../comun/utils";

import { message } from "antd";
import TablaItemsCotizacion from "./partes/TablaItemsCotizacion";
import ResumenCotizacion from "./partes/ResumenCotizacion";
import SeccionesCotizacionPanel from "./partes/SeccionesCotizacionPanel";
import { BloqueClienteCotizacion, BloqueConfiguracionCotizacion, AccionesItemsCotizacion } from "./partes/BloquesCotizacion";
import { useEditarServicioCotizacion } from "./partes/useEditarServicioCotizacion";
import ArmarCotizacionIaModal from "./ArmarCotizacionIaModal";
import { useDolarDelDia } from "../comun/DolarDelDia";
import MarcoModalCotizacion, { clasesBotonCotizacion, EtiquetaCotizacion } from "./partes/MarcoModalCotizacion";

// Props del modal de creación de cotización
interface CreateCotizacionModalProps {
    show: boolean;
    onClose: () => void;
    formData: FormData;
    setFormData: (data: FormData) => void;
    items: any[];
    setItems: React.Dispatch<React.SetStateAction<CotizacionItemGestioo[]>>;
    entidades: EntidadGestioo[];
    filtroOrigen: string;
    setFiltroOrigen: (origen: string) => void;
    onCargarProductos: (mostrarSelector?: boolean) => void;
    onCargarServicios: () => void;
    onAddItem: (tipo: ItemTipoGestioo, seccionId?: number) => void;
    onUpdateItem: (id: number, field: string, value: any) => void;
    onRemoveItem: (id: number) => void;
    onCrearCotizacion: (agregarAlFunnel?: boolean) => void;
    onCrearYEnviarCotizacion?: (agregarAlFunnel?: boolean) => void;
    puedeUsarFunnel?: boolean;
    onCrearEmpresa: () => void;
    onCrearProducto: () => void;
    onCrearPersona: () => void;
    onEditarPersona: (entidad: EntidadGestioo) => void;
    onEditarProducto: (item: CotizacionItemGestioo) => void;
    onEditarServicio: (item: CotizacionItemGestioo) => void;
    onCrearServicio: () => void;
    totales: any;
    apiLoading: boolean;
    onAbrirCrearEquipo?: (item: CotizacionItemGestioo) => void;
    onAbrirSeleccionEquipo?: (item: CotizacionItemGestioo) => void;
    onVincularEquipo?: (itemId: number, equipoId: number | null) => void;
    creatingAndSending?: boolean;
}

// Modal para crear una nueva cotización, con múltiples secciones y items, selección de entidad, y creación/edición rápida de productos y servicios
const CreateCotizacionModal: React.FC<CreateCotizacionModalProps> = ({
    show,
    onClose,
    formData,
    setFormData,
    items,
    setItems,
    entidades,
    filtroOrigen,
    setFiltroOrigen,
    onCargarProductos,
    onCargarServicios,
    onUpdateItem,
    onRemoveItem,
    onCrearCotizacion,
    onCrearEmpresa,
    onCrearProducto,
    onCrearPersona,
    onEditarPersona,
    onEditarProducto,
    onCrearServicio,
    apiLoading,
    onAbrirCrearEquipo,
    onAbrirSeleccionEquipo,
    onVincularEquipo,
    puedeUsarFunnel = false,
}) => {

    // Lápiz de servicio: edita el servicio del catálogo (hook compartido con Editar cotización)
    // y luego actualiza todos los ítems de ese servicio (o solo el ítem, si no viene del catálogo).
    const editarServicio = useEditarServicioCotizacion((item, datos, esDelCatalogo) => {
        const servicioId = item.servicioId ?? null;
        setItems((prev) =>
            prev.map((i) =>
                (esDelCatalogo ? i.servicioId === servicioId : i.id === item.id)
                    ? {
                        ...i,
                        nombre: datos.nombre,
                        descripcion: datos.descripcion ?? "",
                        precio: datos.precio,
                        precioOriginalCLP: datos.precio,
                    }
                    : i
            )
        );
    });

    const [
        agregarAlFunnel,
        setAgregarAlFunnel
    ] = useState(false);

    // Dólar observado del día (Banco Central) para la tasa en USD.
    const dolarDelDia = useDolarDelDia(show);

    if (!show) return null;

    const moneda = formData.moneda;
    const tasaCambio = formData.tasaCambio ?? 1;

    // Totales y desglose financiero: los calcula ResumenCotizacion (compartido con Editar).

    const entidadSeleccionada = entidades.find(e => e.id.toString() === formData.entidadId);

    // Función para agregar nueva sección
    const agregarSeccion = () => {
        const nuevaSeccion: SeccionCotizacion = {
            id: Date.now(),
            nombre: `Sección ${formData.secciones.length + 1}`,
            descripcion: '',
            items: [],
            orden: formData.secciones.length
        };

        setFormData({
            ...formData,
            secciones: [...formData.secciones, nuevaSeccion],
            seccionActiva: nuevaSeccion.id
        });
    };

    // Motivo por el cual el botón de crear cotización está deshabilitado
    const motivoDeshabilitado = () => {
        if (!formData.entidadId) return "Debes seleccionar una entidad.";
        if (!formData.estadoCotizacion) return "Debes seleccionar el estado.";
        if (items.length === 0) return "Agrega al menos un producto o servicio.";
        if (apiLoading) return "La cotización se está procesando.";
        return "";
    };


    // Función para eliminar sección
    const eliminarSeccion = (seccionId: number) => {
        if (formData.secciones.length <= 1) {
            message.warning({
                content: "La cotización debe tener al menos una sección activa para continuar.",
                duration: 4,
            });
            return;
        }

        // Eliminar items de la sección que se va a eliminar
        const itemsAEliminar = items.filter(item => item.seccionId === seccionId);
        itemsAEliminar.forEach(item => onRemoveItem(item.id));

        const nuevasSecciones = formData.secciones.filter(s => s.id !== seccionId);
        const nuevaSeccionActiva = nuevasSecciones.length > 0 ? nuevasSecciones[0].id : 0;

        setFormData({
            ...formData,
            secciones: nuevasSecciones,
            seccionActiva: nuevaSeccionActiva
        });
    };

    // Función para actualizar sección
    const actualizarSeccion = (seccionId: number, campo: string, valor: string) => {
        setFormData({
            ...formData,
            secciones: formData.secciones.map(seccion =>
                seccion.id === seccionId ? { ...seccion, [campo]: valor } : seccion
            )
        });
    };

    // Función para cambiar sección activa
    const cambiarSeccionActiva = (seccionId: number) => {
        setFormData({
            ...formData,
            seccionActiva: seccionId
        });
    };

    // Obtener sección activa
    const seccionActiva = formData.secciones.find(s => s.id === formData.seccionActiva);
    const itemsSeccionActiva = items.filter(item => item.seccionId === formData.seccionActiva);

    const handleUpdateItem = (id: number, field: string, value: any) => {
        onUpdateItem(id, field, value);
    };

    const handleRemoveItem = (id: number) => {
        onRemoveItem(id);
    };

    // Calcular totales por sección
    const calcularTotalesSeccion = (seccionId: number) => {
        const itemsSeccion = items.filter(item => item.seccionId === seccionId);
        return calcularTotales(itemsSeccion);
    };


    // ===============================
    // FILTRO DE ENTIDADES POR TIPO
    // ===============================
    const entidadesFiltradas = entidades.filter((entidad) => {
        if (entidad.tipo !== formData.tipoEntidad) {
            return false;
        }

        if (
            formData.tipoEntidad === "EMPRESA" &&
            filtroOrigen !== "TODOS"
        ) {
            return entidad.origen === filtroOrigen;
        }

        return true;
    });

    const totalEntidadesPorTipo = entidades.filter(
        (entidad) => entidad.tipo === formData.tipoEntidad
    ).length;

    // Renderizar item individual
    // Renderizar el modal completo
    return (
        <MarcoModalCotizacion
            titulo="Nueva cotización"
            etiquetas={
                <>
                    {formData.estadoCotizacion && (
                        <EtiquetaCotizacion className={estadoConfig[formData.estadoCotizacion]?.color}>
                            {estadoConfig[formData.estadoCotizacion]?.label}
                        </EtiquetaCotizacion>
                    )}
                    <EtiquetaCotizacion>
                        {formData.moneda === "USD" ? "Dólares (USD)" : "Pesos chilenos (CLP)"}
                    </EtiquetaCotizacion>
                </>
            }
            onClose={onClose}
            pieIzquierda={
                puedeUsarFunnel && (
                    <label className="flex max-w-md cursor-pointer select-none items-start gap-3 rounded-xl border border-violet-200 bg-violet-50/60 px-4 py-3">
                        <input
                            type="checkbox"
                            checked={agregarAlFunnel}
                            onChange={(e) => setAgregarAlFunnel(e.target.checked)}
                            className="mt-0.5 h-4 w-4 rounded border-violet-300 accent-violet-600"
                        />
                        <div>
                            <div className="text-sm font-semibold text-violet-800">
                                Añadir al Funnel automáticamente
                            </div>
                            <div className="mt-0.5 text-xs text-violet-600">
                                Se creará una oportunidad comercial vinculada a esta cotización.
                            </div>
                        </div>
                    </label>
                )
            }
            pieAcciones={
                <>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={apiLoading}
                        className={clasesBotonCotizacion.cancelar}
                    >
                        Cancelar
                    </button>
                    <button
                        type="button"
                        onClick={() => onCrearCotizacion(agregarAlFunnel)}
                        disabled={
                            !formData.entidadId ||
                            !formData.estadoCotizacion ||
                            items.length === 0 ||
                            !!motivoDeshabilitado() ||
                            apiLoading
                        }
                        title={motivoDeshabilitado()}
                        className={clasesBotonCotizacion.principal}
                    >
                        {apiLoading
                            ? "Creando..."
                            : agregarAlFunnel
                                ? "Crear y añadir al Funnel"
                                : "Crear Cotización"}
                    </button>
                </>
            }
            fuera={editarServicio.elemento}
        >
                    <div className="space-y-6">
                        {/* BLOQUE PRINCIPAL */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                            <BloqueClienteCotizacion
                                tipoEntidad={formData.tipoEntidad as "EMPRESA" | "PERSONA"}
                                onTipoEntidad={(tipo) => {
                                    setFormData({ ...formData, tipoEntidad: tipo, entidadId: "", personaResponsable: "" });
                                    if (tipo === "PERSONA") setFiltroOrigen("TODOS");
                                }}
                                filtroOrigen={filtroOrigen}
                                onFiltroOrigen={setFiltroOrigen}
                                entidades={entidadesFiltradas}
                                entidadId={formData.entidadId ? Number(formData.entidadId) : undefined}
                                onEntidad={(ent) => setFormData({ ...formData, entidadId: String(ent.id) })}
                                resumenOpciones={`Mostrando ${entidadesFiltradas.length} de ${totalEntidadesPorTipo} ${formData.tipoEntidad === "PERSONA" ? "personas" : "empresas"}`}
                                onCrearEmpresa={onCrearEmpresa}
                                onCrearPersona={onCrearPersona}
                                onEditarPersona={onEditarPersona}
                                personaResponsable={formData.personaResponsable}
                                onPersonaResponsable={(valor) => setFormData({ ...formData, personaResponsable: valor })}
                                entidadSeleccionada={formData.entidadId ? entidadSeleccionada ?? null : null}
                            />

                            <BloqueConfiguracionCotizacion
                                estado={formData.estadoCotizacion}
                                onEstado={(estado) => setFormData({ ...formData, estadoCotizacion: estado })}
                                etiquetaEstado="Estado Inicial"
                                moneda={formData.moneda}
                                onMoneda={(nueva) =>
                                    setFormData({
                                        ...formData,
                                        moneda: nueva,
                                        tasaCambio:
                                            nueva === "USD"
                                                ? dolarDelDia?.valor || (formData.tasaCambio > 1 ? formData.tasaCambio : 950)
                                                : 1,
                                    })
                                }
                                tasaCambio={formData.tasaCambio}
                                onTasaCambio={(tasa) => setFormData({ ...formData, tasaCambio: tasa })}
                                dolarDelDia={dolarDelDia}
                            />

                            {/* SECCIONES DE COTIZACIÓN (panel compartido con Editar cotización) */}
                            <SeccionesCotizacionPanel
                                className="md:col-span-2"
                                secciones={formData.secciones}
                                seccionActiva={formData.seccionActiva}
                                mostrarGeneral={false}
                                totalTexto={(seccionId) =>
                                    formatearPrecio(
                                        calcularTotalesSeccion(seccionId as number).total,
                                        formData.moneda,
                                        formData.tasaCambio
                                    )
                                }
                                cantidadItems={(seccionId) => items.filter((i) => i.seccionId === seccionId).length}
                                onSeleccionar={(seccionId) => seccionId !== null && cambiarSeccionActiva(seccionId)}
                                onAgregar={agregarSeccion}
                                onEliminar={eliminarSeccion}
                                onActualizar={actualizarSeccion}
                                puedeEliminar={() => formData.secciones.length > 1}
                            />

                            {/* BOTONES DE PRODUCTOS / SERVICIOS (compartidos con Editar) - Solo si hay sección activa */}
                            {seccionActiva && (
                                <AccionesItemsCotizacion
                                    onSeleccionarProducto={() => onCargarProductos(true)}
                                    onCrearProducto={onCrearProducto}
                                    onSeleccionarServicio={onCargarServicios}
                                    onCrearServicio={onCrearServicio}
                                    extra={
                                        <>
                                    {/* La IA propone ítems del catálogo; se revisan antes de agregarlos a la sección activa */}
                                            <ArmarCotizacionIaModal
                                                seccionId={seccionActiva.id}
                                                onAgregar={(nuevos) => setItems((prev) => [...prev, ...nuevos])}
                                                entidades={entidades}
                                                tasaSugerida={dolarDelDia?.valor ?? null}
                                                onAplicarDatos={(datos) => {
                                                    // Si se elige el cliente, se muestran todos los orígenes para que aparezca en el selector.
                                                    if (datos.entidadId) setFiltroOrigen("TODOS");
                                                    setFormData({ ...formData, ...datos });
                                                }}
                                            />
                                        </>
                                    }
                                />
                            )}

                            {/* TABLA DE ÍTEMS (compartida con Editar cotización) - Solo si hay sección activa */}
                            {seccionActiva && (
                                <TablaItemsCotizacion
                                    titulo={seccionActiva.nombre}
                                    descripcion={seccionActiva.descripcion}
                                    items={itemsSeccionActiva}
                                    moneda={formData.moneda}
                                    tasaCambio={formData.tasaCambio}
                                    onCambiar={(item, cambios) =>
                                        Object.entries(cambios).forEach(([campo, valor]) =>
                                            handleUpdateItem(item.id, campo, valor)
                                        )
                                    }
                                    onEliminar={(item) => handleRemoveItem(item.id)}
                                    onEditar={(item) => {
                                        if (item.tipo === ItemTipoGestioo.PRODUCTO) onEditarProducto(item);
                                        if (item.tipo === ItemTipoGestioo.SERVICIO) editarServicio.abrir(item);
                                    }}
                                    onAbrirCrearEquipo={onAbrirCrearEquipo}
                                    onAbrirSeleccionEquipo={onAbrirSeleccionEquipo}
                                    onDesvincularEquipo={(item) => onVincularEquipo?.(item.id, null)}
                                />
                            )}

                            {/* RESUMEN DE SECCIONES */}
                            {formData.secciones.length > 1 && (
                                <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50">
                                    <h4 className="font-semibold text-slate-700 mb-3">Resumen por Sección</h4>
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                                        {formData.secciones.map((seccion) => {
                                            const totalesSeccion = calcularTotalesSeccion(seccion.id);
                                            const itemsCount = items.filter(item => item.seccionId === seccion.id).length;

                                            // Si la sección no tiene items, no mostrarla en el resumen
                                            return (
                                                <div
                                                    key={seccion.id}
                                                    className={`p-3 rounded-lg border cursor-pointer transition-colors ${formData.seccionActiva === seccion.id
                                                        ? 'bg-cyan-100 border-cyan-300'
                                                        : 'bg-white border-slate-200 hover:border-cyan-200'
                                                        }`}
                                                    onClick={() => cambiarSeccionActiva(seccion.id)}
                                                >
                                                    <div className="flex justify-between items-start mb-2">
                                                        <h5 className="font-medium text-slate-800 text-sm">
                                                            {seccion.nombre}
                                                        </h5>
                                                        <span className="text-xs text-slate-500 bg-slate-100 px-2 py-1 rounded-full">
                                                            {itemsCount} items
                                                        </span>
                                                    </div>
                                                    <p className="text-xs text-slate-600 mb-2 line-clamp-2">
                                                        {seccion.descripcion || 'Sin descripción'}
                                                    </p>
                                                    <p className="text-sm font-bold text-cyan-700">
                                                        {formatearPrecio(totalesSeccion.total, formData.moneda, formData.tasaCambio)}
                                                    </p>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {/* RESUMEN + COMENTARIOS (compartido con Editar cotización) */}
                            <ResumenCotizacion
                                items={items}
                                moneda={moneda}
                                tasaCambio={tasaCambio}
                                comentarios={formData.comentariosCotizacion}
                                onComentarios={(texto) =>
                                    setFormData({ ...formData, comentariosCotizacion: texto })
                                }
                            />
                        </div>
                    </div>
        </MarcoModalCotizacion>
    );
};

export default CreateCotizacionModal;