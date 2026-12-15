// src/components/modals-facturasBaseapi/finanzas/IvaDetalleMesModal.tsx
// Detalle del IVA de un mes: documentos de ventas (débito) y compras (crédito) del RCV en caché,
// con búsqueda y exportación a Excel. Las notas de crédito aparecen en negativo.
import React, { useEffect, useMemo, useState } from "react";
import { Alert, Input, Modal, Table, Tabs, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import { Download } from "lucide-react";
import { api } from "../../../api/api";
import type { FinanzasMes } from "./finanzas.types";

type Empresa = "rids" | "econnet";

type DocVenta = {
    tipoDoc: number;
    folio: string;
    fecha: string;
    rut: string;
    razonSocial: string;
    exento: number;
    neto: number;
    iva: number;
    total: number;
    esNotaCredito: boolean;
};

type DocCompra = {
    tipoDoc: number;
    tipoCompra: string;
    folio: string;
    fecha: string;
    rut: string;
    razonSocial: string;
    exento: number;
    neto: number;
    ivaRecuperable: number;
    ivaNoRecuperable: number;
    ivaUsoComun: number;
    total: number;
    esNotaCredito: boolean;
};

type DetalleIva = {
    ventas: DocVenta[];
    compras: DocCompra[];
    totales: {
        ivaDebito: number;
        netoVentas: number;
        ivaCredito: number;
        ivaNoRecuperable: number;
        ivaUsoComun: number;
        netoCompras: number;
    };
    actualizado: { ventas: string | null; compras: string | null };
};

type Props = {
    open: boolean;
    onClose: () => void;
    empresa: Empresa;
    ano: number;
    mes: FinanzasMes | null;
};

const TIPOS_DTE: Record<number, string> = {
    30: "Factura",
    32: "Factura exenta",
    33: "Factura electrónica",
    34: "Factura exenta electrónica",
    39: "Boleta",
    41: "Boleta exenta",
    43: "Liquidación factura",
    46: "Factura de compra",
    56: "Nota de débito",
    61: "Nota de crédito",
    110: "Factura exportación",
};

const nombreTipo = (t: number) => TIPOS_DTE[t] ?? `Tipo ${t}`;

const clp = (n: number) =>
    new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 0 }).format(n || 0);

const montoCelda = (n: number, fuerte = false) => (
    <span className={`tabular-nums ${n < 0 ? "text-red-600" : ""} ${fuerte ? "font-semibold" : ""}`}>{clp(n)}</span>
);

const coincide = (q: string, ...campos: Array<string | number>) => {
    if (!q) return true;
    const t = q.toLowerCase();
    return campos.some((c) => String(c).toLowerCase().includes(t));
};

const IvaDetalleMesModal: React.FC<Props> = ({ open, onClose, empresa, ano, mes }) => {
    const [detalle, setDetalle] = useState<DetalleIva | null>(null);
    const [cargando, setCargando] = useState(false);
    const [error, setError] = useState("");
    const [busqueda, setBusqueda] = useState("");
    const [tab, setTab] = useState<"ventas" | "compras">("ventas");

    const numeroMes = mes?.mes ?? null;

    useEffect(() => {
        if (!open || numeroMes === null) return;
        let vigente = true;

        setCargando(true);
        setError("");
        setDetalle(null);
        setBusqueda("");

        api.get<{ ok: boolean; data: DetalleIva }>("/baseapi/finanzas/iva/detalle", {
            params: { empresa, ano, mes: numeroMes },
        })
            .then((r) => {
                if (vigente) setDetalle(r.data.data);
            })
            .catch((err: any) => {
                if (!vigente) return;
                setError(
                    String(err?.response?.data?.error ?? err?.message ?? "No se pudo cargar el detalle del mes.")
                );
            })
            .finally(() => {
                if (vigente) setCargando(false);
            });

        return () => {
            vigente = false;
        };
    }, [open, empresa, ano, numeroMes]);

    const ventas = useMemo(
        () =>
            (detalle?.ventas ?? []).filter((d) =>
                coincide(busqueda, d.folio, d.rut, d.razonSocial, nombreTipo(d.tipoDoc))
            ),
        [detalle, busqueda]
    );

    const compras = useMemo(
        () =>
            (detalle?.compras ?? []).filter((d) =>
                coincide(busqueda, d.folio, d.rut, d.razonSocial, nombreTipo(d.tipoDoc), d.tipoCompra)
            ),
        [detalle, busqueda]
    );

    const columnasVentas: ColumnsType<DocVenta> = [
        {
            title: "Tipo",
            dataIndex: "tipoDoc",
            width: 170,
            render: (t: number, d) => (d.esNotaCredito ? <Tag color="red">{nombreTipo(t)}</Tag> : nombreTipo(t)),
        },
        { title: "Folio", dataIndex: "folio", width: 90 },
        { title: "Fecha", dataIndex: "fecha", width: 110 },
        { title: "Cliente", dataIndex: "razonSocial", ellipsis: true },
        { title: "RUT", dataIndex: "rut", width: 120 },
        {
            title: "Exento",
            dataIndex: "exento",
            align: "right",
            width: 120,
            render: (n: number) => (n ? montoCelda(n) : <span className="text-slate-300">—</span>),
        },
        { title: "Neto", dataIndex: "neto", align: "right", width: 130, render: (n: number) => montoCelda(n) },
        { title: "IVA débito", dataIndex: "iva", align: "right", width: 130, render: (n: number) => montoCelda(n, true) },
        { title: "Total", dataIndex: "total", align: "right", width: 130, render: (n: number) => montoCelda(n) },
    ];

    const columnasCompras: ColumnsType<DocCompra> = [
        {
            title: "Tipo",
            dataIndex: "tipoDoc",
            width: 170,
            render: (t: number, d) => (d.esNotaCredito ? <Tag color="red">{nombreTipo(t)}</Tag> : nombreTipo(t)),
        },
        { title: "Folio", dataIndex: "folio", width: 90 },
        { title: "Fecha", dataIndex: "fecha", width: 110 },
        { title: "Proveedor", dataIndex: "razonSocial", ellipsis: true },
        { title: "RUT", dataIndex: "rut", width: 120 },
        {
            title: "Exento",
            dataIndex: "exento",
            align: "right",
            width: 110,
            render: (n: number) => (n ? montoCelda(n) : <span className="text-slate-300">—</span>),
        },
        { title: "Neto", dataIndex: "neto", align: "right", width: 120, render: (n: number) => montoCelda(n) },
        {
            title: "IVA crédito",
            dataIndex: "ivaRecuperable",
            align: "right",
            width: 120,
            render: (n: number) => montoCelda(n, true),
        },
        {
            title: "IVA no recup.",
            dataIndex: "ivaNoRecuperable",
            align: "right",
            width: 120,
            render: (n: number) => (n ? montoCelda(n) : <span className="text-slate-300">—</span>),
        },
        { title: "Total", dataIndex: "total", align: "right", width: 120, render: (n: number) => montoCelda(n) },
    ];

    const sumar = (lista: number[]) => lista.reduce((a, b) => a + b, 0);

    const exportarExcel = async () => {
        if (!detalle || !mes) return;
        // Según el empaquetado, el módulo llega con los nombres directos o dentro de `default`.
        const modulo = (await import("xlsx-js-style")) as typeof import("xlsx-js-style") & {
            default?: typeof import("xlsx-js-style");
        };
        const XLSX = modulo.default?.utils ? modulo.default : modulo;
        const wb = XLSX.utils.book_new();

        const hojaVentas = XLSX.utils.aoa_to_sheet([
            ["Tipo", "Folio", "Fecha", "Cliente", "RUT", "Exento", "Neto", "IVA débito", "Total"],
            ...detalle.ventas.map((d) => [
                nombreTipo(d.tipoDoc), d.folio, d.fecha, d.razonSocial, d.rut, d.exento, d.neto, d.iva, d.total,
            ]),
            [],
            ["Total", "", "", "", "", "", detalle.totales.netoVentas, detalle.totales.ivaDebito, ""],
        ]);
        hojaVentas["!cols"] = [{ wch: 26 }, { wch: 10 }, { wch: 12 }, { wch: 40 }, { wch: 14 }, { wch: 12 }, { wch: 14 }, { wch: 14 }, { wch: 14 }];
        XLSX.utils.book_append_sheet(wb, hojaVentas, "Ventas (débito)");

        const hojaCompras = XLSX.utils.aoa_to_sheet([
            ["Tipo", "Tipo compra", "Folio", "Fecha", "Proveedor", "RUT", "Exento", "Neto", "IVA crédito", "IVA no recuperable", "IVA uso común", "Total"],
            ...detalle.compras.map((d) => [
                nombreTipo(d.tipoDoc), d.tipoCompra, d.folio, d.fecha, d.razonSocial, d.rut, d.exento, d.neto,
                d.ivaRecuperable, d.ivaNoRecuperable, d.ivaUsoComun, d.total,
            ]),
            [],
            ["Total", "", "", "", "", "", "", detalle.totales.netoCompras, detalle.totales.ivaCredito,
                detalle.totales.ivaNoRecuperable, detalle.totales.ivaUsoComun, ""],
        ]);
        hojaCompras["!cols"] = [{ wch: 26 }, { wch: 14 }, { wch: 10 }, { wch: 12 }, { wch: 40 }, { wch: 14 }, { wch: 12 }, { wch: 14 }, { wch: 14 }, { wch: 18 }, { wch: 14 }, { wch: 14 }];
        XLSX.utils.book_append_sheet(wb, hojaCompras, "Compras (crédito)");

        const hojaResumen = XLSX.utils.aoa_to_sheet([
            ["Concepto", "Monto"],
            ["IVA débito", mes.ivaDebito],
            ["IVA crédito", mes.ivaCredito],
            ["Remanente mes anterior", mes.ivaRemanenteAnterior],
            ["IVA a pagar (estimado)", mes.ivaAPagar],
            ["Remanente al mes siguiente", mes.ivaRemanente],
            [],
            ["Estimación desde el RCV. No incluye PPM, retenciones ni remanente del año anterior."],
        ]);
        hojaResumen["!cols"] = [{ wch: 30 }, { wch: 16 }];
        XLSX.utils.book_append_sheet(wb, hojaResumen, "Resumen");

        XLSX.writeFile(wb, `IVA_${empresa.toUpperCase()}_${ano}-${String(mes.mes).padStart(2, "0")}.xlsx`);
    };

    const tarjeta = (label: string, valor: number, clase = "text-slate-900") => (
        <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
            <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}</div>
            <div className={`text-base font-black tabular-nums ${clase}`}>{clp(valor)}</div>
        </div>
    );

    return (
        <Modal
            open={open}
            onCancel={onClose}
            footer={null}
            width={1150}
            destroyOnHidden
            title={mes ? `IVA ${mes.label} ${ano} · ${empresa.toUpperCase()}` : "IVA del mes"}
        >
            {mes && (
                <div className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-5">
                    {tarjeta("IVA débito", mes.ivaDebito)}
                    {tarjeta("IVA crédito", mes.ivaCredito)}
                    {tarjeta("Remanente anterior", mes.ivaRemanenteAnterior, "text-slate-500")}
                    {tarjeta("IVA a pagar", mes.ivaAPagar, "text-amber-700")}
                    {tarjeta("Remanente siguiente", mes.ivaRemanente, "text-emerald-700")}
                </div>
            )}

            {error && <Alert type="error" showIcon message={error} className="mb-3" />}

            {detalle && detalle.compras.length === 0 && (
                <Alert
                    type="warning"
                    showIcon
                    className="mb-3"
                    message="No hay compras del RCV en caché para este mes: el crédito está incompleto."
                />
            )}

            {detalle && detalle.totales.ivaUsoComun !== 0 && (
                <Alert
                    type="info"
                    showIcon
                    className="mb-3"
                    message={`Hay IVA de uso común por ${clp(detalle.totales.ivaUsoComun)}: no se suma al crédito de esta estimación (en el F29 se aplica la proporción que corresponda).`}
                />
            )}

            <div className="mb-2 flex flex-wrap items-center gap-2">
                <Input.Search
                    allowClear
                    placeholder="Buscar por folio, RUT, razón social o tipo"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    style={{ maxWidth: 380 }}
                />
                <button
                    type="button"
                    onClick={() => void exportarExcel()}
                    disabled={!detalle}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-50"
                >
                    <Download size={15} /> Exportar Excel
                </button>
            </div>

            <Tabs
                activeKey={tab}
                onChange={(k) => setTab(k as "ventas" | "compras")}
                items={[
                    {
                        key: "ventas",
                        label: `Ventas · débito (${detalle?.ventas.length ?? 0})`,
                        children: (
                            <Table<DocVenta>
                                size="small"
                                loading={cargando}
                                rowKey={(d) => `${d.tipoDoc}-${d.folio}-${d.rut}`}
                                columns={columnasVentas}
                                dataSource={ventas}
                                pagination={{ pageSize: 15, showSizeChanger: false }}
                                scroll={{ x: 1070 }}
                                summary={() => (
                                    <Table.Summary.Row>
                                        <Table.Summary.Cell index={0} colSpan={5}>
                                            <strong>Total{busqueda ? " (filtrado)" : ""}</strong>
                                        </Table.Summary.Cell>
                                        <Table.Summary.Cell index={5} align="right">
                                            {montoCelda(sumar(ventas.map((d) => d.exento)), true)}
                                        </Table.Summary.Cell>
                                        <Table.Summary.Cell index={6} align="right">
                                            {montoCelda(sumar(ventas.map((d) => d.neto)), true)}
                                        </Table.Summary.Cell>
                                        <Table.Summary.Cell index={7} align="right">
                                            {montoCelda(sumar(ventas.map((d) => d.iva)), true)}
                                        </Table.Summary.Cell>
                                        <Table.Summary.Cell index={8} align="right">
                                            {montoCelda(sumar(ventas.map((d) => d.total)), true)}
                                        </Table.Summary.Cell>
                                    </Table.Summary.Row>
                                )}
                            />
                        ),
                    },
                    {
                        key: "compras",
                        label: `Compras · crédito (${detalle?.compras.length ?? 0})`,
                        children: (
                            <Table<DocCompra>
                                size="small"
                                loading={cargando}
                                rowKey={(d) => `${d.tipoDoc}-${d.folio}-${d.rut}`}
                                columns={columnasCompras}
                                dataSource={compras}
                                pagination={{ pageSize: 15, showSizeChanger: false }}
                                scroll={{ x: 1160 }}
                                summary={() => (
                                    <Table.Summary.Row>
                                        <Table.Summary.Cell index={0} colSpan={5}>
                                            <strong>Total{busqueda ? " (filtrado)" : ""}</strong>
                                        </Table.Summary.Cell>
                                        <Table.Summary.Cell index={5} align="right">
                                            {montoCelda(sumar(compras.map((d) => d.exento)), true)}
                                        </Table.Summary.Cell>
                                        <Table.Summary.Cell index={6} align="right">
                                            {montoCelda(sumar(compras.map((d) => d.neto)), true)}
                                        </Table.Summary.Cell>
                                        <Table.Summary.Cell index={7} align="right">
                                            {montoCelda(sumar(compras.map((d) => d.ivaRecuperable)), true)}
                                        </Table.Summary.Cell>
                                        <Table.Summary.Cell index={8} align="right">
                                            {montoCelda(sumar(compras.map((d) => d.ivaNoRecuperable)), true)}
                                        </Table.Summary.Cell>
                                        <Table.Summary.Cell index={9} align="right">
                                            {montoCelda(sumar(compras.map((d) => d.total)), true)}
                                        </Table.Summary.Cell>
                                    </Table.Summary.Row>
                                )}
                            />
                        ),
                    },
                ]}
            />

            <p className="mt-2 text-xs text-slate-500">
                Documentos del RCV en caché. Las notas de crédito se muestran en negativo. Si falta un documento,
                el RCV de ese mes no está actualizado en el caché.
            </p>
        </Modal>
    );
};

export default IvaDetalleMesModal;