// src/components/modals-cotizaciones/cotizacion/ArmarCotizacionIaModal.tsx
// «Armar con IA»: el técnico escribe qué quiere cotizar, la IA propone ítems del catálogo
// y el técnico revisa la propuesta antes de agregarla a la sección activa.
// La IA no pone precios: vienen del catálogo, salvo que el técnico los haya escrito.
// En la vista previa, cada ítem tiene un selector para cambiarlo por otra opción del catálogo
// (los candidatos de esa línea) o dejarlo como ítem libre.
// También propone el cliente (buscado por RUT o nombre entre las entidades) y la moneda/tasa;
// cada dato tiene una casilla y solo se aplican los marcados.
import { useState } from "react";
import { createPortal } from "react-dom";
import { Alert, Button, Checkbox, Input, Modal, Select, Tag, Tooltip } from "antd";
import { LoadingOutlined, RobotOutlined } from "@ant-design/icons";

import { api } from "../../../api/api";
import { ItemTipoGestioo } from "../comun/types";
import type { CotizacionItemGestioo, EntidadGestioo, MonedaCotizacion, TipoEntidadGestioo } from "../comun/types";
import InputDecimal from "../comun/InputDecimal";
import NewProductoModal from "../productos/NewProducto";
import type { ProductoForm } from "../comun/types";

const MAX_CHARS = 1500;

type Alternativa = {
    clave: string;
    tipo: "PRODUCTO" | "SERVICIO";
    productoId: number | null;
    servicioId: number | null;
    nombre: string;
    descripcion: string;
    precio: number;
    precioCosto: number | null;
    porcGanancia: number | null;
    sku: string | null;
    imagen: string | null;
    tieneIVA: boolean;
    /** La IA indicó que cumple lo pedido (grupo «Cumplen lo pedido» del selector). */
    cumple?: boolean;
};

type ItemPropuesto = {
    linea: number;
    tipo: "PRODUCTO" | "SERVICIO";
    origen: "CATALOGO" | "LIBRE";
    productoId: number | null;
    servicioId: number | null;
    nombre: string;
    descripcion: string;
    cantidad: number;
    precio: number;
    precioCosto: number | null;
    porcGanancia: number | null;
    sku: string | null;
    imagen: string | null;
    tieneIVA: boolean;
    precioIndicado: boolean;
    descuentoPorcentaje: number | null;
    pedido: string;
    motivo: string;
    clave: string | null;
    alternativas: Alternativa[];
    /** Rango de precio pedido (CLP); null si no se indicó. */
    rango?: { min: number | null; max: number | null } | null;
    /** El técnico indicó con o sin IVA: se respeta aunque se cambie la opción del catálogo. */
    ivaIndicado?: boolean;
    /** Descuento en pesos por unidad; se convierte a % al agregar (según el precio final). */
    descuentoMontoUnitario?: number | null;
};

type Propuesta = {
    items: ItemPropuesto[];
    descuentoGeneralPorcentaje: number | null;
    /** Descuento general en pesos; se convierte a % sobre el neto al agregar. */
    descuentoGeneralMonto?: number | null;
    observaciones: string;
    cliente: string;
    clienteRut: string | null;
    moneda: "CLP" | "USD" | null;
    tasaCambio: number | null;
    /** Categorías del catálogo (para «Crear producto»). */
    categorias?: string[];
};

/** Datos de la cotización que se aplican al formulario (solo los marcados). */
export type DatosCotizacionIa = {
    tipoEntidad?: TipoEntidadGestioo;
    entidadId?: string;
    moneda?: MonedaCotizacion;
    tasaCambio?: number;
};

type Props = {
    /** Sección donde se agregan los ítems. */
    seccionId: number;
    /** Dentro del formulario: agrega los ítems a la sección activa. */
    onAgregar?: (items: CotizacionItemGestioo[]) => void;
    /** Empresas y personas para buscar el cliente. */
    entidades?: EntidadGestioo[];
    /** Tasa a proponer si se cotiza en USD y el técnico no escribió una (dólar del día). */
    tasaSugerida?: number | null;
    /** Aplica cliente / moneda / tasa al formulario. */
    onAplicarDatos?: (datos: DatosCotizacionIa) => void;
    /**
     * Desde la pantalla principal: recibe ítems y datos juntos para abrir «Crear cotización» ya llenado.
     * Si se pasa, reemplaza a onAgregar / onAplicarDatos.
     */
    onCompletar?: (items: CotizacionItemGestioo[], datos: DatosCotizacionIa) => void;
    /** Texto y estilo del botón que abre la ventana. */
    textoBoton?: string;
    claseBoton?: string;
};

const clp = (n: number) => `$${Math.round(n).toLocaleString("es-CL")}`;

const OPCION_LIBRE = "__LIBRE__";

/* ---------- Cliente: búsqueda entre las entidades ---------- */
const sinTildes = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const rutCompacto = (r: string | null | undefined) => String(r ?? "").replace(/[^0-9kK]/g, "").toUpperCase();
const PALABRAS_GENERICAS = new Set(["spa", "ltda", "limitada", "sa", "s", "a", "eirl", "cliente", "empresa", "de", "la", "el", "y"]);

/** Entidad que mejor calza con lo escrito: primero por RUT, luego por palabras del nombre. */
function buscarCliente(entidades: EntidadGestioo[], texto: string, rut: string | null): EntidadGestioo | null {
    if (rut) {
        const r = rutCompacto(rut);
        const porRut = entidades.find((e) => rutCompacto(e.rut) === r);
        if (porRut) return porRut;
    }

    const palabras = sinTildes(texto)
        .split(/[^a-z0-9]+/)
        .filter((p) => p.length >= 1 && !PALABRAS_GENERICAS.has(p));
    if (palabras.length === 0) return null;

    // Lo escrito sin espacios ni signos: «3 dental» → «3dental».
    const compactoTexto = palabras.join("");

    // Prioridad: 3 = nombre compacto igual; 2 = todas las palabras en el nombre; 1 = nombre compacto que contiene lo escrito.
    // Dentro de la misma prioridad, se prefiere el nombre más corto.
    let mejor: { e: EntidadGestioo; nivel: number; largo: number } | null = null;
    for (const e of entidades) {
        const tokensNombre = sinTildes(e.nombre).split(/[^a-z0-9]+/).filter(Boolean);
        const tokens = new Set(tokensNombre);
        const compactoNombre = tokensNombre.filter((t) => !PALABRAS_GENERICAS.has(t)).join("");

        let nivel = 0;
        if (compactoNombre === compactoTexto) nivel = 3;
        else if (palabras.every((p) => tokens.has(p))) nivel = 2;
        else if (compactoTexto.length >= 4 && compactoNombre.includes(compactoTexto)) nivel = 1;
        if (nivel === 0) continue;

        const largo = tokensNombre.length;
        if (!mejor || nivel > mejor.nivel || (nivel === mejor.nivel && largo < mejor.largo)) {
            mejor = { e, nivel, largo };
        }
    }
    return mejor?.e ?? null;
}

/** Cambia el ítem por otra opción del catálogo o lo deja como ítem libre.
 *  Si el técnico escribió el precio, se mantiene ese precio. */
function aplicarOpcion(it: ItemPropuesto, valor: string): ItemPropuesto {
    if (valor === OPCION_LIBRE) {
        return {
            ...it,
            clave: null,
            origen: "LIBRE",
            productoId: null,
            servicioId: null,
            nombre: it.pedido,
            descripcion: "",
            precio: it.precioIndicado ? it.precio : 0,
            precioCosto: null,
            porcGanancia: null,
            sku: null,
            imagen: null,
            tieneIVA: it.ivaIndicado ? it.tieneIVA : it.tipo === "PRODUCTO",
        };
    }

    const alt = it.alternativas.find((a) => a.clave === valor);
    if (!alt) return it;

    const { cumple, ...datosAlt } = alt;
    void cumple; // solo es para el selector
    return {
        ...it,
        ...datosAlt,
        origen: "CATALOGO",
        precio: it.precioIndicado ? it.precio : alt.precio,
        tieneIVA: it.ivaIndicado ? it.tieneIVA : alt.tieneIVA,
    };
}

/** Descuento en pesos → % del precio, con 2 decimales (así lo guarda el backend). 0 si no se puede calcular. */
const porcentajeDesdeMonto = (monto: number | null | undefined, base: number) =>
    monto && base > 0 ? Math.min(100, Math.round((monto / base) * 100 * 100) / 100) : 0;

/** % de descuento del ítem: el indicado en %, o el equivalente del monto en pesos. */
const porcentajeItem = (it: ItemPropuesto) =>
    it.descuentoPorcentaje ?? porcentajeDesdeMonto(it.descuentoMontoUnitario, it.precio);

const etiquetaOpcion = (a: Alternativa) =>
    `${a.tipo === "SERVICIO" ? "Servicio" : "Producto"} · ${a.nombre}${a.sku ? ` (${a.sku})` : ""} · ${clp(a.precio)}`;

/** Opciones del selector agrupadas: las que cumplen, el resto y el ítem libre. */
const opcionesSelector = (alternativas: Alternativa[]) => {
    const opcion = (a: Alternativa) => ({ value: a.clave, label: etiquetaOpcion(a) });
    const cumplen = alternativas.filter((a) => a.cumple);
    const otras = alternativas.filter((a) => !a.cumple);
    const grupos: { label: string; options: { value: string; label: string }[] }[] = [];
    if (cumplen.length) grupos.push({ label: "Cumplen lo pedido", options: cumplen.map(opcion) });
    if (otras.length) {
        grupos.push({
            label: cumplen.length ? "Otras opciones" : "Opciones del catálogo (ninguna cumple todo lo pedido)",
            options: otras.map(opcion),
        });
    }
    grupos.push({ label: "Sin catálogo", options: [{ value: OPCION_LIBRE, label: "Ítem libre (sin catálogo, completar precio)" }] });
    return grupos;
};

const PRODUCTO_VACIO: ProductoForm = {
    nombre: "",
    descripcion: "",
    precio: 0,
    porcGanancia: 30,
    precioTotal: 0,
    categoria: "",
    stock: 0,
    serie: "",
    imagen: "",
    imagenFile: null,
};

function mensajeError(error: unknown): string {
    const data = (error as { response?: { data?: { error?: string; message?: string } } })?.response?.data;
    return data?.error || data?.message || "No se pudo armar la cotización con IA.";
}

export default function ArmarCotizacionIaModal({
    seccionId,
    onAgregar,
    entidades = [],
    tasaSugerida = null,
    onAplicarDatos,
    onCompletar,
    textoBoton = "Armar con IA",
    claseBoton = "px-3 py-1.5 rounded-xl border border-indigo-300 text-indigo-700 hover:bg-indigo-50 inline-flex items-center gap-1.5",
}: Props) {
    const usaDatos = Boolean(onAplicarDatos || onCompletar);
    const [abierto, setAbierto] = useState(false);
    const [indicaciones, setIndicaciones] = useState("");
    const [cargando, setCargando] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [propuesta, setPropuesta] = useState<Propuesta | null>(null);

    // Datos de la cotización propuestos (con su casilla)
    const [clienteId, setClienteId] = useState<string | null>(null);
    const [aplicarCliente, setAplicarCliente] = useState(true);
    const [tasa, setTasa] = useState<number | null>(null);
    const [aplicarMoneda, setAplicarMoneda] = useState(true);

    // «+ Crear producto» para un ítem sin catálogo: línea en creación y formulario del producto.
    const [crearParaLinea, setCrearParaLinea] = useState<number | null>(null);
    const [productoForm, setProductoForm] = useState<ProductoForm>(PRODUCTO_VACIO);

    const cerrar = () => {
        if (cargando) return;
        setAbierto(false);
        setError(null);
        setPropuesta(null);
    };

    const armar = async () => {
        setCargando(true);
        setError(null);
        setPropuesta(null);

        try {
            const resp = await api.post<{ data: Propuesta }>("/cotizaciones/ia/armar", {
                indicaciones: indicaciones.trim(),
            });
            const data = resp.data.data;

            if (!data.items.length) {
                setError("La IA no encontró ítems para cotizar en las indicaciones. Revisa el texto e inténtalo de nuevo.");
                return;
            }

            setPropuesta({
                ...data,
                cliente: data.cliente ?? "",
                clienteRut: data.clienteRut ?? null,
                moneda: data.moneda ?? null,
                tasaCambio: data.tasaCambio ?? null,
            });

            const hayCliente = Boolean((data.cliente ?? "").trim() || data.clienteRut);
            const encontrado = hayCliente ? buscarCliente(entidades, data.cliente ?? "", data.clienteRut ?? null) : null;
            setClienteId(encontrado ? String(encontrado.id) : null);
            setAplicarCliente(Boolean(encontrado));

            setTasa(data.moneda === "USD" ? data.tasaCambio ?? tasaSugerida ?? null : null);
            setAplicarMoneda(Boolean(data.moneda));
        } catch (e) {
            setError(mensajeError(e));
        } finally {
            setCargando(false);
        }
    };

    const agregar = () => {
        if (!propuesta) return;

        const base = Date.now();
        const ahora = new Date().toISOString();

        const items: CotizacionItemGestioo[] = propuesta.items.map((it, i) => ({
            id: base + i,
            cotizacionId: 0,
            tipo: it.tipo === "SERVICIO" ? ItemTipoGestioo.SERVICIO : ItemTipoGestioo.PRODUCTO,
            nombre: it.nombre,
            descripcion: it.descripcion ?? "",
            cantidad: it.cantidad,
            precio: it.precio,
            precioOriginalCLP: it.precio,
            ...(it.precioCosto !== null ? { precioCosto: it.precioCosto } : {}),
            ...(it.porcGanancia !== null ? { porcGanancia: it.porcGanancia } : {}),
            porcentaje: porcentajeItem(it),
            tieneDescuento: porcentajeItem(it) > 0,
            tieneIVA: it.tieneIVA,
            ...(it.sku ? { sku: it.sku } : {}),
            seccionId,
            imagen: it.imagen,
            productoId: it.productoId,
            ...(it.servicioId !== null ? { servicioId: it.servicioId } : {}),
            createdAt: ahora,
        }));

        // Descuento general: en %, o en pesos convertido a % sobre el neto (así lo calcula la cotización).
        const netoBruto = propuesta.items.reduce((s, it) => s + it.precio * it.cantidad, 0);
        const porcentajeGeneral =
            propuesta.descuentoGeneralPorcentaje ?? porcentajeDesdeMonto(propuesta.descuentoGeneralMonto, netoBruto);

        if (porcentajeGeneral > 0) {
            items.push({
                id: base + items.length,
                cotizacionId: 0,
                tipo: ItemTipoGestioo.ADICIONAL,
                nombre:
                    propuesta.descuentoGeneralPorcentaje === null && propuesta.descuentoGeneralMonto
                        ? `Descuento adicional ${clp(propuesta.descuentoGeneralMonto)}`
                        : "Descuento adicional",
                descripcion: "",
                cantidad: 1,
                precio: 0,
                precioOriginalCLP: 0,
                porcentaje: porcentajeGeneral,
                // Debe ir en true: al guardar, el porcentaje se deja en 0 si tieneDescuento es false
                // (antes el descuento general de la IA se perdía al guardar).
                tieneDescuento: true,
                tieneIVA: false,
                seccionId,
                createdAt: ahora,
            });
        }

        // Datos de la cotización: solo los marcados.
        const datos: DatosCotizacionIa = {};
        if (usaDatos) {
            const ent = clienteId ? entidades.find((e) => String(e.id) === clienteId) : undefined;
            if (aplicarCliente && ent) {
                datos.tipoEntidad = ent.tipo;
                datos.entidadId = String(ent.id);
            }
            if (aplicarMoneda && propuesta.moneda === "USD" && tasa && tasa >= 1) {
                datos.moneda = "USD";
                datos.tasaCambio = tasa;
            } else if (aplicarMoneda && propuesta.moneda === "CLP") {
                datos.moneda = "CLP";
                datos.tasaCambio = 1;
            }
        }

        if (onCompletar) {
            onCompletar(items, datos);
        } else {
            onAgregar?.(items);
            if (onAplicarDatos && Object.keys(datos).length > 0) onAplicarDatos(datos);
        }

        setAbierto(false);
        setPropuesta(null);
        setIndicaciones("");
    };

    const cambiarOpcion = (linea: number, valor: string) => {
        setPropuesta((actual) =>
            actual
                ? { ...actual, items: actual.items.map((it) => (it.linea === linea ? aplicarOpcion(it, valor) : it)) }
                : actual
        );
    };

    const abrirCrearProducto = (it: ItemPropuesto) => {
        setProductoForm({ ...PRODUCTO_VACIO, nombre: it.pedido.slice(0, 150) });
        setCrearParaLinea(it.linea);
    };

    const cerrarCrearProducto = () => {
        setCrearParaLinea(null);
        setProductoForm(PRODUCTO_VACIO);
    };

    /** Producto recién creado → pasa a ser la opción elegida del ítem (y queda en su selector). */
    const productoCreado = (p: any) => {
        const linea = crearParaLinea;
        cerrarCrearProducto();
        if (linea === null || !p?.id) return;

        const alt: Alternativa = {
            clave: `N${p.id}`,
            tipo: "PRODUCTO",
            productoId: Number(p.id),
            servicioId: null,
            nombre: String(p.nombre ?? ""),
            descripcion: String(p.descripcion ?? ""),
            precio: Math.round(Number(p.precioTotal ?? p.precio ?? 0) || 0),
            precioCosto: Math.round(Number(p.precio ?? 0) || 0),
            porcGanancia: p.porcGanancia ?? null,
            sku: p.serie ?? null,
            imagen: p.imagen ?? null,
            tieneIVA: true,
            cumple: true,
        };

        setPropuesta((actual) =>
            actual
                ? {
                    ...actual,
                    items: actual.items.map((it) =>
                        it.linea === linea
                            ? aplicarOpcion({ ...it, alternativas: [alt, ...(it.alternativas ?? [])] }, alt.clave)
                            : it
                    ),
                }
                : actual
        );
    };

    const libres = propuesta?.items.filter((i) => i.origen === "LIBRE" && !i.precioIndicado).length ?? 0;

    return (
        <>
            <button
                type="button"
                onClick={() => setAbierto(true)}
                className={claseBoton}
            >
                <RobotOutlined /> {textoBoton}
            </button>

            <Modal
                open={abierto}
                onCancel={cerrar}
                title={<span><RobotOutlined /> Armar cotización con IA</span>}
                width={820}
                destroyOnHidden
                maskClosable={false}
                footer={
                    propuesta ? (
                        <div className="flex justify-between gap-2">
                            <Button onClick={() => setPropuesta(null)}>Volver a las indicaciones</Button>
                            <Button type="primary" onClick={agregar}>
                                {onCompletar
                                    ? `Crear cotización con ${propuesta.items.length} ítem${propuesta.items.length === 1 ? "" : "s"}`
                                    : `Agregar ${propuesta.items.length} ítem${propuesta.items.length === 1 ? "" : "s"} a la cotización`}
                            </Button>
                        </div>
                    ) : (
                        <div className="flex justify-end gap-2">
                            <Button onClick={cerrar} disabled={cargando}>Cancelar</Button>
                            <Button
                                type="primary"
                                onClick={armar}
                                disabled={cargando || indicaciones.trim().length < 3}
                                icon={cargando ? <LoadingOutlined /> : <RobotOutlined />}
                            >
                                {cargando ? "Armando…" : "Armar propuesta"}
                            </Button>
                        </div>
                    )
                }
            >
                {!propuesta && (
                    <>
                        <p className="text-sm text-slate-600 mb-2">
                            Escribe qué quieres cotizar. Los precios salen del catálogo; si escribes un precio o un descuento, se usa ese.
                        </p>
                        <Input.TextArea
                            value={indicaciones}
                            onChange={(e) => setIndicaciones(e.target.value)}
                            maxLength={MAX_CHARS}
                            showCount
                            autoSize={{ minRows: 5, maxRows: 12 }}
                            placeholder={"Ej.: 3 notebooks HP EliteBook 840 G3 con cargador, instalación y configuración de Office 365 para 3 usuarios, descuento 5 %."}
                            disabled={cargando}
                            style={{ marginBottom: 24 }}
                        />
                    </>
                )}

                {error && <Alert type="error" showIcon message={error} className="mb-3" />}

                {propuesta && (
                    <div className="space-y-3">
                        {/* Datos de la cotización: cliente y moneda (cada uno con su casilla) */}
                        {(propuesta.cliente || propuesta.clienteRut || propuesta.moneda) && usaDatos ? (
                            <div className="border border-indigo-200 bg-indigo-50/40 rounded-xl p-3 space-y-2">
                                <div className="text-xs font-semibold text-indigo-800">Datos de la cotización</div>

                                {(propuesta.cliente || propuesta.clienteRut) && (
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Checkbox
                                            checked={aplicarCliente}
                                            disabled={!clienteId}
                                            onChange={(e) => setAplicarCliente(e.target.checked)}
                                        >
                                            Cliente
                                        </Checkbox>
                                        <Select
                                            size="small"
                                            className="min-w-[280px] flex-1"
                                            showSearch
                                            allowClear
                                            optionFilterProp="label"
                                            placeholder="Elige el cliente"
                                            value={clienteId ?? undefined}
                                            onChange={(v?: string) => {
                                                setClienteId(v ?? null);
                                                setAplicarCliente(Boolean(v));
                                            }}
                                            options={entidades.map((e) => ({
                                                value: String(e.id),
                                                label: `${e.tipo === "PERSONA" ? "Persona" : "Empresa"} · ${e.nombre}${e.rut ? ` (${e.rut})` : ""}`,
                                            }))}
                                        />
                                        <span className="text-xs text-slate-500 w-full">
                                            Indicado: «{propuesta.cliente || propuesta.clienteRut}»
                                            {!clienteId && " — no se encontró en las entidades; elígelo o créalo en el formulario."}
                                        </span>
                                    </div>
                                )}

                                {propuesta.moneda && (
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Checkbox checked={aplicarMoneda} onChange={(e) => setAplicarMoneda(e.target.checked)}>
                                            Moneda: <b>{propuesta.moneda}</b>
                                        </Checkbox>
                                        {propuesta.moneda === "USD" && (
                                            <span className="flex items-center gap-1 text-sm text-slate-600">
                                                1 USD =
                                                <InputDecimal
                                                    value={tasa}
                                                    miles={false}
                                                    onChange={setTasa}
                                                    placeholder="Tasa"
                                                    className="w-24 rounded-md border border-slate-300 px-2 py-0.5"
                                                />
                                                CLP
                                                {propuesta.tasaCambio === null && tasaSugerida ? (
                                                    <span className="text-xs text-slate-400">(dólar del día)</span>
                                                ) : null}
                                            </span>
                                        )}
                                        {propuesta.moneda === "USD" && aplicarMoneda && !(tasa && tasa >= 1) && (
                                            <span className="text-xs text-rose-600">Ingresa la tasa para aplicar USD.</span>
                                        )}
                                    </div>
                                )}
                            </div>
                        ) : null}

                        <Alert
                            type={libres > 0 ? "warning" : "info"}
                            showIcon
                            message={
                                libres > 0
                                    ? `Revisa la propuesta. ${libres} ítem${libres === 1 ? "" : "s"} no está${libres === 1 ? "" : "n"} en el catálogo y queda${libres === 1 ? "" : "n"} en $0 para completar el precio.`
                                    : "Revisa la propuesta antes de agregarla. Después puedes editar cada ítem como siempre."
                            }
                        />

                        <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
                            {propuesta.items.map((it) => (
                                <div key={it.linea} className="px-3 py-2 flex items-start gap-3">
                                    <div className="flex-1 min-w-0">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <Tag color={it.tipo === "SERVICIO" ? "green" : "blue"} className="m-0">
                                                {it.tipo === "SERVICIO" ? "Servicio" : "Producto"}
                                            </Tag>
                                            {it.origen === "CATALOGO" ? (
                                                <Tag color="cyan" className="m-0">Catálogo</Tag>
                                            ) : (
                                                <Tag color="orange" className="m-0">Sin catálogo</Tag>
                                            )}
                                            {it.precioIndicado && <Tag color="purple" className="m-0">Precio indicado</Tag>}
                                            {it.ivaIndicado ? (
                                                <Tag color={it.tieneIVA ? "geekblue" : "volcano"} className="m-0">
                                                    {it.tieneIVA ? "Con IVA" : "Sin IVA"}
                                                </Tag>
                                            ) : null}
                                            {it.descuentoPorcentaje === null && it.descuentoMontoUnitario ? (
                                                <Tooltip
                                                    title={`Se guarda como ${porcentajeItem(it).toLocaleString("es-CL", { maximumFractionDigits: 2 })} % del precio ≈ ${clp((it.precio * porcentajeItem(it)) / 100)} c/u`}
                                                >
                                                    <Tag color="green" className="m-0">−{clp(it.descuentoMontoUnitario)} c/u</Tag>
                                                </Tooltip>
                                            ) : null}
                                            {it.rango ? (
                                                <Tooltip title="Rango de precio pedido: el selector solo muestra opciones dentro del rango">
                                                    <Tag color="gold" className="m-0">
                                                        {it.rango.min !== null && it.rango.max !== null
                                                            ? `${clp(it.rango.min)} – ${clp(it.rango.max)}`
                                                            : it.rango.max !== null
                                                                ? `≤ ${clp(it.rango.max)}`
                                                                : `≥ ${clp(it.rango.min ?? 0)}`}
                                                    </Tag>
                                                </Tooltip>
                                            ) : null}
                                            {it.descuentoPorcentaje ? (
                                                <Tag color="magenta" className="m-0">−{it.descuentoPorcentaje}%</Tag>
                                            ) : null}
                                            <span className="font-medium text-slate-800 truncate">{it.nombre}</span>
                                        </div>
                                        <div className="text-xs text-slate-500 mt-0.5">
                                            Pedido: {it.pedido}
                                            {it.motivo ? (
                                                <Tooltip title={it.motivo}>
                                                    <span className="ml-1 underline decoration-dotted cursor-help">(motivo)</span>
                                                </Tooltip>
                                            ) : null}
                                        </div>

                                        {/* Selector: otra opción del catálogo o ítem libre */}
                                        {(it.alternativas?.length ?? 0) > 0 && (
                                            <Select
                                                size="small"
                                                className="mt-1.5 w-full"
                                                value={it.clave ?? OPCION_LIBRE}
                                                onChange={(v: string) => cambiarOpcion(it.linea, v)}
                                                showSearch
                                                optionFilterProp="label"
                                                popupMatchSelectWidth={false}
                                                options={opcionesSelector(it.alternativas ?? [])}
                                            />
                                        )}

                                        {/* Sin catálogo: crear el producto y usarlo en este ítem */}
                                        {it.origen === "LIBRE" && it.tipo === "PRODUCTO" && (
                                            <Button
                                                size="small"
                                                type="dashed"
                                                className="mt-1.5"
                                                onClick={() => abrirCrearProducto(it)}
                                            >
                                                + Crear producto
                                            </Button>
                                        )}
                                    </div>
                                    <div className="text-right text-sm shrink-0">
                                        <div className="text-slate-500">{it.cantidad} × {clp(it.precio)}</div>
                                        <div className={`font-semibold ${it.origen === "LIBRE" && !it.precioIndicado ? "text-orange-600" : "text-slate-800"}`}>
                                            {clp(it.cantidad * it.precio)}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {propuesta.descuentoGeneralPorcentaje ? (
                            <p className="text-sm text-slate-700">
                                Se agregará un <b>descuento adicional de {propuesta.descuentoGeneralPorcentaje}%</b> sobre toda la cotización.
                            </p>
                        ) : null}

                        {propuesta.descuentoGeneralPorcentaje === null && propuesta.descuentoGeneralMonto ? (
                            <p className="text-sm text-slate-700">
                                Se agregará un <b>descuento adicional de {clp(propuesta.descuentoGeneralMonto)}</b> sobre toda la
                                cotización. Se guarda como{" "}
                                {(() => {
                                    const neto = propuesta.items.reduce((s, it) => s + it.precio * it.cantidad, 0);
                                    const pct = porcentajeDesdeMonto(propuesta.descuentoGeneralMonto, neto);
                                    return `${pct.toLocaleString("es-CL", { maximumFractionDigits: 2 })} % del neto ≈ ${clp((neto * pct) / 100)}`;
                                })()}
                                .
                            </p>
                        ) : null}

                        {propuesta.observaciones ? (
                            <Alert
                                type="info"
                                showIcon
                                message="Indicaciones que no son ítems"
                                description={propuesta.observaciones}
                            />
                        ) : null}
                    </div>
                )}
            </Modal>

            {/* Formulario de producto por encima de esta ventana (antd usa z-index 1000) */}
            {crearParaLinea !== null &&
                createPortal(
                    <div style={{ position: "relative", zIndex: 1100 }}>
                        <NewProductoModal
                            show
                            onClose={cerrarCrearProducto}
                            onSubmit={productoCreado}
                            formData={productoForm}
                            onFormChange={(field, value) => setProductoForm((prev) => ({ ...prev, [field]: value }))}
                            categoriasDisponibles={propuesta?.categorias ?? []}
                            apiLoading={false}
                        />
                    </div>,
                    document.body
                )}
        </>
    );
}