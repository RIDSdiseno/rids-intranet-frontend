// src/components/modals-cotizaciones/cotizacion/partes/BloquesCotizacion.tsx
// Bloques del formulario de cotización compartidos por «Nueva cotización» y «Editar cotización».
// Diseño: el de Nueva cotización. Solo presentación: cada modal entrega valores y callbacks.
//
//   BloqueClienteCotizacion       → tipo/origen (opcional), selector de entidad, crear/editar,
//                                   persona responsable y datos de la entidad (tarjeta o campos editables)
//   BloqueConfiguracionCotizacion → tipo, estado, fecha (opcional), moneda y tasa de cambio
//   AccionesItemsCotizacion       → botones para agregar productos y servicios a la sección activa
import React from "react";
import { Select } from "antd";
import { PlusOutlined, BuildOutlined, InfoCircleOutlined } from "@ant-design/icons";
import type { EntidadGestioo, MonedaCotizacion, OrigenEntidadGestioo } from "../../comun/types";
import { EstadoCotizacionGestioo, TipoCotizacionGestioo } from "../../comun/types";
import { estadoConfig, formatearRut, validarRut } from "../../comun/utils";
import InputDecimal from "../../comun/InputDecimal";
import { AvisoDolarDelDia, type DolarDelDia } from "../../comun/DolarDelDia";

const claseCampo =
    "w-full px-3 py-2 text-sm rounded-xl bg-white border border-cyan-200 text-slate-700 focus:outline-none focus:ring-2 focus:ring-cyan-400 transition";
const claseEtiqueta = "block text-xs font-medium text-slate-600 mb-1";
const claseTarjeta = "p-4 border border-cyan-200 rounded-2xl bg-white relative shadow-sm";

const normalizarTexto = (texto: string) =>
    texto.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const normalizarRut = (rut: string) => rut.replace(/[.\-\s]/g, "").toLowerCase();

/* =====================================================================
   CLIENTE
===================================================================== */
interface BloqueClienteProps {
    /** Tipo de entidad (Crear). Si no viene, no se muestra el selector de tipo ni el de origen. */
    tipoEntidad?: "EMPRESA" | "PERSONA";
    onTipoEntidad?: (tipo: "EMPRESA" | "PERSONA") => void;
    filtroOrigen?: string;
    onFiltroOrigen?: (origen: string) => void;

    /** Opciones del selector (ya filtradas por el modal) */
    entidades: EntidadGestioo[];
    entidadId: number | null | undefined;
    onEntidad: (entidad: EntidadGestioo) => void;
    /** Texto bajo el selector, p. ej. «Mostrando 12 de 225 empresas» */
    resumenOpciones?: string;

    onCrearEmpresa?: () => void;
    onCrearPersona?: () => void;
    onEditarPersona?: (entidad: EntidadGestioo) => void;

    personaResponsable?: string | null;
    onPersonaResponsable?: (valor: string) => void;

    entidadSeleccionada?: EntidadGestioo | null;
    /** Si viene, los datos de la entidad se editan aquí (Editar); si no, se muestra una tarjeta (Crear) */
    onCambiarDatoEntidad?: (campo: keyof EntidadGestioo, valor: any) => void;
}

export const BloqueClienteCotizacion: React.FC<BloqueClienteProps> = ({
    tipoEntidad,
    onTipoEntidad,
    filtroOrigen,
    onFiltroOrigen,
    entidades,
    entidadId,
    onEntidad,
    resumenOpciones,
    onCrearEmpresa,
    onCrearPersona,
    onEditarPersona,
    personaResponsable,
    onPersonaResponsable,
    entidadSeleccionada,
    onCambiarDatoEntidad,
}) => {
    const esPersona = tipoEntidad === "PERSONA";

    return (
        <div className={claseTarjeta}>
            <h3 className="font-semibold text-slate-700 mb-3">Información del Cliente</h3>

            <div className="space-y-4">
                {/* Tipo de entidad */}
                {tipoEntidad && onTipoEntidad && (
                    <div>
                        <label className={claseEtiqueta}>
                            Tipo de Entidad <span className="text-rose-500">*</span>
                        </label>
                        <select
                            value={tipoEntidad}
                            onChange={(e) => onTipoEntidad(e.target.value as "EMPRESA" | "PERSONA")}
                            className={claseCampo}
                        >
                            <option value="EMPRESA">Empresa</option>
                            <option value="PERSONA">Persona</option>
                        </select>
                    </div>
                )}

                {/* Filtro por origen (solo empresas) */}
                {tipoEntidad === "EMPRESA" && onFiltroOrigen && (
                    <div>
                        <label className={claseEtiqueta}>Filtrar por Origen</label>
                        <select
                            value={filtroOrigen}
                            onChange={(e) => onFiltroOrigen(e.target.value)}
                            className={claseCampo}
                        >
                            <option value="TODOS">Todos los orígenes</option>
                            <option value="RIDS">RIDS</option>
                            <option value="ECONNET">ECONNET</option>
                            <option value="OTRO">OTRO</option>
                        </select>
                    </div>
                )}

                {/* Botones de creación */}
                {(onCrearEmpresa || onCrearPersona) && (
                    <div className="flex gap-2">
                        {!esPersona && onCrearEmpresa ? (
                            <button
                                type="button"
                                onClick={onCrearEmpresa}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs hover:bg-blue-700 transition"
                            >
                                <PlusOutlined /> Crear Empresa
                            </button>
                        ) : (
                            <>
                                {onCrearPersona && (
                                    <button
                                        type="button"
                                        onClick={onCrearPersona}
                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs hover:bg-emerald-700 transition"
                                    >
                                        <PlusOutlined /> Crear Persona
                                    </button>
                                )}
                                {entidadSeleccionada && onEditarPersona && (
                                    <button
                                        type="button"
                                        onClick={() => onEditarPersona(entidadSeleccionada)}
                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 text-white text-xs hover:bg-amber-600 transition"
                                    >
                                        <BuildOutlined /> Editar
                                    </button>
                                )}
                            </>
                        )}
                    </div>
                )}

                {/* Selector de entidad */}
                <div>
                    <label className={claseEtiqueta}>
                        Entidad <span className="text-rose-500">*</span>
                    </label>
                    <Select
                        showSearch
                        placeholder={
                            esPersona
                                ? "Seleccione una persona…"
                                : tipoEntidad
                                    ? "Seleccione una empresa…"
                                    : "Buscar entidad por nombre o RUT…"
                        }
                        value={entidadId ?? undefined}
                        disabled={entidades.length === 0}
                        className="w-full"
                        optionFilterProp="label"
                        onChange={(valor: number) => {
                            const ent = entidades.find((e) => e.id === valor);
                            if (ent) onEntidad(ent);
                        }}
                        filterOption={(input, option) => {
                            const busqueda = normalizarTexto(input);
                            const etiqueta = normalizarTexto(String(option?.label ?? ""));
                            const rut = normalizarRut(String((option as any)?.rut ?? ""));
                            return (
                                etiqueta.includes(busqueda) ||
                                (normalizarRut(input).length > 0 && rut.includes(normalizarRut(input)))
                            );
                        }}
                        options={entidades.map((ent) => ({
                            value: ent.id,
                            label: `${ent.nombre}${ent.rut ? ` (${ent.rut})` : ""}${ent.origen ? ` · ${ent.origen}` : ""}`,
                            rut: ent.rut ?? "",
                        }))}
                        notFoundContent="No se encontraron entidades"
                    />
                    {resumenOpciones && <p className="text-xs text-slate-500 mt-1">{resumenOpciones}</p>}
                </div>

                {/* Persona responsable */}
                {onPersonaResponsable && (
                    <div>
                        <label className={claseEtiqueta}>Persona Responsable</label>
                        <input
                            type="text"
                            value={personaResponsable ?? ""}
                            onChange={(e) => onPersonaResponsable(e.target.value)}
                            placeholder="Ej. Juan Pérez"
                            className={claseCampo}
                        />
                    </div>
                )}

                {/* Datos de la entidad: editables (Editar) o tarjeta informativa (Crear) */}
                {entidadSeleccionada && onCambiarDatoEntidad ? (() => {
                    // Misma regla que los modales de entidad: nombre obligatorio; RUT opcional,
                    // pero si se escribe debe ser válido. Guardar también lo revisa (validarCotizacion).
                    const rutTexto = String(entidadSeleccionada.rut ?? "").trim();
                    const errorNombre = !String(entidadSeleccionada.nombre ?? "").trim()
                        ? "El nombre es obligatorio"
                        : null;
                    const errorRut =
                        rutTexto && !validarRut(formatearRut(rutTexto))
                            ? "RUT no válido. Verifique el dígito verificador."
                            : null;
                    const claseCampoError =
                        "w-full px-3 py-2 text-sm rounded-xl bg-white border border-rose-300 text-slate-700 focus:outline-none focus:ring-2 focus:ring-rose-300 transition";

                    return (
                        <div className="rounded-xl border border-cyan-100 bg-cyan-50/40 p-3">
                            <p className="mb-2 text-xs font-medium text-cyan-800">
                                Datos de la entidad (se actualizan al guardar la cotización)
                            </p>
                            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                <div className="md:col-span-2">
                                    <label className={claseEtiqueta}>
                                        Razón social <span className="text-rose-500">*</span>
                                    </label>
                                    <input
                                        type="text"
                                        value={entidadSeleccionada.nombre || ""}
                                        onChange={(e) => onCambiarDatoEntidad("nombre", e.target.value)}
                                        className={errorNombre ? claseCampoError : claseCampo}
                                        placeholder="Nombre de la entidad"
                                    />
                                    {errorNombre && <p className="mt-1 text-xs text-rose-600">{errorNombre}</p>}
                                </div>
                                <div>
                                    <label className={claseEtiqueta}>RUT</label>
                                    <input
                                        type="text"
                                        value={rutTexto ? formatearRut(rutTexto) : ""}
                                        onChange={(e) => onCambiarDatoEntidad("rut", formatearRut(e.target.value))}
                                        className={errorRut ? claseCampoError : claseCampo}
                                        placeholder="00.000.000-0"
                                    />
                                    {errorRut ? (
                                        <p className="mt-1 text-xs text-rose-600">{errorRut}</p>
                                    ) : (
                                        <p className="mt-1 text-xs text-slate-500">Opcional</p>
                                    )}
                                </div>
                                <div>
                                    <label className={claseEtiqueta}>
                                        Origen <span className="text-rose-500">*</span>
                                    </label>
                                    <select
                                        value={entidadSeleccionada.origen || ""}
                                        onChange={(e) => {
                                            const valor = e.target.value as OrigenEntidadGestioo | "";
                                            onCambiarDatoEntidad("origen", valor === "" ? null : valor);
                                        }}
                                        className={claseCampo}
                                    >
                                        <option value="">Seleccionar origen</option>
                                        <option value="RIDS">RIDS</option>
                                        <option value="ECONNET">ECONNET</option>
                                        <option value="OTRO">OTRO</option>
                                    </select>
                                </div>
                                <div>
                                    <label className={claseEtiqueta}>Correo electrónico</label>
                                    <input
                                        type="email"
                                        value={entidadSeleccionada.correo || ""}
                                        onChange={(e) => onCambiarDatoEntidad("correo", e.target.value)}
                                        className={claseCampo}
                                        placeholder="cliente@empresa.com"
                                    />
                                </div>
                                <div>
                                    <label className={claseEtiqueta}>Teléfono</label>
                                    <input
                                        type="text"
                                        value={entidadSeleccionada.telefono || ""}
                                        onChange={(e) => onCambiarDatoEntidad("telefono", e.target.value)}
                                        className={claseCampo}
                                        placeholder="+56 9 1234 5678"
                                    />
                                </div>
                                <div className="md:col-span-2">
                                    <label className={claseEtiqueta}>Dirección</label>
                                    <input
                                        type="text"
                                        value={entidadSeleccionada.direccion || ""}
                                        onChange={(e) => onCambiarDatoEntidad("direccion", e.target.value)}
                                        className={claseCampo}
                                        placeholder="Av. Principal 123, Ciudad"
                                    />
                                </div>
                            </div>
                        </div>
                    );
                })() : (
                    entidadSeleccionada && (
                        <div className="bg-blue-50 border border-blue-200 rounded-xl p-3">
                            <div className="flex items-start gap-2">
                                <InfoCircleOutlined className="text-blue-500 mt-0.5 text-sm" />
                                <div className="flex-1">
                                    <p className="text-xs font-medium text-blue-700">Entidad seleccionada</p>
                                    <div className="text-xs text-blue-600 mt-1 space-y-1">
                                        <p><strong>Nombre:</strong> {entidadSeleccionada.nombre}</p>
                                        {entidadSeleccionada.rut && <p><strong>RUT:</strong> {entidadSeleccionada.rut}</p>}
                                        {entidadSeleccionada.origen && <p><strong>Origen:</strong> {entidadSeleccionada.origen}</p>}
                                        {entidadSeleccionada.correo && <p><strong>Email:</strong> {entidadSeleccionada.correo}</p>}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )
                )}
            </div>
        </div>
    );
};

/* =====================================================================
   CONFIGURACIÓN
===================================================================== */
interface BloqueConfiguracionProps {
    /** Si no hay onTipo, el selector no está ligado a datos (como en Crear hoy) */
    tipo?: TipoCotizacionGestioo;
    onTipo?: (tipo: TipoCotizacionGestioo) => void;

    estado: EstadoCotizacionGestioo | "" | null | undefined;
    onEstado: (estado: EstadoCotizacionGestioo) => void;
    etiquetaEstado?: string;

    /** Fecha (Editar): valor para input datetime-local */
    fecha?: string;
    onFecha?: (valor: string) => void;

    moneda: MonedaCotizacion;
    onMoneda: (moneda: MonedaCotizacion) => void;
    tasaCambio: number;
    onTasaCambio: (tasa: number) => void;
    dolarDelDia: DolarDelDia | null;
}

export const BloqueConfiguracionCotizacion: React.FC<BloqueConfiguracionProps> = ({
    tipo,
    onTipo,
    estado,
    onEstado,
    etiquetaEstado = "Estado",
    fecha,
    onFecha,
    moneda,
    onMoneda,
    tasaCambio,
    onTasaCambio,
    dolarDelDia,
}) => (
    <div className={claseTarjeta}>
        <h3 className="font-semibold text-slate-700 mb-3">Configuración</h3>
        <div className="space-y-4">
            {/* Tipo */}
            <div>
                <label className={claseEtiqueta}>
                    Tipo <span className="text-rose-500">*</span>
                </label>
                <select
                    className={claseCampo}
                    {...(onTipo
                        ? { value: tipo, onChange: (e: React.ChangeEvent<HTMLSelectElement>) => onTipo(e.target.value as TipoCotizacionGestioo) }
                        : { defaultValue: tipo ?? TipoCotizacionGestioo.CLIENTE })}
                >
                    <option value={TipoCotizacionGestioo.CLIENTE}>Cliente</option>
                    <option value={TipoCotizacionGestioo.INTERNA}>Interna</option>
                    <option value={TipoCotizacionGestioo.PROVEEDOR}>Proveedor</option>
                </select>
            </div>

            {/* Estado */}
            <div>
                <label className="block text-xs font-medium text-slate-600 mb-2">
                    {etiquetaEstado} <span className="text-rose-500">*</span>
                </label>
                <div className="flex flex-wrap gap-3">
                    {Object.entries(estadoConfig)
                        .filter(([key]) => key !== "FACTURADA")
                        .map(([key, config]) => {
                            const valor = key as EstadoCotizacionGestioo;
                            const activo = estado === valor;
                            return (
                                <button
                                    key={valor}
                                    type="button"
                                    onClick={() => onEstado(valor)}
                                    className={`px-4 py-2 rounded-full border text-sm font-semibold transition-all duration-200 ${activo ? config.active : config.color}`}
                                >
                                    {config.label}
                                </button>
                            );
                        })}
                </div>
                {!estado && <p className="text-rose-500 text-xs mt-2">Debe seleccionar un estado</p>}
            </div>

            {/* Fecha (solo si el modal la entrega) */}
            {onFecha && (
                <div>
                    <label className={claseEtiqueta}>
                        Fecha de Cotización <span className="text-rose-500">*</span>
                    </label>
                    <input
                        type="datetime-local"
                        value={fecha ?? ""}
                        onChange={(e) => onFecha(e.target.value)}
                        className={claseCampo}
                    />
                </div>
            )}

            {/* Moneda */}
            <div>
                <label className="block text-xs font-medium text-slate-600 mb-2">
                    Moneda de Cotización <span className="text-rose-500">*</span>
                </label>
                <select
                    value={moneda}
                    onChange={(e) => onMoneda(e.target.value as MonedaCotizacion)}
                    className={claseCampo}
                >
                    <option value="CLP">CLP - Pesos chilenos</option>
                    <option value="USD">USD - Dólares americanos</option>
                </select>

                {moneda === "USD" && (
                    <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                        <label className="block text-xs font-medium text-blue-700 mb-1">
                            Tasa de Cambio (CLP → USD)
                        </label>
                        {/* Acepta decimales: «950,25» o «950.25» */}
                        <InputDecimal
                            value={tasaCambio}
                            miles={false}
                            onChange={(tasa) => {
                                if (tasa === null || tasa < 1) return;
                                onTasaCambio(tasa);
                            }}
                            className="w-full border border-blue-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-blue-400"
                            placeholder="Ej: 950,25"
                        />
                        <p className="text-xs text-blue-600 mt-1">
                            <strong>Equivalencia:</strong> 1 USD = {Number(tasaCambio || 0).toLocaleString("es-CL")} CLP
                        </p>
                        <AvisoDolarDelDia
                            dolar={dolarDelDia}
                            tasaActual={tasaCambio}
                            onUsar={onTasaCambio}
                            className="mt-1"
                        />
                    </div>
                )}
            </div>
        </div>
    </div>
);

/* =====================================================================
   BOTONES PARA AGREGAR ÍTEMS
===================================================================== */
interface AccionesItemsProps {
    onSeleccionarProducto: () => void;
    onCrearProducto: () => void;
    onSeleccionarServicio: () => void;
    onCrearServicio?: () => void;
    /** Botones adicionales (p. ej. «Armar con IA» en Crear) */
    extra?: React.ReactNode;
}

export const AccionesItemsCotizacion: React.FC<AccionesItemsProps> = ({
    onSeleccionarProducto,
    onCrearProducto,
    onSeleccionarServicio,
    onCrearServicio,
    extra,
}) => (
    <div className="border border-cyan-200 rounded-2xl p-4 bg-white md:col-span-2 flex flex-wrap gap-3">
        <button
            type="button"
            onClick={onSeleccionarProducto}
            className="px-3 py-1.5 rounded-xl border border-cyan-300 text-cyan-700 hover:bg-cyan-50"
        >
            + Seleccionar Producto
        </button>
        <button
            type="button"
            onClick={onCrearProducto}
            className="px-3 py-1.5 rounded-xl border border-purple-300 text-purple-700 hover:bg-purple-50"
        >
            + Crear Producto Nuevo
        </button>
        <button
            type="button"
            onClick={onSeleccionarServicio}
            className="px-3 py-1.5 rounded-xl border border-emerald-300 text-emerald-700 hover:bg-emerald-50"
        >
            + Servicio
        </button>
        {onCrearServicio && (
            <button
                type="button"
                onClick={onCrearServicio}
                className="px-3 py-1.5 rounded-xl border border-cyan-400 text-cyan-700 hover:bg-cyan-50"
            >
                + Nuevo servicio
            </button>
        )}
        {extra}
    </div>
);