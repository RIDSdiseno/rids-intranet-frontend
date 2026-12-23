// src/components/modals-equipos/inventario-ia/AnalisisInventarioIA.tsx
//
// «Análisis IA» del inventario (Inventario → Análisis IA).
// - Al elegir empresa y mes se carga el análisis guardado de ese periodo.
// - «Generar análisis» solo en el mes actual (el backend calcula los indicadores con los
//   datos de hoy); los meses anteriores son de solo lectura.
// - Vistas: hallazgos (agrupados por problema), por equipo (cada equipo una vez, con todos
//   sus problemas), riesgos y recomendaciones, y estados / periféricos.
// - PDF: resumen, tabla de hallazgos, riesgos, recomendaciones y detalle por equipo
//   (cada equipo una sola vez).
// Compatible con análisis guardados antes de la etapa 2 (sin clave ni título).
import { useEffect, useMemo, useState } from "react";
import { Alert, Button, Collapse, DatePicker, Empty, Select, Spin, Table, Tabs, Tag, Tooltip, message } from "antd";
import type { ColumnsType } from "antd/es/table";
import { DownloadOutlined, InfoCircleOutlined, RobotOutlined, ThunderboltOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { api } from "../../../api/api";

/* ===================== Tipos ===================== */
type Severidad = "ALTA" | "MEDIA" | "BAJA";

type EquipoHallazgo = {
    id: number;
    serial: string | null;
    marca: string | null;
    modelo: string | null;
    hostname?: string | null;
    tipo?: string | null;
    solicitante: string | null;
    correoSolicitante: string | null;
    motivo: string;
    mejora: string;
};

type Hallazgo = {
    clave?: string;
    titulo?: string;
    severidad: Severidad;
    descripcion: string;
    comentarioIA?: string | null;
    equipos: EquipoHallazgo[];
};

type Perifericos = {
    total: number;
    porTipo: Record<string, number>;
    porEstado: Record<string, number>;
    inconsistentes?: number;
};

type Vista = {
    origen: "generado" | "guardado";
    empresaNombre: string;
    mes: number;
    ano: number;
    totalEquipos: number;
    resumenEstados: Record<string, number>;
    resumen: string;
    hallazgos: Hallazgo[];
    riesgos: string[];
    recomendaciones: string[];
    perifericos: Perifericos | null;
    pcEnUso: number | null;
    agente: Record<string, number> | null;
    iaDisponible: boolean | null;
    generadoPor: string | null;
    fecha: string | null;
};

type EmpresaOption = { id_empresa: number; nombre: string };

/** Filtro del listado en «Estados y periféricos» */
type FiltroListado = {
    clase: "equipos" | "perifericos";
    campo: "estado" | "agente" | "tipo";
    valor: string;
    etiqueta: string;
};

/* Estado del agente (como lo cuenta el análisis) → filtro «agente» del listado de Equipos */
const AGENTE_A_FILTRO: Record<string, string> = {
    ACTIVO: "ACTIVO",
    SIN_CONEXION: "SIN_CONEXION",
    DESINSTALADO: "DESINSTALADO",
    SIN_AGENTE: "NO_INSTALADO",
};

type ProblemaEquipo = { severidad: Severidad; titulo: string; motivo: string; mejora: string };
type FilaEquipo = {
    equipo: EquipoHallazgo;
    problemas: ProblemaEquipo[];
    peor: Severidad;
};

/* ===================== Constantes y ayudas ===================== */
const ORDEN: Record<Severidad, number> = { ALTA: 0, MEDIA: 1, BAJA: 2 };
const COLOR_TAG: Record<Severidad, string> = { ALTA: "red", MEDIA: "orange", BAJA: "blue" };
const COLOR_PDF: Record<Severidad, [number, number, number]> = {
    ALTA: [220, 38, 38],
    MEDIA: [217, 119, 6],
    BAJA: [37, 99, 235],
};

const ESTADOS: Record<string, string> = {
    ACTIVO: "Activos",
    EN_STOCK: "En stock",
    DADO_DE_BAJA: "Dados de baja",
    EN_RIDS: "En RIDS",
    EN_GARANTIA: "En garantía",
    EN_TALLER_EXTERNO: "En taller externo",
    VENDIDO: "Vendidos",
    ASIGNADO: "Asignados",
    EN_REPARACION: "En reparación",
    SIN_ESTADO: "Sin estado",
};

const AGENTE: Record<string, string> = {
    ACTIVO: "Activo",
    SIN_CONEXION: "Sin conexión",
    SIN_AGENTE: "Sin agente",
    DESINSTALADO: "Desinstalado",
    ADVERTENCIA: "Advertencia",
    CRITICO: "Crítico",
};

const etiqueta = (mapa: Record<string, string>, clave: string) =>
    mapa[clave] ?? clave.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

const severidadValida = (s: unknown): Severidad => (s === "ALTA" || s === "MEDIA" || s === "BAJA" ? s : "BAJA");

/** Título del hallazgo (los guardados antes de la etapa 2 solo tienen descripción). */
const tituloDe = (h: Hallazgo) => h.titulo?.trim() || h.descripcion.split(":")[0]?.trim() || "Hallazgo";

/** Descripción sin el título repetido delante. */
const descripcionDe = (h: Hallazgo) => {
    const titulo = tituloDe(h);
    return h.descripcion.startsWith(`${titulo}:`) ? h.descripcion.slice(titulo.length + 1).trim() : h.descripcion;
};

const nombreEquipo = (e: EquipoHallazgo) =>
    [`#${e.id}`, e.hostname || null, e.serial ? `S/N ${e.serial}` : null].filter(Boolean).join(" · ");

const nombreArchivo = (texto: string) =>
    texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").toLowerCase();

const periodoTexto = (mes: number, ano: number) => `${String(mes).padStart(2, "0")}/${ano}`;

function normalizarHallazgos(valor: unknown): Hallazgo[] {
    if (!Array.isArray(valor)) return [];
    return valor
        .map((h: any) => ({
            clave: h?.clave ?? undefined,
            titulo: h?.titulo ?? undefined,
            severidad: severidadValida(h?.severidad),
            descripcion: String(h?.descripcion ?? ""),
            comentarioIA: h?.comentarioIA ?? null,
            equipos: Array.isArray(h?.equipos) ? h.equipos : [],
        }))
        .sort((a, b) => ORDEN[a.severidad] - ORDEN[b.severidad] || b.equipos.length - a.equipos.length);
}

const listaTextos = (valor: unknown) => (Array.isArray(valor) ? valor.map((x) => String(x)).filter(Boolean) : []);

function errorDe(error: any, porDefecto: string) {
    return error?.response?.data?.error || error?.response?.data?.message || porDefecto;
}

/* ===================== Componente ===================== */
export default function AnalisisInventarioIA() {
    // antd 5 + React 19: message estático no se muestra; se usa el hook con su contextHolder
    const [msg, msgHolder] = message.useMessage();

    const [empresas, setEmpresas] = useState<EmpresaOption[]>([]);
    const [empresaId, setEmpresaId] = useState<number | undefined>();
    const [periodo, setPeriodo] = useState<Dayjs>(dayjs());
    const [vista, setVista] = useState<Vista | null>(null);

    const [cargandoEmpresas, setCargandoEmpresas] = useState(false);
    const [cargando, setCargando] = useState(false);
    const [generando, setGenerando] = useState(false);
    const [exportando, setExportando] = useState(false);

    /* Listado filtrado de «Estados y periféricos» (se consulta en vivo al hacer clic) */
    const [filtro, setFiltro] = useState<FiltroListado | null>(null);
    const [filtroFilas, setFiltroFilas] = useState<any[]>([]);
    const [cargandoFiltro, setCargandoFiltro] = useState(false);

    const mes = periodo.month() + 1;
    const ano = periodo.year();
    const esMesActual = periodo.isSame(dayjs(), "month");
    const empresaNombre = empresas.find((e) => e.id_empresa === empresaId)?.nombre ?? "";

    /* ---------- Empresas ---------- */
    useEffect(() => {
        let cancelado = false;
        setCargandoEmpresas(true);
        api.get("/empresas", { params: { page: 1, pageSize: 1000 } })
            .then((res) => {
                if (cancelado) return;
                const lista: EmpresaOption[] = res.data?.data ?? res.data?.items ?? [];
                setEmpresas([...lista].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")));
            })
            .catch(() => !cancelado && msg.error("Error cargando empresas"))
            .finally(() => !cancelado && setCargandoEmpresas(false));
        return () => {
            cancelado = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    /* ---------- Análisis guardado del periodo (al elegir empresa o mes) ---------- */
    useEffect(() => {
        if (!empresaId) {
            setVista(null);
            return;
        }
        let cancelado = false;
        setCargando(true);
        setVista(null);
        setFiltro(null);
        api.get(`/ia-inventario/${empresaId}/guardado`, { params: { mes, ano } })
            .then((res) => {
                if (cancelado) return;
                const item = res.data?.data;
                if (!item) return;
                setVista({
                    origen: "guardado",
                    empresaNombre: item.empresa?.nombre ?? empresaNombre,
                    mes: item.mes ?? mes,
                    ano: item.ano ?? ano,
                    totalEquipos: item.totalEquipos ?? 0,
                    resumenEstados: item.resumenEstados ?? {},
                    resumen: item.resumen ?? "",
                    hallazgos: normalizarHallazgos(item.hallazgos),
                    riesgos: listaTextos(item.riesgos),
                    recomendaciones: listaTextos(item.recomendaciones),
                    perifericos: item.resumenTiposAdicionales
                        ? {
                            total: item.totalAdicionales ?? 0,
                            porTipo: item.resumenTiposAdicionales ?? {},
                            porEstado: item.resumenEstadosAdicionales ?? {},
                        }
                        : null,
                    pcEnUso: item.pcEnUso ?? null,
                    agente: item.resumenAgente ?? null,
                    iaDisponible: null,
                    generadoPor: item.generadoPor?.nombre ?? null,
                    fecha: item.updatedAt ?? item.createdAt ?? null,
                });
            })
            .catch((error) => !cancelado && msg.error(errorDe(error, "Error cargando el análisis guardado")))
            .finally(() => !cancelado && setCargando(false));
        return () => {
            cancelado = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [empresaId, mes, ano]);

    /* ---------- Generar (solo mes actual) ---------- */
    const generar = async () => {
        if (!empresaId) {
            msg.warning("Selecciona una empresa");
            return;
        }
        try {
            setGenerando(true);
            const res = await api.get(`/ia-inventario/${empresaId}`, { params: { mes, ano } });
            const d = res.data;
            setVista({
                origen: "generado",
                empresaNombre: d.empresa?.nombre ?? empresaNombre,
                mes: d.mes ?? mes,
                ano: d.ano ?? ano,
                totalEquipos: d.totalEquipos ?? 0,
                resumenEstados: d.resumenEstados ?? {},
                resumen: d.analisis?.resumen ?? "",
                hallazgos: normalizarHallazgos(d.analisis?.hallazgos),
                riesgos: listaTextos(d.analisis?.riesgos),
                recomendaciones: listaTextos(d.analisis?.recomendaciones),
                perifericos: d.perifericos ?? null,
                pcEnUso: d.indicadores?.pcEnUso ?? null,
                agente: d.indicadores?.agente ?? null,
                iaDisponible: typeof d.iaDisponible === "boolean" ? d.iaDisponible : null,
                generadoPor: null,
                fecha: new Date().toISOString(),
            });
            msg.success("Análisis generado y guardado");
        } catch (error) {
            msg.error(errorDe(error, "Error analizando el inventario"));
        } finally {
            setGenerando(false);
        }
    };

    /* ---------- Listado filtrado (Estados y periféricos) ---------- */
    useEffect(() => {
        if (!filtro || !empresaId) {
            setFiltroFilas([]);
            return;
        }
        let cancelado = false;
        setCargandoFiltro(true);
        setFiltroFilas([]);

        const peticion =
            filtro.clase === "equipos"
                ? api.get("/equipos", {
                    params: {
                        empresaId,
                        page: 1,
                        pageSize: 1000,
                        ...(filtro.campo === "estado"
                            ? { estado: filtro.valor }
                            : { estado: "ACTIVO", agente: AGENTE_A_FILTRO[filtro.valor] ?? filtro.valor }),
                    },
                })
                : api.get("/equipos-adicionales", {
                    params: { empresaId, page: 1, pageSize: 500, [filtro.campo]: filtro.valor },
                });

        peticion
            .then((res) => {
                if (cancelado) return;
                const filas: any[] = res.data?.items ?? res.data?.data ?? [];
                // Agente: el análisis cuenta solo PC en uso; el listado de Equipos no filtra por tipo
                setFiltroFilas(
                    filtro.campo === "agente"
                        ? filas.filter((f) => ["GENERICO", "NOTEBOOK", "ALL_IN_ONE", "DESKTOP", "CPU", "EQUIPO_ARMADO"].includes(String(f.tipo)))
                        : filas
                );
            })
            .catch((error) => !cancelado && msg.error(errorDe(error, "Error cargando el listado")))
            .finally(() => !cancelado && setCargandoFiltro(false));

        return () => {
            cancelado = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filtro, empresaId]);

    /* ---------- Derivados ---------- */
    const conteoSeveridad = useMemo(() => {
        const c: Record<Severidad, number> = { ALTA: 0, MEDIA: 0, BAJA: 0 };
        vista?.hallazgos.forEach((h) => (c[h.severidad] += 1));
        return c;
    }, [vista]);

    const porEquipo: FilaEquipo[] = useMemo(() => {
        const mapa = new Map<number, FilaEquipo>();
        for (const h of vista?.hallazgos ?? []) {
            for (const e of h.equipos) {
                let fila = mapa.get(e.id);
                if (!fila) {
                    fila = { equipo: e, problemas: [], peor: h.severidad };
                    mapa.set(e.id, fila);
                }
                fila.problemas.push({ severidad: h.severidad, titulo: tituloDe(h), motivo: e.motivo, mejora: e.mejora });
                if (ORDEN[h.severidad] < ORDEN[fila.peor]) fila.peor = h.severidad;
            }
        }
        const filas = [...mapa.values()];
        filas.forEach((f) => f.problemas.sort((a, b) => ORDEN[a.severidad] - ORDEN[b.severidad]));
        return filas.sort(
            (a, b) => ORDEN[a.peor] - ORDEN[b.peor] || b.problemas.length - a.problemas.length || a.equipo.id - b.equipo.id
        );
    }, [vista]);

    /* Equipos con al menos un hallazgo de prioridad alta o media (los de solo prioridad baja no cuentan) */
    const equiposPrioritarios = porEquipo.filter((f) => f.peor !== "BAJA").length;

    /* ---------- PDF ---------- */
    const exportarPdf = async () => {
        if (!vista) return;
        try {
            setExportando(true);
            const doc = new jsPDF({ unit: "mm", format: "a4" });
            const ancho = doc.internal.pageSize.getWidth();
            const margen = 14;
            let y = 18;

            doc.setFont("helvetica", "bold");
            doc.setFontSize(16);
            doc.setTextColor(15, 23, 42);
            doc.text("Análisis IA de inventario", margen, y);
            y += 7;
            doc.setFont("helvetica", "normal");
            doc.setFontSize(10);
            doc.setTextColor(71, 85, 105);
            doc.text(`${vista.empresaNombre} · Periodo ${periodoTexto(vista.mes, vista.ano)} · Emitido ${dayjs().format("DD-MM-YYYY")}`, margen, y);
            y += 5;
            const kpis = [
                `Equipos: ${vista.totalEquipos}`,
                vista.pcEnUso != null ? `PC en uso: ${vista.pcEnUso}` : null,
                `Hallazgos: ${vista.hallazgos.length} (alta ${conteoSeveridad.ALTA}, media ${conteoSeveridad.MEDIA}, baja ${conteoSeveridad.BAJA})`,
                `Equipos con hallazgos alta/media: ${equiposPrioritarios}`,
                vista.perifericos ? `Periféricos: ${vista.perifericos.total}` : null,
            ].filter(Boolean).join("  ·  ");
            // En varias líneas si no cabe (antes se cortaba al borde de la página)
            for (const linea of doc.splitTextToSize(kpis, ancho - margen * 2) as string[]) {
                doc.text(linea, margen, y);
                y += 4.6;
            }
            y += 3.4;

            const titulo = (texto: string) => {
                if (y > 270) {
                    doc.addPage();
                    y = 18;
                }
                doc.setFont("helvetica", "bold");
                doc.setFontSize(12);
                doc.setTextColor(14, 116, 144);
                doc.text(texto, margen, y);
                y += 5;
                doc.setFont("helvetica", "normal");
                doc.setFontSize(10);
                doc.setTextColor(30, 41, 59);
            };

            const parrafo = (texto: string) => {
                const lineas = doc.splitTextToSize(texto, ancho - margen * 2);
                for (const linea of lineas) {
                    if (y > 282) {
                        doc.addPage();
                        y = 18;
                    }
                    doc.text(linea, margen, y);
                    y += 4.6;
                }
                y += 2;
            };

            const tablaFin = () => (doc as any).lastAutoTable.finalY + 8;

            if (vista.resumen) {
                titulo("Resumen");
                parrafo(vista.resumen);
            }

            if (vista.hallazgos.length) {
                titulo("Hallazgos");
                autoTable(doc, {
                    startY: y,
                    margin: { left: margen, right: margen },
                    head: [["Prioridad", "Hallazgo", "Equipos", "Comentario"]],
                    body: vista.hallazgos.map((h) => [h.severidad, tituloDe(h), String(h.equipos.length), h.comentarioIA || descripcionDe(h)]),
                    styles: { fontSize: 8.5, cellPadding: 1.8, valign: "top" },
                    headStyles: { fillColor: [8, 145, 178] },
                    columnStyles: { 0: { cellWidth: 20, fontStyle: "bold" }, 1: { cellWidth: 52 }, 2: { cellWidth: 16, halign: "center" } },
                    didParseCell: (c) => {
                        if (c.section === "body" && c.column.index === 0) {
                            c.cell.styles.textColor = COLOR_PDF[severidadValida(c.cell.raw)];
                        }
                    },
                });
                y = tablaFin();
            }

            if (vista.riesgos.length) {
                titulo("Riesgos");
                vista.riesgos.forEach((r, i) => parrafo(`${i + 1}. ${r}`));
            }

            if (vista.recomendaciones.length) {
                titulo("Recomendaciones");
                vista.recomendaciones.forEach((r, i) => parrafo(`${i + 1}. ${r}`));
            }

            if (porEquipo.length) {
                titulo("Detalle por equipo");
                const body: any[] = [];
                for (const f of porEquipo) {
                    const e = f.equipo;
                    const datos = [
                        nombreEquipo(e),
                        [e.marca, e.modelo].filter(Boolean).join(" "),
                        e.solicitante ? `Solicitante: ${e.solicitante}` : "Sin solicitante",
                    ].filter(Boolean).join("  |  ");
                    body.push([{ content: datos, colSpan: 4, styles: { fillColor: [236, 254, 255], fontStyle: "bold", textColor: [15, 23, 42] } }]);
                    for (const p of f.problemas) body.push([p.severidad, p.titulo, p.motivo, p.mejora]);
                }
                autoTable(doc, {
                    startY: y,
                    margin: { left: margen, right: margen },
                    head: [["Prioridad", "Hallazgo", "Detalle", "Cómo mejorarlo"]],
                    body,
                    styles: { fontSize: 8, cellPadding: 1.6, valign: "top" },
                    headStyles: { fillColor: [8, 145, 178] },
                    columnStyles: { 0: { cellWidth: 18, fontStyle: "bold" }, 1: { cellWidth: 44 }, 2: { cellWidth: 52 } },
                    didParseCell: (c) => {
                        if (c.section === "body" && c.column.index === 0 && typeof c.cell.raw === "string") {
                            c.cell.styles.textColor = COLOR_PDF[severidadValida(c.cell.raw)];
                        }
                    },
                });
                y = tablaFin();
            }

            const paginas = doc.getNumberOfPages();
            for (let i = 1; i <= paginas; i++) {
                doc.setPage(i);
                doc.setFontSize(8);
                doc.setTextColor(148, 163, 184);
                doc.text("Reporte generado desde RIDS CRM", margen, 292);
                doc.text(`Página ${i} de ${paginas}`, ancho - margen, 292, { align: "right" });
            }

            doc.save(`analisis-inventario-${nombreArchivo(vista.empresaNombre)}-${String(vista.mes).padStart(2, "0")}-${vista.ano}.pdf`);
        } catch (error) {
            console.error(error);
            msg.error("Error generando el PDF");
        } finally {
            setExportando(false);
        }
    };

    /* ---------- Tablas ---------- */
    const columnasEquipos: ColumnsType<EquipoHallazgo> = [
        {
            title: "Equipo",
            key: "equipo",
            width: 230,
            render: (_, e) => (
                <div className="min-w-0">
                    <div className="font-medium text-slate-800">{nombreEquipo(e)}</div>
                    <div className="text-xs text-slate-500">{[e.marca, e.modelo].filter(Boolean).join(" ")}</div>
                </div>
            ),
        },
        {
            title: "Solicitante",
            key: "solicitante",
            width: 200,
            render: (_, e) => (
                <div className="min-w-0">
                    <div className="text-slate-700">{e.solicitante || "Sin solicitante"}</div>
                    {e.correoSolicitante && <div className="truncate text-xs text-slate-500">{e.correoSolicitante}</div>}
                </div>
            ),
        },
        { title: "Detalle", dataIndex: "motivo", key: "motivo" },
        { title: "Cómo mejorarlo", dataIndex: "mejora", key: "mejora" },
    ];

    const columnasPorEquipo: ColumnsType<FilaEquipo> = [
        {
            title: "Equipo",
            key: "equipo",
            render: (_, f) => (
                <div>
                    <div className="font-medium text-slate-800">{nombreEquipo(f.equipo)}</div>
                    <div className="text-xs text-slate-500">{[f.equipo.marca, f.equipo.modelo].filter(Boolean).join(" ")}</div>
                </div>
            ),
        },
        { title: "Solicitante", key: "solicitante", render: (_, f) => f.equipo.solicitante || "Sin solicitante" },
        {
            title: "Hallazgos",
            key: "hallazgos",
            width: 260,
            render: (_, f) => {
                const c: Record<Severidad, number> = { ALTA: 0, MEDIA: 0, BAJA: 0 };
                f.problemas.forEach((p) => (c[p.severidad] += 1));
                return (
                    <div className="flex flex-wrap gap-1">
                        {(["ALTA", "MEDIA", "BAJA"] as Severidad[]).map((s) =>
                            c[s] ? <Tag key={s} color={COLOR_TAG[s]}>{c[s]} {s.toLowerCase()}</Tag> : null
                        )}
                    </div>
                );
            },
        },
    ];

    /* ---------- Render ---------- */
    const tarjeta = "rounded-2xl border border-cyan-100 bg-white p-4 shadow-sm";

    /* Etiqueta clicable: al seleccionarla filtra el listado; un segundo clic lo quita */
    const chip = (f: FiltroListado, cantidad: number, color?: string) => {
        const activo = filtro?.clase === f.clase && filtro.campo === f.campo && filtro.valor === f.valor;
        return (
            <Tag
                key={`${f.clase}-${f.campo}-${f.valor}`}
                color={activo ? "processing" : color}
                className={`cursor-pointer select-none ${activo ? "font-semibold" : "hover:opacity-80"}`}
                onClick={() => setFiltro(activo ? null : f)}
            >
                {f.clase === "perifericos" && f.campo === "estado" ? etiqueta(ESTADOS, f.valor) : f.campo === "agente" ? etiqueta(AGENTE, f.valor) : f.etiqueta}: {cantidad}
            </Tag>
        );
    };

    return (
        <div className="w-full space-y-5">
            {msgHolder}

            {/* Encabezado */}
            <div className="flex flex-col gap-1">
                <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                    Análisis IA{" "}
                    <span className="bg-gradient-to-r from-cyan-600 to-indigo-600 bg-clip-text text-transparent">de inventario</span>
                </h1>
                <p className="text-xs text-slate-600 sm:text-sm">
                    El sistema revisa equipos, agente, mantenciones, solicitantes y periféricos; la IA prioriza y redacta.
                </p>
            </div>

            {/* Filtros y acciones */}
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
                <div className="flex-1">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Empresa</label>
                    <Select
                        className="w-full"
                        showSearch
                        allowClear
                        loading={cargandoEmpresas}
                        placeholder="Selecciona una empresa"
                        value={empresaId}
                        onChange={(v) => setEmpresaId(v)}
                        optionFilterProp="label"
                        options={empresas.map((e) => ({ value: e.id_empresa, label: e.nombre }))}
                    />
                </div>
                <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Periodo</label>
                    <DatePicker
                        picker="month"
                        format="MM/YYYY"
                        allowClear={false}
                        value={periodo}
                        onChange={(v) => v && setPeriodo(v)}
                        disabledDate={(d) => d.isAfter(dayjs(), "month")}
                        className="w-full lg:w-40"
                    />
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button
                        type="primary"
                        icon={<ThunderboltOutlined />}
                        loading={generando}
                        disabled={!empresaId || !esMesActual || cargando}
                        onClick={generar}
                        title={esMesActual ? "" : "Solo se genera el análisis del mes actual"}
                    >
                        {vista && esMesActual ? "Regenerar análisis" : "Generar análisis"}
                    </Button>
                    <Button icon={<DownloadOutlined />} loading={exportando} disabled={!vista} onClick={exportarPdf}>
                        Exportar PDF
                    </Button>
                </div>
            </div>

            {!esMesActual && (
                <Alert
                    type="info"
                    showIcon
                    message={`Periodo ${periodoTexto(mes, ano)}: solo lectura`}
                    description="El análisis se calcula con el inventario de hoy, así que solo se genera para el mes actual. Aquí se muestra el que quedó guardado ese mes."
                />
            )}

            {/* Contenido */}
            {!empresaId ? (
                <div className={tarjeta}>
                    <Empty description="Selecciona una empresa para ver su análisis" />
                </div>
            ) : cargando || generando ? (
                <div className={`${tarjeta} flex flex-col items-center gap-3 py-12 text-sm text-slate-500`}>
                    <Spin size="large" />
                    {generando ? "Revisando el inventario y redactando el análisis…" : "Cargando análisis guardado…"}
                </div>
            ) : !vista ? (
                <div className={tarjeta}>
                    <Empty
                        description={
                            esMesActual
                                ? `${empresaNombre} aún no tiene análisis de ${periodoTexto(mes, ano)}. Usa «Generar análisis».`
                                : `${empresaNombre} no tiene análisis guardado de ${periodoTexto(mes, ano)}.`
                        }
                    />
                </div>
            ) : (
                <>
                    {/* Indicadores */}
                    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
                        {[
                            {
                                titulo: "Equipos",
                                valor: vista.totalEquipos,
                                ayuda: "Todos los equipos de la empresa registrados en el CRM (no eliminados), en cualquier estado y de cualquier tipo: PC, impresoras, dados de baja, en stock, etc.",
                            },
                            {
                                titulo: "PC en uso",
                                valor: vista.pcEnUso ?? "—",
                                ayuda: "Computadores en estado Activo (notebook, desktop, all-in-one, CPU, armado o genérico). Sobre ellos se calculan los hallazgos de equipo, agente, mantención y solicitante.",
                            },
                            {
                                titulo: "Hallazgos",
                                valor: vista.hallazgos.length,
                                ayuda: "Tipos de problema detectados (por ejemplo «RAM menor a 8 GB»), no equipos. Cada hallazgo puede afectar a varios equipos.",
                            },
                            {
                                titulo: "Equipos con hallazgos alta/media",
                                valor: equiposPrioritarios,
                                ayuda: "Equipos con al menos un hallazgo de prioridad alta o media. No cuenta los que solo tienen hallazgos de prioridad baja, como el nombre fuera del estándar.",
                            },
                            {
                                titulo: "Periféricos",
                                valor: vista.perifericos?.total ?? "—",
                                ayuda: "Periféricos distintos (monitores, impresoras, etc.) asignados a equipos de la empresa, en cualquier estado.",
                            },
                        ].map((k) => (
                            <div key={k.titulo} className={tarjeta}>
                                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                                    {k.titulo}
                                    <Tooltip title={k.ayuda}>
                                        <InfoCircleOutlined className="cursor-help text-slate-400" />
                                    </Tooltip>
                                </div>
                                <div className="mt-1 text-2xl font-bold text-slate-900">{k.valor}</div>
                            </div>
                        ))}
                    </div>

                    {/* Resumen */}
                    <div className={tarjeta}>
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                            <RobotOutlined className="text-cyan-600" />
                            <span className="font-semibold text-slate-800">Resumen</span>
                            {(["ALTA", "MEDIA", "BAJA"] as Severidad[]).map((s) => (
                                <Tag key={s} color={COLOR_TAG[s]}>
                                    {conteoSeveridad[s]} {s.toLowerCase()}
                                </Tag>
                            ))}
                            {vista.iaDisponible === false && <Tag>Redacción del sistema (IA no disponible)</Tag>}
                            <span className="ml-auto text-xs text-slate-500">
                                {vista.origen === "guardado" ? "Guardado" : "Generado"}
                                {vista.fecha ? ` el ${dayjs(vista.fecha).format("DD-MM-YYYY HH:mm")}` : ""}
                                {vista.generadoPor ? ` por ${vista.generadoPor}` : ""}
                            </span>
                        </div>
                        <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
                            {vista.resumen || "Sin resumen."}
                        </p>
                    </div>

                    <Tabs
                        items={[
                            {
                                key: "hallazgos",
                                label: `Hallazgos (${vista.hallazgos.length})`,
                                children: vista.hallazgos.length ? (
                                    <Collapse
                                        items={vista.hallazgos.map((h, i) => ({
                                            key: h.clave ?? String(i),
                                            label: (
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <Tag color={COLOR_TAG[h.severidad]}>{h.severidad}</Tag>
                                                    <span className="font-medium text-slate-800">{tituloDe(h)}</span>
                                                    <Tag>{h.equipos.length} equipo(s)</Tag>
                                                </div>
                                            ),
                                            children: (
                                                <div className="space-y-3">
                                                    <p className="text-sm text-slate-600">{descripcionDe(h)}</p>
                                                    {h.comentarioIA && (
                                                        <p className="rounded-lg bg-cyan-50 px-3 py-2 text-sm text-cyan-900">
                                                            <RobotOutlined /> {h.comentarioIA}
                                                        </p>
                                                    )}
                                                    <Table
                                                        size="small"
                                                        rowKey={(e) => `${h.clave ?? i}-${e.id}`}
                                                        columns={columnasEquipos}
                                                        dataSource={h.equipos}
                                                        pagination={h.equipos.length > 10 ? { pageSize: 10, size: "small" } : false}
                                                        scroll={{ x: 800 }}
                                                    />
                                                </div>
                                            ),
                                        }))}
                                    />
                                ) : (
                                    <Empty description="Sin hallazgos: el inventario está al día" />
                                ),
                            },
                            {
                                key: "equipos",
                                label: `Por equipo (${porEquipo.length})`,
                                children: (
                                    <Table
                                        size="small"
                                        rowKey={(f) => String(f.equipo.id)}
                                        columns={columnasPorEquipo}
                                        dataSource={porEquipo}
                                        pagination={{ pageSize: 15, size: "small" }}
                                        expandable={{
                                            expandedRowRender: (f) => (
                                                <ul className="space-y-1.5 py-1">
                                                    {f.problemas.map((p, i) => (
                                                        <li key={i} className="text-sm">
                                                            <Tag color={COLOR_TAG[p.severidad]}>{p.severidad}</Tag>
                                                            <span className="font-medium text-slate-800">{p.titulo}:</span>{" "}
                                                            <span className="text-slate-600">{p.motivo}</span>
                                                            <span className="text-slate-400"> → </span>
                                                            <span className="text-slate-700">{p.mejora}</span>
                                                        </li>
                                                    ))}
                                                </ul>
                                            ),
                                        }}
                                    />
                                ),
                            },
                            {
                                key: "recomendaciones",
                                label: "Riesgos y recomendaciones",
                                children: (
                                    <div className="grid gap-4 lg:grid-cols-2">
                                        <div className={tarjeta}>
                                            <div className="mb-2 font-semibold text-slate-800">Riesgos</div>
                                            {vista.riesgos.length ? (
                                                <ol className="list-decimal space-y-1.5 pl-5 text-sm text-slate-700">
                                                    {vista.riesgos.map((r, i) => <li key={i}>{r}</li>)}
                                                </ol>
                                            ) : (
                                                <span className="text-sm text-slate-500">Sin riesgos destacados.</span>
                                            )}
                                        </div>
                                        <div className={tarjeta}>
                                            <div className="mb-2 font-semibold text-slate-800">Recomendaciones</div>
                                            {vista.recomendaciones.length ? (
                                                <ol className="list-decimal space-y-1.5 pl-5 text-sm text-slate-700">
                                                    {vista.recomendaciones.map((r, i) => <li key={i}>{r}</li>)}
                                                </ol>
                                            ) : (
                                                <span className="text-sm text-slate-500">Sin recomendaciones.</span>
                                            )}
                                        </div>
                                    </div>
                                ),
                            },
                            {
                                key: "estados",
                                label: "Estados y periféricos",
                                children: (
                                    <div className="space-y-4">
                                        <p className="text-xs text-slate-500">
                                            Haz clic en un estado, un estado del agente o un tipo de periférico para ver el listado.
                                        </p>
                                        <div className="grid gap-4 lg:grid-cols-3">
                                            <div className={tarjeta}>
                                                <div className="mb-2 font-semibold text-slate-800">Equipos por estado</div>
                                                <div className="flex flex-wrap gap-1.5">
                                                    {Object.entries(vista.resumenEstados).map(([k, v]) =>
                                                        chip({ clase: "equipos", campo: "estado", valor: k, etiqueta: etiqueta(ESTADOS, k) }, v)
                                                    )}
                                                </div>
                                            </div>
                                            <div className={tarjeta}>
                                                <div className="mb-2 font-semibold text-slate-800">Agente en PC en uso</div>
                                                {vista.agente ? (
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {Object.entries(vista.agente).filter(([, v]) => v > 0).map(([k, v]) =>
                                                            chip(
                                                                { clase: "equipos", campo: "agente", valor: k, etiqueta: `Agente ${etiqueta(AGENTE, k).toLowerCase()}` },
                                                                v,
                                                                k === "ACTIVO" ? "green" : k === "SIN_CONEXION" ? "orange" : undefined
                                                            )
                                                        )}
                                                    </div>
                                                ) : (
                                                    <span className="text-sm text-slate-500">Este análisis se guardó sin ese dato: regenéralo para verlo.</span>)}
                                            </div>
                                            <div className={tarjeta}>
                                                <div className="mb-2 font-semibold text-slate-800">Periféricos</div>
                                                {vista.perifericos ? (
                                                    <div className="space-y-2">
                                                        <div className="flex flex-wrap gap-1.5">
                                                            {Object.entries(vista.perifericos.porTipo).map(([k, v]) =>
                                                                chip({ clase: "perifericos", campo: "tipo", valor: k, etiqueta: k }, v, "cyan")
                                                            )}
                                                        </div>
                                                        <div className="flex flex-wrap gap-1.5">
                                                            {Object.entries(vista.perifericos.porEstado).map(([k, v]) =>
                                                                chip({ clase: "perifericos", campo: "estado", valor: k, etiqueta: `Periféricos ${etiqueta(ESTADOS, k).toLowerCase()}` }, v)
                                                            )}
                                                        </div>
                                                        {!!vista.perifericos.inconsistentes && (
                                                            <div className="text-xs text-amber-700">
                                                                {vista.perifericos.inconsistentes} periférico(s) con estado inconsistente (ver hallazgos).
                                                            </div>
                                                        )}
                                                        {vista.perifericos.total === 0 && (
                                                            <span className="text-sm text-slate-500">Sin periféricos ligados a sus equipos.</span>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <span className="text-sm text-slate-500">Sin datos de periféricos en este análisis.</span>
                                                )}
                                            </div>
                                        </div>

                                        {filtro && (
                                            <div className={tarjeta}>
                                                <div className="mb-3 flex flex-wrap items-center gap-2">
                                                    <span className="font-semibold text-slate-800">{filtro.etiqueta}</span>
                                                    {!cargandoFiltro && <Tag>{filtroFilas.length}</Tag>}
                                                    {!esMesActual && (
                                                        <span className="text-xs text-amber-700">Listado con el estado actual del inventario</span>
                                                    )}
                                                    <Button size="small" className="ml-auto" onClick={() => setFiltro(null)}>
                                                        Quitar filtro
                                                    </Button>
                                                </div>
                                                {filtro.clase === "equipos" ? (
                                                    <Table
                                                        size="small"
                                                        loading={cargandoFiltro}
                                                        rowKey={(f: any) => String(f.id_equipo)}
                                                        dataSource={filtroFilas}
                                                        pagination={{ pageSize: 10, size: "small" }}
                                                        scroll={{ x: 800 }}
                                                        columns={[
                                                            {
                                                                title: "Equipo",
                                                                key: "equipo",
                                                                render: (_: unknown, f: any) => (
                                                                    <div>
                                                                        <div className="font-medium text-slate-800">
                                                                            {[`#${f.id_equipo}`, f.hostname || null, f.serial ? `S/N ${f.serial}` : null].filter(Boolean).join(" · ")}
                                                                        </div>
                                                                        <div className="text-xs text-slate-500">{[f.marca, f.modelo].filter(Boolean).join(" ")}</div>
                                                                    </div>
                                                                ),
                                                            },
                                                            { title: "Tipo", key: "tipo", width: 130, render: (_: unknown, f: any) => etiqueta({}, String(f.tipo ?? "")) },
                                                            { title: "Solicitante", dataIndex: "solicitante", key: "solicitante" },
                                                            { title: "Estado", key: "estado", width: 150, render: (_: unknown, f: any) => etiqueta(ESTADOS, String(f.estado ?? "")) },
                                                            { title: "Año", dataIndex: "anioPc", key: "anioPc", width: 80 },
                                                        ]}
                                                    />
                                                ) : (
                                                    <Table
                                                        size="small"
                                                        loading={cargandoFiltro}
                                                        rowKey={(f: any) => String(f.id)}
                                                        dataSource={filtroFilas}
                                                        pagination={{ pageSize: 10, size: "small" }}
                                                        scroll={{ x: 800 }}
                                                        columns={[
                                                            {
                                                                title: "Periférico",
                                                                key: "periferico",
                                                                render: (_: unknown, f: any) => (
                                                                    <div>
                                                                        <div className="font-medium text-slate-800">
                                                                            {[f.tipo, f.marca, f.modelo].filter(Boolean).join(" ")}
                                                                        </div>
                                                                        {f.serialAdicional && <div className="text-xs text-slate-500">S/N {f.serialAdicional}</div>}
                                                                    </div>
                                                                ),
                                                            },
                                                            { title: "Estado", key: "estado", width: 150, render: (_: unknown, f: any) => etiqueta(ESTADOS, String(f.estado ?? "")) },
                                                            {
                                                                title: "Equipos",
                                                                key: "equipos",
                                                                render: (_: unknown, f: any) =>
                                                                    (f.equipos ?? []).length
                                                                        ? (f.equipos as any[])
                                                                            .map((r) => `#${r.equipo?.id_equipo ?? r.equipoId}${r.equipo?.solicitante?.nombre ? ` (${r.equipo.solicitante.nombre})` : ""}`)
                                                                            .join(", ")
                                                                        : "Sin equipo",
                                                            },
                                                        ]}
                                                    />
                                                )}
                                            </div>
                                        )}
                                    </div>
                                ),
                            },
                        ]}
                    />
                </>
            )}
        </div>
    );
}