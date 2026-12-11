// src/components/modals-cotizaciones/ArmarCotizacionIaModal.tsx
// «Armar con IA»: el técnico escribe qué quiere cotizar, la IA propone ítems del catálogo
// y el técnico revisa la propuesta antes de agregarla a la sección activa.
// La IA no pone precios: vienen del catálogo, salvo que el técnico los haya escrito.
import { useState } from "react";
import { Alert, Button, Input, Modal, Tag, Tooltip } from "antd";
import { LoadingOutlined, RobotOutlined } from "@ant-design/icons";

import { api } from "../../api/api";
import { ItemTipoGestioo } from "./types";
import type { CotizacionItemGestioo } from "./types";

const MAX_CHARS = 1500;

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
};

type Propuesta = {
    items: ItemPropuesto[];
    descuentoGeneralPorcentaje: number | null;
    observaciones: string;
};

type Props = {
    /** Sección donde se agregan los ítems. */
    seccionId: number;
    onAgregar: (items: CotizacionItemGestioo[]) => void;
};

const clp = (n: number) => `$${Math.round(n).toLocaleString("es-CL")}`;

function mensajeError(error: unknown): string {
    const data = (error as { response?: { data?: { error?: string; message?: string } } })?.response?.data;
    return data?.error || data?.message || "No se pudo armar la cotización con IA.";
}

export default function ArmarCotizacionIaModal({ seccionId, onAgregar }: Props) {
    const [abierto, setAbierto] = useState(false);
    const [indicaciones, setIndicaciones] = useState("");
    const [cargando, setCargando] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [propuesta, setPropuesta] = useState<Propuesta | null>(null);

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

            setPropuesta(data);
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
            porcentaje: it.descuentoPorcentaje ?? 0,
            tieneDescuento: it.descuentoPorcentaje !== null && it.descuentoPorcentaje > 0,
            tieneIVA: it.tieneIVA,
            ...(it.sku ? { sku: it.sku } : {}),
            seccionId,
            imagen: it.imagen,
            productoId: it.productoId,
            ...(it.servicioId !== null ? { servicioId: it.servicioId } : {}),
            createdAt: ahora,
        }));

        if (propuesta.descuentoGeneralPorcentaje) {
            items.push({
                id: base + items.length,
                cotizacionId: 0,
                tipo: ItemTipoGestioo.ADICIONAL,
                nombre: "Descuento adicional",
                descripcion: "",
                cantidad: 1,
                precio: 0,
                precioOriginalCLP: 0,
                porcentaje: propuesta.descuentoGeneralPorcentaje,
                tieneDescuento: false,
                tieneIVA: false,
                seccionId,
                createdAt: ahora,
            });
        }

        onAgregar(items);
        setAbierto(false);
        setPropuesta(null);
        setIndicaciones("");
    };

    const libres = propuesta?.items.filter((i) => i.origen === "LIBRE" && !i.precioIndicado).length ?? 0;

    return (
        <>
            <button
                type="button"
                onClick={() => setAbierto(true)}
                className="px-3 py-1.5 rounded-xl border border-indigo-300 text-indigo-700 hover:bg-indigo-50 inline-flex items-center gap-1.5"
            >
                <RobotOutlined /> Armar con IA
            </button>

            <Modal
                open={abierto}
                onCancel={cerrar}
                title={<span><RobotOutlined /> Armar cotización con IA</span>}
                width={820}
                destroyOnHidden
                footer={
                    propuesta ? (
                        <div className="flex justify-between gap-2">
                            <Button onClick={() => setPropuesta(null)}>Volver a las indicaciones</Button>
                            <Button type="primary" onClick={agregar}>
                                Agregar {propuesta.items.length} ítem{propuesta.items.length === 1 ? "" : "s"} a la cotización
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
        </>
    );
}