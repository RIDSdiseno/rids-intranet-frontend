// src/components/modals-facturasBaseapi/finanzas/exportarFacturasCxcExcel.ts
// Exporta a Excel lo que muestra la pestaña Facturas con los filtros aplicados
// (facturas o notas de crédito/débito), más una hoja con los filtros y totales.

import type { WorkSheet } from "xlsx-js-style";

import type { EmpresaKey } from "../types";
import type { DocumentoCxc, EstadoCxc, NotaCxc } from "./cxc.types";

/* =========================================================
   HELPERS
========================================================= */

const ESTADO_LABEL: Record<EstadoCxc, string> = {
    VENCIDO: "Vencido",
    PENDIENTE: "Por vencer",
    PAGADO: "Pagado",
    COMPENSADO: "Anulado con NC",
};

const METODO_LABEL: Record<NotaCxc["metodo"], string> = {
    XML: "Aplicada (XML)",
    INFERIDA: "Aplicada por RUT y monto",
    SIN_APLICAR: "Sin aplicar",
    ND_REVERSA: "ND que revierte una NC",
    ND_COBRABLE: "ND cobrable",
};

const ORIGEN_VENCIMIENTO: Record<string, string> = {
    PLAZO_EMPRESA: "Plazo de la empresa",
    RECEPTOR_COBRANZA: "Días de crédito del cliente",
    DETALLE_EMPRESA: "Días de crédito de la ficha",
    DOCUMENTO: "RCV",
    DTE_CACHE: "XML (DTE)",
    OVERRIDE_DUEMINT: "Duemint",
    OVERRIDE_MANUAL: "Fijada a mano",
    OVERRIDE_DIAS_CREDITO: "Días de crédito (registrada en el CRM)",
    SIN_FECHA: "Sin fecha",
};

function origenVencimientoTexto(origen: string) {
    if (ORIGEN_VENCIMIENTO[origen]) return ORIGEN_VENCIMIENTO[origen];
    return origen.startsWith("OVERRIDE_") ? `Registrada en el CRM (${origen.slice(9).toLowerCase().replace(/_/g, " ")})` : origen;
}

const EMPRESA_LABEL: Record<EmpresaKey, string> = { rids: "RIDS", econnet: "ECONNET" };

const FORMATO_CLP = '"$"#,##0';
const FORMATO_FECHA = "dd-mm-yyyy";

/**
 * "2026-03-15" → número de serie de Excel (días desde 1899-12-30).
 * Con el formato dd-mm-yyyy Excel lo muestra y filtra como fecha, sin desfases de zona horaria.
 */
function fechaExcel(iso: string | null | undefined): number | null {
    const m = String(iso ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    return (Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - Date.UTC(1899, 11, 30)) / 86_400_000;
}

function formatRut(rut: string) {
    const limpio = rut.replace(/[^0-9kK]/g, "").toUpperCase();
    return limpio.length > 1 ? `${limpio.slice(0, -1)}-${limpio.slice(-1)}` : limpio;
}

function formatFechaTexto(iso: string) {
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}-${m[2]}-${m[1]}` : iso;
}

function slug(texto: string) {
    return texto
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^a-zA-Z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 40);
}

const ESTILO_ENCABEZADO = {
    font: { bold: true, color: { rgb: "FFFFFF" } },
    fill: { patternType: "solid", fgColor: { rgb: "0E7490" } },
    alignment: { vertical: "center", wrapText: true },
    border: { bottom: { style: "thin", color: { rgb: "94A3B8" } } },
};

/** Encabezado con estilo, formatos de número/fecha por columna, autofiltro y anchos. */
function prepararHoja(
    XLSX: typeof import("xlsx-js-style"),
    ws: WorkSheet,
    columnas: Array<{ wch: number; formato?: string }>,
    filas: number,
) {
    columnas.forEach((col, c) => {
        const encabezado = ws[XLSX.utils.encode_cell({ r: 0, c })];
        if (encabezado) encabezado.s = ESTILO_ENCABEZADO;

        if (!col.formato) return;

        for (let r = 1; r <= filas; r++) {
            const celda = ws[XLSX.utils.encode_cell({ r, c })];
            if (celda && celda.v !== null && celda.v !== "") celda.z = col.formato;
        }
    });

    ws["!cols"] = columnas.map((c) => ({ wch: c.wch }));

    if (ws["!ref"]) ws["!autofilter"] = { ref: ws["!ref"] };
}

/* =========================================================
   EXPORTAR
========================================================= */

export type FiltrosExportCxc = {
    empresa: EmpresaKey;
    vista: "facturas" | "notas";
    cliente: { rut: string; nombre: string } | null;
    estados: EstadoCxc[];
    metodoNota: NotaCxc["metodo"] | "";
    desde: string;
    hasta: string;
    busqueda: string;
    /** YYYY-MM-DD (Chile) */
    hoy: string;
};

export async function exportarFacturasCxcExcel(params: { filtros: FiltrosExportCxc; facturas: DocumentoCxc[]; notas: NotaCxc[] }) {
    const { filtros } = params;
    // Según el empaquetado, el módulo llega con los nombres directos o dentro de `default`.
    const modulo = (await import("xlsx-js-style")) as typeof import("xlsx-js-style") & { default?: typeof import("xlsx-js-style") };
    const XLSX = modulo.default?.utils ? modulo.default : modulo;
    const wb = XLSX.utils.book_new();

    let resumen: Array<[string, string | number]>;

    if (filtros.vista === "facturas") {
        const encabezado = [
            "Documento",
            "Tipo",
            "Folio",
            "RUT cliente",
            "Razón social",
            "Emisión",
            "Vencimiento",
            "Origen del vencimiento",
            "Estado",
            "Días vencida",
            "Monto original",
            "Notas de crédito",
            "Abonado",
            "Saldo",
            "Fecha de pago",
            "Forma de pago",
            "NC aplicadas",
        ];

        const filas = params.facturas.map((d) => {
            const abierto = d.estado === "VENCIDO" || d.estado === "PENDIENTE";
            return [
                `${d.tipoDoc}-${d.folio}`,
                d.tipoDoc === "34" ? "Factura exenta" : d.tipoDoc === "33" ? "Factura" : `DTE ${d.tipoDoc}`,
                Number(d.folio) || d.folio,
                formatRut(d.rutContraparte),
                d.razonSocial ?? "",
                fechaExcel(d.fechaEmision),
                abierto ? fechaExcel(d.fechaVencimiento) : null,
                abierto ? origenVencimientoTexto(d.origenVencimiento) : "",
                ESTADO_LABEL[d.estado],
                abierto && d.diasDiferencia !== null ? d.diasDiferencia : null,
                d.montoOriginal,
                d.montoNotasCredito || null,
                d.montoAbonado || null,
                abierto ? d.saldo : 0,
                d.estado === "PAGADO" ? fechaExcel(d.pagadoAt) : null,
                d.estado === "PAGADO" ? (d.formaPago ?? "") : "",
                d.notasCredito.join(", "),
            ];
        });

        const ws = XLSX.utils.aoa_to_sheet([encabezado, ...filas]);

        prepararHoja(
            XLSX,
            ws,
            [
                { wch: 14 },
                { wch: 15 },
                { wch: 9 },
                { wch: 15 },
                { wch: 38 },
                { wch: 13, formato: FORMATO_FECHA },
                { wch: 15, formato: FORMATO_FECHA },
                { wch: 36 },
                { wch: 14 },
                { wch: 15 },
                { wch: 18, formato: FORMATO_CLP },
                { wch: 19, formato: FORMATO_CLP },
                { wch: 14, formato: FORMATO_CLP },
                { wch: 15, formato: FORMATO_CLP },
                { wch: 17, formato: FORMATO_FECHA },
                { wch: 18 },
                { wch: 18 },
            ],
            filas.length,
        );

        XLSX.utils.book_append_sheet(wb, ws, "Facturas");

        const suma = (estado: EstadoCxc) => params.facturas.filter((d) => d.estado === estado);
        const vencidas = suma("VENCIDO");
        const porVencer = suma("PENDIENTE");

        resumen = [
            ["Facturas exportadas", params.facturas.length],
            ["Vencidas", vencidas.length],
            ["Saldo vencido", vencidas.reduce((s, d) => s + d.saldo, 0)],
            ["Por vencer", porVencer.length],
            ["Saldo por vencer", porVencer.reduce((s, d) => s + d.saldo, 0)],
            ["Total por cobrar", [...vencidas, ...porVencer].reduce((s, d) => s + d.saldo, 0)],
            ["Monto original total", params.facturas.reduce((s, d) => s + d.montoOriginal, 0)],
        ];
    } else {
        const encabezado = ["Documento", "Tipo", "Folio", "RUT cliente", "Razón social", "Emisión", "Monto", "Aplicada a", "Estado"];

        const filas = params.notas.map((n) => [
            `${n.tipoDoc}-${n.folio}`,
            n.tipoDoc === "61" ? "Nota de crédito" : "Nota de débito",
            Number(n.folio) || n.folio,
            formatRut(n.rutContraparte),
            n.razonSocial ?? "",
            fechaExcel(n.fechaEmision),
            n.monto,
            n.aplicadaA ?? "",
            METODO_LABEL[n.metodo],
        ]);

        const ws = XLSX.utils.aoa_to_sheet([encabezado, ...filas]);

        prepararHoja(
            XLSX,
            ws,
            [
                { wch: 12 },
                { wch: 16 },
                { wch: 9 },
                { wch: 13 },
                { wch: 38 },
                { wch: 12, formato: FORMATO_FECHA },
                { wch: 14, formato: FORMATO_CLP },
                { wch: 16 },
                { wch: 24 },
            ],
            filas.length,
        );

        XLSX.utils.book_append_sheet(wb, ws, "Notas");

        resumen = [
            ["Notas exportadas", params.notas.length],
            ["Monto total", params.notas.reduce((s, n) => s + n.monto, 0)],
        ];
    }

    /* Hoja con los filtros usados y los totales */
    const filtrosTexto: Array<[string, string | number]> = [
        ["Empresa emisora", EMPRESA_LABEL[filtros.empresa]],
        ["Cliente", filtros.cliente ? `${filtros.cliente.nombre} (${formatRut(filtros.cliente.rut)})` : "Todos"],
        filtros.vista === "facturas"
            ? ["Estados", filtros.estados.length ? filtros.estados.map((e) => ESTADO_LABEL[e]).join(", ") : "Todos"]
            : ["Aplicación", filtros.metodoNota ? METODO_LABEL[filtros.metodoNota] : "Todas"],
        [
            "Emisión",
            filtros.desde || filtros.hasta
                ? `${filtros.desde ? formatFechaTexto(filtros.desde) : "…"} a ${filtros.hasta ? formatFechaTexto(filtros.hasta) : "…"}`
                : "Todas las fechas",
        ],
        ["Búsqueda", filtros.busqueda.trim() || "—"],
        ["Exportado el", formatFechaTexto(filtros.hoy)],
    ];

    const wsFiltros = XLSX.utils.aoa_to_sheet([["Filtro", "Valor"], ...filtrosTexto, [], ["Total", "Valor"], ...resumen]);
    const filaTotales = filtrosTexto.length + 2;

    for (const c of [0, 1]) {
        const h1 = wsFiltros[XLSX.utils.encode_cell({ r: 0, c })];
        const h2 = wsFiltros[XLSX.utils.encode_cell({ r: filaTotales, c })];
        if (h1) h1.s = ESTILO_ENCABEZADO;
        if (h2) h2.s = ESTILO_ENCABEZADO;
    }

    resumen.forEach(([etiqueta], i) => {
        const celda = wsFiltros[XLSX.utils.encode_cell({ r: filaTotales + 1 + i, c: 1 })];
        if (celda && /saldo|monto|total por cobrar/i.test(etiqueta)) celda.z = FORMATO_CLP;
    });

    wsFiltros["!cols"] = [{ wch: 22 }, { wch: 50 }];
    XLSX.utils.book_append_sheet(wb, wsFiltros, "Filtros");

    const partes = [
        filtros.vista === "facturas" ? "Facturas" : "Notas",
        EMPRESA_LABEL[filtros.empresa],
        filtros.cliente ? slug(filtros.cliente.nombre) : "",
        filtros.vista === "facturas" && filtros.estados.length === 1 ? slug(ESTADO_LABEL[filtros.estados[0]!]) : "",
        filtros.hoy,
    ].filter(Boolean);

    XLSX.writeFile(wb, `${partes.join("_")}.xlsx`);
}