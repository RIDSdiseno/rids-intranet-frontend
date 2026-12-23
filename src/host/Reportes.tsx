// src/host/Reportes.tsx
import React, { useRef, useState, useMemo, useCallback, useEffect } from "react";
import { motion } from "framer-motion";
import {
  DownloadOutlined,
  FileExcelOutlined,
  LoadingOutlined,
  BarChartOutlined,
  BuildOutlined,
  EyeOutlined,
  CheckCircleOutlined,
  RobotOutlined,
  EyeInvisibleOutlined,
  MailOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { Input, message, DatePicker, Skeleton, Collapse, Checkbox } from "antd";

// Types
import type { ReporteGeneralData, HistorialReporteRow } from "../components/modals-reportes/typesReportes";

// Hooks
import { useReportesData } from "../components/modals-reportes/UseReportesData";
import { useExportReportes } from "../components/modals-reportes/UseExportReportes";

// Components
import { VistaPreviaInforme } from "../components/modals-reportes/VistaPreviaInforme";
import { WizardSelector } from "../components/modals-reportes/WizardSelector";
import { PdfModal } from "../components/modals-reportes/PdfModal";
import { ReporteExportView } from "../components/modals-reportes/ReportExportView";

import ReportePreviewEmailModal from "../components/modals-reportes/ReportePreviewEmailModal";

// Utils
import {
  TEXTO_FIJO,
} from "../components/modals-reportes/UtilsReportes";

import { http } from "../service/http";

import dayjs from "dayjs";
import type { Dayjs } from "dayjs";
import "dayjs/locale/es";

dayjs.locale("es");

const { RangePicker } = DatePicker;

// Archivo PDF generado para vista previa y envío por correo.
type InformeEmailGenerado = {
  nombreArchivo: string;
  mimeType: string;
  fileBase64: string;

  // PDF temporal para previsualizar en iframe.
  previewUrl?: string;

  // DOCX original para descargar.
  downloadUrl?: string;

  // Nombre del archivo de previsualización PDF.
  previewFileName?: string;

  // MIME del preview.
  previewMimeType?: string;
};

export type ContenidoAdicionalInforme = {
  introduccion: string;
  observaciones: string;
  conclusion: string;
};

const DATE_RANGE_PRESETS: {
  label: string;
  value: [Dayjs, Dayjs];
}[] = [
    {
      label: "Hoy",
      value: [dayjs().startOf("day"), dayjs().endOf("day")],
    },
    {
      label: "Últimos 7 días",
      value: [
        dayjs().subtract(6, "day").startOf("day"),
        dayjs().endOf("day"),
      ],
    },
    {
      label: "Mes actual",
      value: [dayjs().startOf("month"), dayjs().endOf("month")],
    },
    {
      label: "Mes anterior",
      value: [
        dayjs().subtract(1, "month").startOf("month"),
        dayjs().subtract(1, "month").endOf("month"),
      ],
    },
  ];

// ─── Config ───────────────────────────────────────────────────────────────

const MONTHS_NAMES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

// ─── Component ────────────────────────────────────────────────────────────

const ReportesPage: React.FC = () => {

  const esCliente = useMemo(() => {
    try {
      const raw = localStorage.getItem("user");
      return raw ? JSON.parse(raw)?.rol === "CLIENTE" : false;
    } catch {
      return false;
    }
  }, []);

  // ── Data hook ──
  const { empresas, globalError, obtenerDatosReporteGeneral } = useReportesData();

  // ── Filtros ──
  const [empresaFiltro, setEmpresaFiltro] = useState("");
  const [selectedYear, setSelectedYear] = useState("");
  const [selectedMonth, setSelectedMonth] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  // ── Portada / recomendaciones ──
  const [docxTitulo, setDocxTitulo] = useState("Informe Operativo");
  const [docxSubtitulo, setDocxSubtitulo] = useState(TEXTO_FIJO.subtitulo);
  const [recomendaciones, setRecomendaciones] = useState("");
  const [loadingIA, setLoadingIA] = useState(false);

  // ── Preview ──
  const [dataPrev, setDataPrev] = useState<ReporteGeneralData | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);

  // ── PDF modal ──
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfFileName, setPdfFileName] = useState("Informe.pdf");

  // ── Informe IA por correo ──
  const [showInformeIAEmailModal, setShowInformeIAEmailModal] = useState(false);

  const [
    contenidoAdicionalInforme,
    setContenidoAdicionalInforme,
  ] = useState<ContenidoAdicionalInforme>({
    introduccion: "",
    observaciones: "",
    conclusion: "",
  });

  const [informeIAGenerado, setInformeIAGenerado] =
    useState<InformeEmailGenerado | null>(null);

  const [generandoInformeIAEmail, setGenerandoInformeIAEmail] = useState(false);
  const [enviandoInformeIAEmail, setEnviandoInformeIAEmail] = useState(false);

  // ── Historial ──
  const [historialReportes, setHistorialReportes] = useState<HistorialReporteRow[]>([]);
  const [loadingHistorial, setLoadingHistorial] = useState(false);
  const [historialVisible, setHistorialVisible] = useState(true);
  const [busquedaHistorial, setBusquedaHistorial] = useState("");
  const [mostrarInactivas, setMostrarInactivas] = useState(false);
  const [filtroFecha, setFiltroFecha] = useState<[Dayjs | null, Dayjs | null] | null>(null);

  // ── Derived ──
  const empresaNombre = useMemo(
    () => empresas.find((e) => e.id_empresa === Number(empresaFiltro))?.nombre || TEXTO_FIJO.paraDefault,
    [empresas, empresaFiltro]
  );

  const periodoTexto = useMemo(() => {
    if (!selectedYear || !selectedMonth) return "";
    return `${MONTHS_NAMES[Number(selectedMonth) - 1]} ${selectedYear}`;
  }, [selectedYear, selectedMonth]);

  const canGenerate = !!empresaFiltro && !!selectedYear && !!selectedMonth;

  // ── Export hook ──
  const {
    exportStatus,
    exportDOCX,
    exportDOCXIABeta,
    generarDOCXIABetaBlob,
  } = useExportReportes({
    empresaFiltro,
    selectedYear,
    selectedMonth,
    periodoTexto,
    empresaNombre,
    docxTitulo,
    docxSubtitulo,
    recomendaciones,
    previewRef,
    obtenerDatosReporteGeneral,
    onDataLoaded: setDataPrev,
  });

  // Convierte un Blob a base64 para enviarlo al backend como adjunto.
  // El backend lo transforma nuevamente a Buffer para mandarlo por correo.
  const blobToBase64 = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onloadend = () => {
        const result = reader.result as string;

        // Formato recibido: data:application/pdf;base64,XXXX
        // Solo enviamos la parte base64.
        resolve(result.split(",")[1]);
      };

      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });

  const cargarHistorialReportes = useCallback(async () => {
    try {
      setLoadingHistorial(true);

      const { data } = await http.get("/reportes-upload/history", {
        params: {
          empresaId: empresaFiltro || undefined,
        },
      });

      setHistorialReportes(data?.items ?? []);
    } catch (error) {
      console.error(error);
      message.error("No se pudo cargar el historial de reportes");
    } finally {
      setLoadingHistorial(false);
    }
  }, [empresaFiltro]);

  // ── Generar recomendaciones IA ──
  const generarInformeIA = async () => {

    if (!canGenerate) {
      message.warning("Selecciona empresa, año y mes");
      return;
    }

    try {

      setLoadingIA(true);

      const { data } = await http.get(
        `/ia-reportes/informe-operativo/${empresaFiltro}/${selectedYear}/${selectedMonth}`
      );

      const ia = data.data;

      const texto = [
        "RESUMEN EJECUTIVO",
        ia.resumen_ejecutivo,
        "",
        "ANÁLISIS OPERATIVO",
        ia.analisis_operativo,
        "",
        "HALLAZGOS",
        ...ia.hallazgos.map((x: string) => `• ${x}`),
        "",
        "RIESGOS DETECTADOS",
        ...ia.riesgos.map((x: string) => `• ${x}`),
        "",
        "RECOMENDACIONES",
        ...ia.recomendaciones.map(
          (r: any) => `• [${r.prioridad}] ${r.texto}`
        ),
        "",
        "PLAN DE ACCIÓN 30-60-90 DÍAS",
        "",
        "30 días:",
        ...ia.plan_30_60_90.d30.map((x: string) => `• ${x}`),
        "",
        "60 días:",
        ...ia.plan_30_60_90.d60.map((x: string) => `• ${x}`),
        "",
        "90 días:",
        ...ia.plan_30_60_90.d90.map((x: string) => `• ${x}`),
        "",
        "KPIs SUGERIDOS",
        ...ia.kpis_sugeridos.map((x: any) => {
          if (typeof x === "string") return `• ${x}`;
          if (typeof x === "object") {
            const nombre = x.nombre ?? x.kpi ?? "Indicador";
            const valor = x.valor ?? "";
            return `• ${nombre}: ${valor}`;
          }
          return `• ${x}`;
        })
      ].join("\n");

      setRecomendaciones(texto);

      if (data.cached) {
        message.success("Informe IA obtenido desde cache");
      } else {
        message.success("Informe IA generado");
      }

    } catch (error) {

      console.error(error);
      message.error("Error generando informe IA");

    } finally {

      setLoadingIA(false);

    }

  };

  // ── Handlers ──
  const handleEmpresaChange = (id: string) => {
    setEmpresaFiltro(id);
    setSelectedYear("");
    setSelectedMonth("");
  };

  const [cargandoPreview, setCargandoPreview] = useState(false);

  const previsualizarDatos = async () => {
    if (!canGenerate) {
      message.warning("Selecciona empresa, año y mes");
      return;
    }

    try {
      setCargandoPreview(true);
      setShowPreview(true);

      const data = await obtenerDatosReporteGeneral(empresaFiltro, selectedYear, selectedMonth);
      setDataPrev(data);
    } catch (error) {
      console.error("Error cargando la vista previa:", error);
      message.error("No se pudieron cargar los datos de la vista previa.");
      setShowPreview(false);
    } finally {
      setCargandoPreview(false);
    }
  };

  // Si cambia la empresa o el período, la vista previa anterior ya no corresponde
  useEffect(() => {
    setShowPreview(false);
  }, [empresaFiltro, selectedYear, selectedMonth]);

  const abrirPDF = async () => {
    if (!canGenerate) {
      message.warning("Selecciona empresa, año y mes");
      return;
    }

    try {
      setGenerandoInformeIAEmail(true);

      if (pdfUrl) {
        URL.revokeObjectURL(pdfUrl);
        setPdfUrl(null);
      }

      /*
        1. Genera el mismo Word IA usado para enviar por correo.
        2. Lo convierte a base64.
        3. Pide al backend convertirlo a PDF temporal.
        4. Abre ese PDF en el modal.
      */
      const { blob, fileName } = await generarDOCXIABetaBlob();

      const fileBase64 = await blobToBase64(blob);

      const { data } = await http.post("/reportes-upload/preview-docx-pdf", {
        fileName,
        fileBase64,
      });

      if (!data?.fileBase64) {
        throw new Error("El backend no devolvió el PDF de previsualización.");
      }

      const pdfBytes = Uint8Array.from(atob(data.fileBase64), (char) =>
        char.charCodeAt(0)
      );

      const pdfBlob = new Blob([pdfBytes], {
        type: "application/pdf",
      });

      const nextPdfUrl = URL.createObjectURL(pdfBlob);

      setPdfUrl(nextPdfUrl);
      setPdfFileName(data.fileName || fileName.replace(/\.docx$/i, ".pdf"));
      setPdfModalOpen(true);
    } catch (error: any) {
      console.error("Error generando PDF desde Word IA:", error);

      message.error(
        error?.response?.data?.message ||
        error?.message ||
        "No se pudo generar la vista previa PDF del informe IA."
      );
    } finally {
      setGenerandoInformeIAEmail(false);
    }
  };

  /* ── Historial: ver un Word guardado como PDF (se convierte al abrir) ── */
  const [convirtiendoReporteId, setConvirtiendoReporteId] = useState<number | null>(null);

  const verReporteHistorialPdf = async (item: HistorialReporteRow) => {
    try {
      setConvirtiendoReporteId(item.id);

      const { data } = await http.get(`/reportes-upload/${item.id}/pdf`, {
        responseType: "blob",
      });

      if (pdfUrl) {
        URL.revokeObjectURL(pdfUrl);
      }

      setPdfUrl(URL.createObjectURL(new Blob([data], { type: "application/pdf" })));
      setPdfFileName(item.nombreArchivo.replace(/\.docx$/i, ".pdf"));
      setPdfModalOpen(true);
    } catch (error: any) {
      console.error("Error convirtiendo reporte a PDF:", error);

      // Con responseType blob, el mensaje del backend viene como Blob
      let texto = "No se pudo abrir el reporte como PDF.";
      try {
        const cuerpo = error?.response?.data;
        if (cuerpo instanceof Blob) {
          const json = JSON.parse(await cuerpo.text());
          if (json?.message) texto = json.message;
        }
      } catch {
        /* se mantiene el mensaje genérico */
      }
      message.error(texto);
    } finally {
      setConvirtiendoReporteId(null);
    }
  };

  /* Versiones: el historial viene del más reciente al más antiguo */
  const versionesHistorial = useMemo(() => {
    const vistos = new Map<string, number>();
    const info = new Map<number, { ultima: boolean; total: number }>();

    for (const item of historialReportes) {
      const clave = `${item.empresaId ?? item.empresaNombre}|${item.periodo}|${item.tipo}`;
      vistos.set(clave, (vistos.get(clave) ?? 0) + 1);
    }

    const primeros = new Set<string>();
    for (const item of historialReportes) {
      const clave = `${item.empresaId ?? item.empresaNombre}|${item.periodo}|${item.tipo}`;
      info.set(item.id, { ultima: !primeros.has(clave), total: vistos.get(clave) ?? 1 });
      primeros.add(clave);
    }

    return info;
  }, [historialReportes]);

  /* Historial filtrado por rango de fechas y por nombre de empresa */
  const historialFiltrado = useMemo(() => {
    const desde = filtroFecha?.[0] ?? null;
    const hasta = filtroFecha?.[1] ?? null;
    const texto = busquedaHistorial.trim().toLowerCase();

    return historialReportes.filter((item) => {
      const fecha = dayjs(item.createdAt);
      if (desde && fecha.isBefore(desde.startOf("day"))) return false;
      if (hasta && fecha.isAfter(hasta.endOf("day"))) return false;
      if (texto && !(item.empresaNombre || "").toLowerCase().includes(texto)) return false;
      return true;
    });
  }, [historialReportes, filtroFecha, busquedaHistorial]);

  /* Agrupado por empresa; el historial ya viene del más reciente al más antiguo,
     así que el primer registro de cada grupo es el último generado */
  /* `empresas` (GET /empresas) trae solo las activas: lo que no esté ahí es inactiva.
   Si el reporte no tiene empresaId, se compara por nombre. */
  const gruposHistorial = useMemo(() => {
    const idsActivas = new Set(empresas.map((e) => e.id_empresa));
    const nombresActivas = new Set(empresas.map((e) => e.nombre.trim().toLowerCase()));
    const empresasCargadas = empresas.length > 0;

    const grupos = new Map<
      string,
      { clave: string; nombre: string; activa: boolean; items: HistorialReporteRow[] }
    >();
    for (const item of historialFiltrado) {
      const clave = String(item.empresaId ?? item.empresaNombre ?? "sin-empresa");
      if (!grupos.has(clave)) {
        const activa =
          !empresasCargadas ||
          (item.empresaId != null
            ? idsActivas.has(item.empresaId)
            : nombresActivas.has((item.empresaNombre || "").trim().toLowerCase()));
        grupos.set(clave, { clave, nombre: item.empresaNombre || "Sin empresa", activa, items: [] });
      }
      grupos.get(clave)!.items.push(item);
    }
    return Array.from(grupos.values()).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  }, [historialFiltrado, empresas]);

  const gruposInactivos = useMemo(
    () => gruposHistorial.filter((g) => !g.activa).length,
    [gruposHistorial]
  );

  const historialPorEmpresa = useMemo(
    () => (mostrarInactivas ? gruposHistorial : gruposHistorial.filter((g) => g.activa)),
    [gruposHistorial, mostrarInactivas]
  );

  const registrosVisibles = useMemo(
    () => historialPorEmpresa.reduce((acc, g) => acc + g.items.length, 0),
    [historialPorEmpresa]
  );

  const etiquetaTipoReporte = (tipo: string) => {
    switch (tipo) {
      case "DOCX": return "Word";
      case "DOCX_IA": return "Word IA";
      case "PDF": return "PDF";
      default: return tipo;
    }
  };

  const closePdfModal = () => {
    if (pdfUrl) {
      URL.revokeObjectURL(pdfUrl);
    }

    setPdfUrl(null);
    setPdfFileName("Informe.pdf");
    setPdfModalOpen(false);
  };

  useEffect(() => {
    void cargarHistorialReportes();
  }, [cargarHistorialReportes]);

  const generarInformeIADocxEmail = async (
    contenido?: ContenidoAdicionalInforme
  ): Promise<InformeEmailGenerado | null> => {
    if (!canGenerate) {
      message.warning("Selecciona empresa, año y mes");
      return null;
    }

    try {
      setGenerandoInformeIAEmail(true);

      // 1. Genera el Word IA original.
      const { blob, fileName } = await generarDOCXIABetaBlob({
        contenidoAdicional: contenido,
      });

      // 2. Convierte el DOCX original a base64 para enviarlo por correo.
      const fileBase64 = await blobToBase64(blob);

      // 3. URL local del DOCX original para descargarlo desde el modal.
      const downloadUrl = URL.createObjectURL(blob);

      let previewUrl: string | undefined;
      let previewFileName: string | undefined;
      let previewMimeType: string | undefined;

      // 4. Pedimos al backend una vista previa PDF temporal.
      try {
        const { data } = await http.post("/reportes-upload/preview-docx-pdf", {
          fileName,
          fileBase64,
        });

        if (data?.fileBase64) {
          const pdfBytes = Uint8Array.from(atob(data.fileBase64), (char) =>
            char.charCodeAt(0)
          );

          const pdfBlob = new Blob([pdfBytes], {
            type: "application/pdf",
          });

          previewUrl = URL.createObjectURL(pdfBlob);
          previewFileName = data.fileName;
          previewMimeType = data.mimeType;
        }
      } catch (previewError) {
        console.warn("No se pudo generar la vista previa PDF:", previewError);

        message.warning(
          "El informe IA fue generado, pero no se pudo crear la vista previa PDF. Puedes descargar el Word para revisarlo."
        );
      }

      return {
        nombreArchivo: fileName,
        mimeType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        fileBase64,

        // PDF para iframe.
        previewUrl,
        previewFileName,
        previewMimeType,

        // DOCX original para descarga.
        downloadUrl,
      };
    } catch (error: any) {
      console.error("Error generando informe IA para correo:", error);

      message.error(
        error?.message || "No se pudo generar el informe IA para correo."
      );

      return null;
    } finally {
      setGenerandoInformeIAEmail(false);
    }
  };

  const liberarUrlsInforme = (
    informe?: InformeEmailGenerado | null
  ) => {
    if (informe?.previewUrl) {
      URL.revokeObjectURL(informe.previewUrl);
    }

    if (informe?.downloadUrl) {
      URL.revokeObjectURL(informe.downloadUrl);
    }
  };

  const handleRegenerarInformeIA = async (
    contenido: ContenidoAdicionalInforme
  ) => {
    const informeActualizado =
      await generarInformeIADocxEmail(contenido);

    if (!informeActualizado) {
      throw new Error(
        "No fue posible regenerar el Word y su vista previa."
      );
    }

    liberarUrlsInforme(informeIAGenerado);

    setContenidoAdicionalInforme(contenido);
    setInformeIAGenerado(informeActualizado);

    message.success(
      "El Word y la vista previa PDF fueron actualizados."
    );
  };

  const handleAbrirEnvioInformeIA = async () => {
    const informe = await generarInformeIADocxEmail(
      contenidoAdicionalInforme
    );

    if (!informe) return;

    liberarUrlsInforme(informeIAGenerado);

    setInformeIAGenerado(informe);
    setShowInformeIAEmailModal(true);
  };

  const handleEnviarInformeIACorreo = async ({
    destinatarios,
    cc,
    asunto,
    mensaje: mensajeCorreo,
    reporte,
  }: {
    destinatarios: string[];
    cc: string[];
    asunto: string;
    mensaje: string;
    reporte: InformeEmailGenerado;
  }) => {
    try {
      setEnviandoInformeIAEmail(true);

      const { data } = await http.post("/reportes-upload/enviar-informe-resumen", {
        destinatarios,
        cc,
        asunto,
        mensaje: mensajeCorreo,
        fileName: reporte.nombreArchivo,
        mimeType: reporte.mimeType,
        fileBase64: reporte.fileBase64,
        empresaId: Number(empresaFiltro),
        empresa: empresaNombre,
        periodo: periodoTexto,
        tipo: "INFORME_IA",
      });

      setShowInformeIAEmailModal(false);

      if (reporte.previewUrl) {
        URL.revokeObjectURL(reporte.previewUrl);
      }

      if (reporte.downloadUrl) {
        URL.revokeObjectURL(reporte.downloadUrl);
      }

      setInformeIAGenerado(null);

      message.success(data?.message || "Informe IA enviado correctamente.");

      void cargarHistorialReportes();
    } catch (error: any) {
      console.error("Error enviando informe IA:", error);

      message.error(
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message ||
        "No se pudo enviar el informe IA por correo."
      );
    } finally {
      setEnviandoInformeIAEmail(false);
    }
  };

  // ── Render ──
  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-blue-50 via-slate-50 to-white">

      <main className="flex-1 p-6 max-w-[1600px] mx-auto w-full">

        {/* ── Hero ── */}
        <motion.div
          initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
          className="rounded-2xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white px-6 py-5 shadow-lg mb-6"
        >
          <div className="flex items-start gap-4">
            <div className="text-4xl"><FileExcelOutlined /></div>
            <div>
              <h1 className="text-2xl font-extrabold">Reportes Operativos</h1>
              <p className="opacity-90">Selecciona empresa, año y mes para generar tu informe en Word, Excel y PDF.</p>
              {canGenerate && (
                <div className="mt-2 text-sm flex items-center gap-2 opacity-95">
                  <CheckCircleOutlined />
                  {empresaNombre} · {periodoTexto}
                </div>
              )}
            </div>
          </div>
        </motion.div>

        {globalError && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-lg mb-6">{globalError}</div>
        )}

        {/* ── Wizard ── */}
        {!esCliente && (
          <WizardSelector
            empresas={empresas}
            empresaFiltro={empresaFiltro}
            selectedYear={selectedYear}
            selectedMonth={selectedMonth}
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            onEmpresaChange={handleEmpresaChange}
            onYearChange={(y) => { setSelectedYear(y); setSelectedMonth(""); }}
            onMonthChange={setSelectedMonth}
            acciones={
              <>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    onClick={previsualizarDatos}
                    disabled={!canGenerate || exportStatus.exporting || cargandoPreview}
                    className="bg-slate-600 hover:bg-slate-700 text-white font-semibold py-2.5 px-5 rounded-xl shadow-sm transition-all disabled:opacity-50"
                  >
                    {cargandoPreview ? (
                      <><LoadingOutlined className="animate-spin mr-2" />Cargando vista previa…</>
                    ) : (
                      <><EyeOutlined className="mr-2" /> Previsualizar Datos</>
                    )}
                  </button>
                  <span className="hidden h-8 w-px bg-slate-200 md:block" />
                  <button
                    onClick={async () => {
                      await exportDOCX();
                      void cargarHistorialReportes();
                    }}
                    disabled={!canGenerate || exportStatus.exporting}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2.5 px-5 rounded-xl shadow-sm transition-all disabled:opacity-50"
                  >
                    {exportStatus.exporting
                      ? <><LoadingOutlined className="animate-spin mr-2" />Generando…</>
                      : <><DownloadOutlined className="mr-2" />Descargar Word (DOCX)</>}
                  </button>

                  <button
                    onClick={async () => {
                      try {
                        await exportDOCXIABeta();
                      } catch {
                        /* el error ya queda en exportStatus.error */
                      }
                      void cargarHistorialReportes();
                    }}
                    disabled={!canGenerate || exportStatus.exporting}
                    className="bg-fuchsia-600 hover:bg-fuchsia-700 text-white font-semibold py-2.5 px-5 rounded-xl shadow-sm transition-all disabled:opacity-50"
                  >
                    <RobotOutlined className="mr-2" /> Descargar Word IA
                  </button>
                  <button
                    onClick={abrirPDF}
                    disabled={!canGenerate || exportStatus.exporting || generandoInformeIAEmail}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2.5 px-5 rounded-xl shadow-sm transition-all disabled:opacity-50"
                  >
                    {generandoInformeIAEmail ? (
                      <>
                        <LoadingOutlined className="animate-spin mr-2" />
                        Generando PDF…
                      </>
                    ) : (
                      <>
                        <EyeOutlined className="mr-2" />
                        Ver PDF
                      </>
                    )}
                  </button>
                  <button
                    onClick={handleAbrirEnvioInformeIA}
                    disabled={
                      !canGenerate ||
                      exportStatus.exporting ||
                      generandoInformeIAEmail ||
                      enviandoInformeIAEmail
                    }
                    className="bg-cyan-600 hover:bg-cyan-700 text-white font-semibold py-2.5 px-5 rounded-xl shadow-sm transition-all disabled:opacity-50"
                  >
                    {generandoInformeIAEmail ? (
                      <>
                        <LoadingOutlined className="animate-spin mr-2" />
                        Generando informe…
                      </>
                    ) : (
                      <>
                        <MailOutlined className="mr-2" />
                        Enviar informe
                      </>
                    )}
                  </button>
                </div>

                {exportStatus.error && (
                  <div className="mt-3 bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-lg">
                    {exportStatus.error}
                  </div>
                )}
              </>
            }
          />)}


        {/* ── Preview ── */}
        {showPreview && (cargandoPreview || dataPrev) && (
          <motion.div
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
            className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 mb-8"
          >
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
                <BarChartOutlined /> Vista Previa del Reporte
              </h3>
              {!cargandoPreview && (
                <button
                  type="button"
                  onClick={() => setShowPreview(false)}
                  className="text-sm text-slate-500 hover:text-slate-800"
                >
                  Cerrar
                </button>
              )}
            </div>

            {cargandoPreview ? (
              <div className="space-y-6">
                <p className="text-sm text-slate-500 flex items-center gap-2">
                  <LoadingOutlined className="animate-spin" />
                  Cargando tickets, visitas, mantenciones e inventario del período…
                </p>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Skeleton.Button key={i} active block style={{ height: 72 }} />
                  ))}
                </div>
                <Skeleton active paragraph={{ rows: 4 }} />
                <Skeleton active paragraph={{ rows: 6 }} />
              </div>
            ) : (
              dataPrev && (
                <VistaPreviaInforme
                  data={dataPrev}
                  empresaNombre={empresaNombre}
                  periodoTexto={periodoTexto}
                  recomendaciones={recomendaciones}
                />
              )
            )}
          </motion.div>
        )}

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8 mt-6"
        >
          {/* ── Header con toggle ── */}
          <div className="flex items-center justify-between mb-6">
            <h3 className="font-bold text-slate-800 text-xl">
              Historial de reportes
            </h3>
            <button
              onClick={() => setHistorialVisible((v) => !v)}
              className="text-sm text-slate-500 hover:text-slate-700 flex items-center gap-1"
            >
              {historialVisible ? <EyeOutlined /> : <EyeInvisibleOutlined />}
              {historialVisible ? "Ocultar" : "Mostrar"}
            </button>
          </div>

          {historialVisible && (
            <>
              {/* ── Filtros ── */}
              <div className="flex flex-wrap items-end gap-4 mb-5">
                <div className="w-full sm:w-auto">
                  <label className="block text-xs text-slate-500 mb-1">Empresa</label>
                  <Input
                    allowClear
                    prefix={<SearchOutlined className="text-slate-400" />}
                    placeholder="Buscar empresa…"
                    value={busquedaHistorial}
                    onChange={(e) => setBusquedaHistorial(e.target.value)}
                    className="w-full sm:w-[260px]"
                  />
                </div>

                <div className="w-full sm:w-auto">
                  <label className="block text-xs text-slate-500 mb-1">
                    Rango de fechas
                  </label>

                  <RangePicker
                    value={filtroFecha}
                    onChange={(dates) => {
                      setFiltroFecha(dates as [Dayjs | null, Dayjs | null] | null);
                    }}
                    presets={DATE_RANGE_PRESETS}
                    format="DD-MM-YYYY"
                    placeholder={["Desde", "Hasta"]}
                    allowClear
                    className="w-full sm:w-[320px]"
                  />
                </div>

                {(filtroFecha || busquedaHistorial) && (
                  <button
                    onClick={() => {
                      setFiltroFecha(null);
                      setBusquedaHistorial("");
                    }}
                    className="text-sm text-red-500 hover:text-red-700 py-2"
                    type="button"
                  >
                    Limpiar filtros
                  </button>
                )}
                {gruposInactivos > 0 && (
                  <Checkbox
                    checked={mostrarInactivas}
                    onChange={(e) => setMostrarInactivas(e.target.checked)}
                    className="py-2 text-sm text-slate-600"
                  >
                    Mostrar empresas inactivas ({gruposInactivos})
                  </Checkbox>
                )}
                <span className="text-xs text-slate-400 py-2">
                  {historialPorEmpresa.length} empresa{historialPorEmpresa.length !== 1 ? "s" : ""} ·{" "}
                  {registrosVisibles} registro{registrosVisibles !== 1 ? "s" : ""}
                </span>
              </div>

              {/* ── Historial agrupado por empresa ── */}
              {loadingHistorial ? (
                <div className="text-slate-500">Cargando historial...</div>
              ) : historialReportes.length === 0 ? (
                <div className="text-slate-500">No hay reportes generados todavía.</div>
              ) : historialPorEmpresa.length === 0 ? (
                <div className="text-slate-500">Ningún reporte coincide con los filtros.</div>
              ) : (
                <Collapse
                  key={`${empresaFiltro}|${historialPorEmpresa.length === 1 ? historialPorEmpresa[0].clave : ""}`}
                  defaultActiveKey={historialPorEmpresa.length === 1 ? [historialPorEmpresa[0].clave] : []}
                  className="bg-white"
                  items={historialPorEmpresa.map((grupo) => ({
                    key: grupo.clave,
                    label: (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={`flex items-center gap-2 font-semibold ${grupo.activa ? "text-slate-800" : "text-slate-400"}`}>
                          {grupo.nombre}
                          {!grupo.activa && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                              Inactiva
                            </span>
                          )}
                        </span>
                        <span className="flex items-center gap-3 text-xs text-slate-500">
                          <span>
                            Último:{" "}
                            {new Date(grupo.items[0].createdAt).toLocaleDateString("es-CL")}
                          </span>
                          <span className="rounded-full bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700">
                            {grupo.items.length} reporte{grupo.items.length !== 1 ? "s" : ""}
                          </span>
                        </span>
                      </div>
                    ),
                    children: (
                      <div className="overflow-x-auto">
                        <table className="min-w-full border-collapse">
                          <thead>
                            <tr className="bg-slate-50 text-slate-600 text-sm">
                              <th className="text-left px-4 py-2.5">Fecha</th>
                              <th className="text-left px-4 py-2.5">Período</th>
                              <th className="text-left px-4 py-2.5">Tipo</th>
                              <th className="text-left px-4 py-2.5">Archivo</th>
                              <th className="text-left px-4 py-2.5">Generado por</th>
                              <th className="text-left px-4 py-2.5">Estado</th>
                            </tr>
                          </thead>
                          <tbody>
                            {grupo.items.map((item) => (
                              <tr key={item.id} className="border-t border-slate-200 text-sm">
                                <td className="px-4 py-3 whitespace-nowrap">
                                  {new Date(item.createdAt).toLocaleString("es-CL", {
                                    hour12: false,
                                  })}
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap">{item.periodo}</td>
                                <td className="px-4 py-3">
                                  <div className="flex flex-col gap-1">
                                    <span className="font-medium text-slate-800">
                                      {etiquetaTipoReporte(item.tipo)}
                                    </span>
                                    {(versionesHistorial.get(item.id)?.total ?? 1) > 1 && (
                                      <span
                                        className={
                                          versionesHistorial.get(item.id)?.ultima
                                            ? "inline-flex w-fit rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700"
                                            : "inline-flex w-fit rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500"
                                        }
                                      >
                                        {versionesHistorial.get(item.id)?.ultima ? "Última versión" : "Versión anterior"}
                                      </span>
                                    )}
                                  </div>
                                </td>

                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-3">
                                    <span className={item.urlArchivo ? "text-slate-800" : "text-slate-500"}>
                                      {item.nombreArchivo}
                                    </span>

                                    {item.urlArchivo ? (
                                      item.tipo === "PDF" ? (
                                        <a
                                          href={item.urlArchivo}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="inline-flex items-center rounded-lg bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-700 hover:bg-emerald-100"
                                        >
                                          Ver PDF
                                        </a>
                                      ) : (
                                        <>
                                          {item.nombreArchivo.toLowerCase().endsWith(".docx") && (
                                            <button
                                              type="button"
                                              onClick={() => void verReporteHistorialPdf(item)}
                                              disabled={convirtiendoReporteId !== null}
                                              className="inline-flex items-center rounded-lg bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                                            >
                                              {convirtiendoReporteId === item.id ? (
                                                <><LoadingOutlined className="animate-spin mr-1" />Convirtiendo…</>
                                              ) : (
                                                "Ver PDF"
                                              )}
                                            </button>
                                          )}
                                          <a
                                            href={item.urlArchivo}
                                            download={item.nombreArchivo}
                                            className="inline-flex items-center rounded-lg bg-indigo-50 px-3 py-1.5 text-sm font-medium text-indigo-700 hover:bg-indigo-100"
                                          >
                                            Descargar {etiquetaTipoReporte(item.tipo)}
                                          </a>
                                        </>
                                      )
                                    ) : (
                                      <span className="inline-flex items-center rounded-lg bg-slate-100 px-3 py-1.5 text-sm text-slate-500">
                                        Sin enlace
                                      </span>
                                    )}
                                  </div>
                                </td>

                                <td className="px-4 py-3">{item.generadoPor || "—"}</td>
                                <td className="px-4 py-3">
                                  {item.estado === "SIN_SHAREPOINT" ? (
                                    <span
                                      title="Guardado en la intranet, pero no se pudo subir a SharePoint"
                                      className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700"
                                    >
                                      Sin SharePoint
                                    </span>
                                  ) : (
                                    item.estado
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ),
                  }))}
                />
              )}
            </>
          )}
        </motion.div>

        {/* ── Canvas ocultos para charts DOCX ── */}
        <div style={{ position: "fixed", left: -10000, top: -10000, opacity: 0, pointerEvents: "none", zIndex: -1 }}>

          <canvas id="chart-mantxfecha-docx" width={800} height={400} />
          <canvas id="chart-solicitudes-pie-docx" width={800} height={400} />
          <canvas id="chart-mantenimientos-docx" width={800} height={400} />
          <canvas id="chart-topusuarios-docx" width={800} height={400} />
          <canvas id="chart-equiposmarca-docx" width={800} height={400} />
          <canvas id="chart-mantxusuario-docx" width={800} height={400} />
          <canvas id="chart-distribucion-docx" width={800} height={400} />
          <canvas id="chart-tendencias-docx" width={800} height={400} />

          <canvas id="chart-wordbeta-mant-fecha" width={800} height={400} />
          <canvas id="chart-wordbeta-distribucion-servicios" width={800} height={400} />
          <canvas id="chart-wordbeta-solicitudes-programadas" width={800} height={400} />
          <canvas id="chart-teamviewer-minutos-mes-docx" width={800} height={400} />
          <canvas id="chart-wordbeta-actividades-mantenimiento" width={800} height={400} />
          <canvas id="chart-wordbeta-tickets-categoria" width={800} height={400} />
          <canvas id="chart-topsolicitantes-tickets-docx" width={800} height={400} />
          <canvas id="chart-dashboard-tickets-mes-docx" width={800} height={400} />
          <canvas id="chart-dashboard-horas-mes-docx" width={800} height={400} />
          <canvas id="chart-teamviewer-minutos-mes-docx" width={800} height={400} />
          <canvas id="chart-wordbeta-top-solicitantes-tickets" width={800} height={400} />
          <canvas id="chart-wordbeta-top-usuarios" width={800} height={400} />
          <canvas id="chart-wordbeta-visitas-tecnico" width={800} height={400} />
          <canvas id="chart-wordbeta-visitas-tipo" width={800} height={400} />
          <canvas id="chart-wordbeta-mant-status" width={800} height={400} />
          <canvas id="chart-wordbeta-mant-tecnico" width={800} height={400} />
          <canvas id="chart-wordbeta-inventario-marca" width={800} height={400} />

        </div>

        {/* ── Contenedor oculto PDF ── */}
        <div
          ref={previewRef}
          id="pdf-preview-root"
          style={{
            position: "fixed",
            left: -10000,
            top: -10000,
            opacity: 0,
            pointerEvents: "none",
            zIndex: -1,
          }}
        >
          {dataPrev && (
            <ReporteExportView
              data={dataPrev}
              empresaNombre={empresaNombre}
              periodoTexto={periodoTexto}
              recomendaciones={recomendaciones}
              showDetails
            />
          )}
        </div>

        {/* ── Panel edición portada ── */}
        {!esCliente && (
          <motion.div
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}
            className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8 mt-6"
          >
            <h3 className="font-bold text-slate-800 mb-6 text-xl flex items-center justify-center">
              <BuildOutlined className="mr-3 text-slate-600" /> Portada y recomendaciones
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm text-slate-600 mb-2">Título</label>
                <input className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500" value={docxTitulo} onChange={(e) => setDocxTitulo(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm text-slate-600 mb-2">Subtítulo</label>
                <input className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500" value={docxSubtitulo} onChange={(e) => setDocxSubtitulo(e.target.value)} />
              </div>
            </div>
            <div className="mt-4">
              <label className="block text-sm text-slate-600 mb-2">Recomendaciones</label>
              <Input.TextArea rows={5} value={recomendaciones} onChange={(e) => setRecomendaciones(e.target.value)} placeholder="Agrega recomendaciones del periodo..." />
              <br /><br />
              <button
                onClick={generarInformeIA}
                disabled={loadingIA || !canGenerate}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-4 rounded-lg shadow flex items-center gap-2 disabled:opacity-50"
              >
                {loadingIA
                  ? <><LoadingOutlined className="animate-spin" />Generando informe…</>
                  : <><RobotOutlined /> Generar recomendaciones con IA</>}
              </button>
            </div>
          </motion.div>
        )}

      </main>

      {/* ── Modales ── */}
      {pdfModalOpen && (
        <PdfModal
          pdfUrl={pdfUrl}
          fileName={pdfFileName}
          onClose={closePdfModal}
        />
      )}

      <ReportePreviewEmailModal
        show={showInformeIAEmailModal}
        reporte={informeIAGenerado}
        loading={enviandoInformeIAEmail}
        regenerandoDocumento={
          generandoInformeIAEmail
        }
        contenidoInicial={
          contenidoAdicionalInforme
        }
        onRegenerarDocumento={
          handleRegenerarInformeIA
        }
        onClose={() => {
          setShowInformeIAEmailModal(false);

          liberarUrlsInforme(
            informeIAGenerado
          );

          setInformeIAGenerado(null);
        }}
        onEnviarCorreo={
          handleEnviarInformeIACorreo
        }
      />

      {/* ── Loading overlay ── */}
      {exportStatus.exporting && (
        <div className="fixed inset-0 z-[90] pointer-events-none">
          <div className="absolute inset-0 bg-black/10" />
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="bg-white/90 backdrop-blur px-4 py-2 rounded-xl shadow border border-slate-200 text-slate-700 flex items-center gap-2">
              <LoadingOutlined className="animate-spin" /> Generando…
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ReportesPage;