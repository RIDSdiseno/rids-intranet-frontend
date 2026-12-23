// src/host/EntregasPage.tsx
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Building2,
  CalendarDays,
  FileText,
  Image as ImageIcon,
  Loader2,
  Package,
  PenLine,
  RefreshCw,
  Truck,
  UserRound,
} from "lucide-react";
import { DatePicker, Pagination } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { api } from "../api/api";

type EvidenciaEntrega = {
  id: number;
  tipo: string;
  url: string;
  formato?: string | null;
  creadoEn?: string | null;
};

type EntregaIntranet = {
  id_entrega: number;
  empresaNombre: string;
  receptorNombre: string;
  fecha: string;
  origen: string | null;
  tipo: string | null;
  tecnico: { id_tecnico: number; nombre: string; email?: string | null } | null;
  evidencias: EvidenciaEntrega[];
};

type EntregasResponse = {
  entregas: EntregaIntranet[];
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
};

type FiltrosResponse = {
  empresas: string[];
  tecnicos: { id_tecnico: number; nombre: string }[];
};

/* Filas por página: elegible por el usuario (el backend acepta hasta 100) */
const OPCIONES_POR_PAGINA = [15, 30, 50, 100];

const { RangePicker } = DatePicker;

/* Rangos rápidos que aparecen dentro del calendario (la semana parte el lunes) */
const inicioSemana = (d: Dayjs) => d.subtract((d.day() + 6) % 7, "day").startOf("day");
const RANGOS_RAPIDOS: { label: string; value: [Dayjs, Dayjs] }[] = [
  { label: "Hoy", value: [dayjs().startOf("day"), dayjs().endOf("day")] },
  { label: "Ayer", value: [dayjs().subtract(1, "day").startOf("day"), dayjs().subtract(1, "day").endOf("day")] },
  { label: "Esta semana", value: [inicioSemana(dayjs()), dayjs().endOf("day")] },
  {
    label: "Semana anterior",
    value: [inicioSemana(dayjs()).subtract(7, "day"), inicioSemana(dayjs()).subtract(1, "day").endOf("day")],
  },
  { label: "Este mes", value: [dayjs().startOf("month"), dayjs().endOf("month")] },
  {
    label: "Mes anterior",
    value: [dayjs().subtract(1, "month").startOf("month"), dayjs().subtract(1, "month").endOf("month")],
  },
  { label: "Este año", value: [dayjs().startOf("year"), dayjs().endOf("year")] },
];

function formatFechaHora(value?: string | null) {
  if (!value) return "Sin fecha";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Sin fecha";
  return new Intl.DateTimeFormat("es-CL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false, // 24 horas: 14:30 en vez de 2:30 p. m.
  }).format(date);
}

function OrigenBadge({ origen }: { origen: string | null }) {
  if (origen === "rids") {
    return (
      <span className="inline-flex items-center rounded-full border border-cyan-200 bg-cyan-50 px-2.5 py-1 text-xs font-bold text-cyan-700">
        RIDS
      </span>
    );
  }
  if (origen === "econnet") {
    return (
      <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700">
        econnet
      </span>
    );
  }
  return <span className="text-xs text-slate-400">—</span>;
}

function TipoBadge({ tipo }: { tipo: string | null }) {
  if (tipo === "entrega") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
        <Package size={13} /> Entrega
      </span>
    );
  }
  if (tipo === "retiro") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700">
        <Truck size={13} /> Retiro
      </span>
    );
  }
  return <span className="text-xs text-slate-400">—</span>;
}

function EvidenciaLink({ evidencia }: { evidencia: EvidenciaEntrega }) {
  const tipo = evidencia.tipo?.toLowerCase();
  const esPdf = tipo === "pdf";
  const esFirma = tipo === "firma";
  const label = esPdf ? "Ver PDF" : esFirma ? "Firma" : "Foto";
  const Icon = esPdf ? FileText : esFirma ? PenLine : ImageIcon;

  return (
    <a
      href={evidencia.url}
      target="_blank"
      rel="noreferrer"
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${esPdf
        ? "border-cyan-200 bg-cyan-600 text-white hover:bg-cyan-700"
        : "border-slate-200 bg-white text-slate-600 hover:border-cyan-300 hover:text-cyan-700"
        }`}
    >
      <Icon size={14} />
      {label}
    </a>
  );
}

export default function EntregasPage() {
  const [entregas, setEntregas] = useState<EntregaIntranet[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [empresas, setEmpresas] = useState<string[]>([]);
  const [tecnicos, setTecnicos] = useState<{ id_tecnico: number; nombre: string }[]>([]);

  const [empresa, setEmpresa] = useState("");
  const [tecnicoId, setTecnicoId] = useState("");
  const [origen, setOrigen] = useState("");
  const [tipo, setTipo] = useState("");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");

  useEffect(() => {
    api
      .get<FiltrosResponse>("/entregas/filtros")
      .then(({ data }) => {
        setEmpresas(Array.isArray(data?.empresas) ? data.empresas : []);
        setTecnicos(Array.isArray(data?.tecnicos) ? data.tecnicos : []);
      })
      .catch(() => {
        /* silencioso: los filtros son un extra, el listado igual funciona */
      });
  }, []);

  const cargarEntregas = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params: Record<string, string | number> = { page, limit: pageSize };
      if (empresa) params.empresa = empresa;
      if (tecnicoId) params.tecnicoId = tecnicoId;
      if (origen) params.origen = origen;
      if (tipo) params.tipo = tipo;
      if (desde) params.desde = desde;
      if (hasta) params.hasta = hasta;

      const { data } = await api.get<EntregasResponse>("/entregas", { params });
      setEntregas(Array.isArray(data?.entregas) ? data.entregas : []);
      setTotal(data?.total ?? 0);
    } catch (err: any) {
      const message =
        err?.response?.data?.message ??
        err?.response?.data?.error ??
        "No se pudieron cargar las entregas";
      setError(message);
      setEntregas([]);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, empresa, tecnicoId, origen, tipo, desde, hasta]);

  useEffect(() => {
    cargarEntregas();
  }, [cargarEntregas]);

  // Al cambiar cualquier filtro, se vuelve a la primera página.
  useEffect(() => {
    setPage(1);
  }, [pageSize, empresa, tecnicoId, origen, tipo, desde, hasta]);

  const hayFiltros = Boolean(empresa || tecnicoId || origen || tipo || desde || hasta);
  const limpiarFiltros = () => {
    setEmpresa("");
    setTecnicoId("");
    setOrigen("");
    setTipo("");
    setDesde("");
    setHasta("");
  };

  const rango = useMemo(() => {
    if (total === 0) return "0";
    const inicio = (page - 1) * pageSize + 1;
    const fin = (page - 1) * pageSize + entregas.length;
    return `${inicio}–${fin} de ${total}`;
  }, [page, pageSize, entregas.length, total]);

  return (
    <div className="pagina-fondo-completo relative overflow-hidden bg-gradient-to-b from-white via-white to-cyan-50">
      {/* Fondo decorativo (mismo de Visitas, Mantenciones, Tickets, Home y Clientes externos) */}
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute inset-0 [background:radial-gradient(circle_at_1px_1px,rgba(14,165,233,0.08)_1px,transparent_0)_0_0/22px_22px]" />
        <div className="absolute -top-32 -left-32 w-[60vw] max-w-[520px] aspect-square rounded-full blur-3xl bg-gradient-to-br from-cyan-200 to-indigo-200 opacity-40" />
        <div className="absolute -bottom-40 -right-40 w-[65vw] max-w-[560px] aspect-square rounded-full blur-3xl bg-gradient-to-tr from-fuchsia-200 to-cyan-200 opacity-40" />
      </div>

      <div className="mx-auto w-full max-w-[1600px] space-y-5 px-3 pt-4 pb-10 sm:px-4 sm:pt-6 md:px-6 lg:px-8">
        {/* HEADER */}
        <section className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-cyan-200 bg-white/80 p-5 shadow-sm backdrop-blur-xl sm:p-6">
          <div className="pointer-events-none absolute inset-0 opacity-60 bg-[conic-gradient(from_180deg_at_50%_50%,rgba(14,165,233,0.06),transparent_30%,rgba(99,102,241,0.06),transparent_60%,rgba(236,72,153,0.06),transparent_90%)]" />
          <div className="relative flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-cyan-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-cyan-700">
                <Package size={14} />
                Comprobantes
              </span>
              <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                Entregas y
                <span className="bg-gradient-to-r from-cyan-600 to-indigo-600 bg-clip-text text-transparent">
                  {" "}Retiros
                </span>
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-slate-600 sm:text-base">
                Comprobantes de entrega y retiro registrados por los técnicos desde la app móvil.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:w-auto">
              <div className="rounded-2xl border border-slate-200 bg-white/80 p-4 shadow-sm backdrop-blur-sm">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Total</span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                    <FileText size={14} />
                  </span>
                </div>
                <p className="mt-2 text-3xl font-black text-slate-900">{total}</p>
              </div>
              <div className="rounded-2xl border border-cyan-100 bg-cyan-50/80 p-4 shadow-sm backdrop-blur-sm">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-cyan-600">En pantalla</span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-cyan-100 text-cyan-600">
                    <Package size={14} />
                  </span>
                </div>
                <p className="mt-2 text-3xl font-black text-cyan-700">{entregas.length}</p>
              </div>
            </div>
          </div>
        </section>

        {/* FILTROS */}
        <section className="rounded-3xl border border-cyan-100 bg-white/90 p-4 shadow-sm sm:p-5">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold uppercase text-slate-500">Empresa</span>
              <select
                value={empresa}
                onChange={(e) => setEmpresa(e.target.value)}
                className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-slate-800 outline-none transition focus:border-cyan-400 focus:ring-4 focus:ring-cyan-100"
              >
                <option value="">Todas las empresas</option>
                {empresas.map((nombre) => (
                  <option key={nombre} value={nombre}>
                    {nombre}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold uppercase text-slate-500">Técnico</span>
              <select
                value={tecnicoId}
                onChange={(e) => setTecnicoId(e.target.value)}
                className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-slate-800 outline-none transition focus:border-cyan-400 focus:ring-4 focus:ring-cyan-100"
              >
                <option value="">Todos los técnicos</option>
                {tecnicos.map((t) => (
                  <option key={t.id_tecnico} value={t.id_tecnico}>
                    {t.nombre}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold uppercase text-slate-500">Origen</span>
              <select
                value={origen}
                onChange={(e) => setOrigen(e.target.value)}
                className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-slate-800 outline-none transition focus:border-cyan-400 focus:ring-4 focus:ring-cyan-100"
              >
                <option value="">Todos los orígenes</option>
                <option value="rids">RIDS</option>
                <option value="econnet">econnet</option>
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold uppercase text-slate-500">Tipo</span>
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value)}
                className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-slate-800 outline-none transition focus:border-cyan-400 focus:ring-4 focus:ring-cyan-100"
              >
                <option value="">Entregas y retiros</option>
                <option value="entrega">Solo entregas</option>
                <option value="retiro">Solo retiros</option>
              </select>
            </label>

            <div className="flex flex-col gap-1 md:col-span-2 xl:col-span-2">
              <span className="text-xs font-semibold uppercase text-slate-500">Período</span>
              <RangePicker
                value={[desde ? dayjs(desde) : null, hasta ? dayjs(hasta) : null]}
                onChange={(fechas) => {
                  // Se guardan como "YYYY-MM-DD", igual que antes, para el backend
                  setDesde(fechas?.[0] ? fechas[0].format("YYYY-MM-DD") : "");
                  setHasta(fechas?.[1] ? fechas[1].format("YYYY-MM-DD") : "");
                }}
                presets={RANGOS_RAPIDOS}
                format="DD-MM-YYYY"
                placeholder={["Desde", "Hasta"]}
                allowClear
                allowEmpty={[true, true]}
                className="h-11 w-full rounded-xl"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => cargarEntregas()}
              disabled={loading}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-cyan-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
              Actualizar
            </button>
            {hayFiltros && (
              <button
                type="button"
                onClick={limpiarFiltros}
                className="inline-flex h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-600 transition hover:border-rose-300 hover:text-rose-600"
              >
                Limpiar filtros
              </button>
            )}
            <span className="ml-auto text-sm text-slate-500">Mostrando {rango}</span>
          </div>
        </section>

        {error && (
          <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-700">
            <AlertCircle className="mt-0.5 shrink-0" size={20} />
            <div>
              <p className="font-bold">Error al cargar entregas</p>
              <p className="text-sm">{error}</p>
            </div>
          </div>
        )}

        {/* LISTADO */}
        <section className="overflow-hidden rounded-3xl border border-cyan-100 bg-white/90 shadow-sm">
          {loading ? (
            <div className="flex min-h-[320px] items-center justify-center">
              <div className="flex flex-col items-center gap-3 text-slate-600">
                <Loader2 className="animate-spin text-cyan-600" size={30} />
                <span className="font-medium">Cargando entregas...</span>
              </div>
            </div>
          ) : entregas.length === 0 ? (
            <div className="flex min-h-[320px] items-center justify-center p-8 text-center">
              <div>
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100">
                  <Package className="text-slate-400" size={32} />
                </div>
                <h2 className="mt-4 text-xl font-bold text-slate-900">Sin comprobantes</h2>
                <p className="mt-2 max-w-md text-slate-500">
                  {hayFiltros
                    ? "No hay entregas que coincidan con los filtros seleccionados."
                    : "Aún no se han registrado entregas desde la app móvil."}
                </p>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-bold uppercase tracking-wide text-slate-500">
                    <th className="px-4 py-3">Fecha</th>
                    <th className="px-4 py-3">Empresa</th>
                    <th className="px-4 py-3">Receptor</th>
                    <th className="px-4 py-3">Técnico</th>
                    <th className="px-4 py-3">Origen</th>
                    <th className="px-4 py-3">Tipo</th>
                    <th className="px-4 py-3">Comprobantes</th>
                  </tr>
                </thead>
                <tbody>
                  {entregas.map((entrega) => (
                    <tr key={entrega.id_entrega} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60">
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarDays size={14} className="text-slate-400" />
                          {formatFechaHora(entrega.fecha)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                          <Building2 size={14} className="shrink-0 text-slate-400" />
                          {entrega.empresaNombre}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{entrega.receptorNombre}</td>
                      <td className="px-4 py-3 text-slate-600">
                        <span className="inline-flex items-center gap-1.5">
                          <UserRound size={14} className="text-slate-400" />
                          {entrega.tecnico?.nombre ?? "—"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <OrigenBadge origen={entrega.origen} />
                      </td>
                      <td className="px-4 py-3">
                        <TipoBadge tipo={entrega.tipo} />
                      </td>
                      <td className="px-4 py-3">
                        {entrega.evidencias.length === 0 ? (
                          <span className="text-xs text-slate-400">Sin comprobantes</span>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {[...entrega.evidencias]
                              .sort((a, b) => (a.tipo === "pdf" ? -1 : b.tipo === "pdf" ? 1 : 0))
                              .map((evidencia) => (
                                <EvidenciaLink key={evidencia.id} evidencia={evidencia} />
                              ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* PAGINACIÓN */}
        {!loading && total > 0 && (
          <div className="flex flex-col gap-3 rounded-2xl border border-cyan-100 bg-white/90 px-4 py-3 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <span className="text-sm text-slate-500">Mostrando {rango} comprobantes</span>
            <Pagination
              current={page}
              pageSize={pageSize}
              total={total}
              showSizeChanger
              pageSizeOptions={OPCIONES_POR_PAGINA.map(String)}
              onChange={(nuevaPagina, nuevoTamano) => {
                if (nuevoTamano !== pageSize) {
                  setPageSize(nuevoTamano); // el efecto vuelve a la página 1
                } else {
                  setPage(nuevaPagina);
                }
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
