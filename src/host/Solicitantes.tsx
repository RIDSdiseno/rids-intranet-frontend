// src/host/Solicitantes.tsx
import React, { useCallback, useEffect, useMemo, useState, Suspense, useRef } from "react";
import { AxiosError } from "axios";
import {
  PlusOutlined,
  ReloadOutlined,
  EditOutlined,
  DeleteOutlined,
  SearchOutlined,
  GoogleOutlined,
  WindowsOutlined,
  CloseCircleFilled,
  LoadingOutlined,
  CheckCircleFilled,
  ExclamationCircleFilled,
  InfoCircleFilled,
  DownloadOutlined,
  InfoCircleOutlined
} from "@ant-design/icons";

import { Tooltip } from "antd";

import { AnimatePresence, motion } from "framer-motion";
import SyncGoogleModal from "../components/modals-solicitantes/SyncGoogleModal";

import { useAuth } from "../components/hooks/useAuth";
import { http as api } from "../service/http";

import SolicitantesDashboardTab from "../components/modals-solicitantes/SolicitantesDashboardTab";

import XlsxPopulate
  from "xlsx-populate/browser/xlsx-populate";

// ========= Tipos locales =========
export type Empresa = { id_empresa: number; nombre: string, dominios?: string[]; };
export type Equipo = {
  id_equipo: number;
  idSolicitante: number;
  serial: string | null;
  marca: string | null;
  modelo: string | null;
  propiedad: string | null;
};
type MsLic = { skuId: string; skuPartNumber: string; displayName?: string };
type AccountType = "google" | "microsoft" | "local" | null;

export type SolicitanteRow = {
  id_solicitante: number;
  nombre: string;
  rut: string | null;
  email: string | null;
  telefono: string | null;
  empresaId: number | null;
  empresa: Empresa | null;
  equipos: Equipo[];
  accountType: AccountType;
  googleUserId?: string | null;
  microsoftUserId?: string | null;
  msLicensesCount: number;
  msLicenses?: MsLic[];
};

// Tipos en el mismo archivo (arriba de la función o en tu bloque de tipos)
type MsSyncPayload = {
  empresaId: number;
  email?: string;
};

type DeactivatedUser = {
  id_solicitante: number;
  nombre: string;
  email: string | null;
  empresaId: number;
  googleUserId?: string | null;
  microsoftUserId?: string | null;
};

type SyncResponse = {
  total?: number;
  created?: number;
  updated?: number;
  skipped?: number;
  deactivated?: number;
  deactivatedUsers?: DeactivatedUser[];
  domains?: string[];
  [key: string]: unknown;
};

type EstadoSolicitanteFiltro = "activos" | "inactivos" | "todos";

type LicenciaFiltro =
  "todos" |
  "con" |
  "sin";

type SolicitanteOrderBy =
  | "empresa"
  | "nombre"
  | "rut"
  | "equipos"
  | "cuenta"
  | "licencias"
  | "id";

type ListParams = {
  page?: number;

  pageSize?: number;

  q?: string;

  empresaId?:
  number |
  null;

  orderBy?:
  SolicitanteOrderBy;

  orderDir?:
  "asc" |
  "desc";

  estado?:
  EstadoSolicitanteFiltro;

  licencia?:
  LicenciaFiltro;
};

type ListResponse = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  items: SolicitanteRow[];
};

type ExportSolicitanteRow = {
  id_solicitante:
  number;

  nombre:
  string;

  rut:
  string |
  null;

  email:
  string |
  null;

  telefono:
  string |
  null;

  empresa:
  string |
  null;

  empresaId:
  number |
  null;

  accountType:
  AccountType;

  equiposCount:
  number;

  msLicensesCount:
  number;

  msLicenses: Array<{
    skuId:
    string;

    skuPartNumber:
    string;

    displayName:
    string |
    null;
  }>;
};

type ExportSolicitantesResponse = {
  ok:
  boolean;

  total:
  number;

  items:
  ExportSolicitanteRow[];
};

type CheckEmailResponse = {
  exists: boolean;
  message?: string | null;
  solicitante?: {
    id_solicitante: number;
    nombre: string;
    email: string | null;
    empresaId?: number | null;
    empresa?: Empresa | null;
  } | null;
};

type CardTitleWithInfoProps = {
  title: string;
  description: string;
};

function CardTitleWithInfo({
  title,
  description,
}: CardTitleWithInfoProps) {

  return (
    <div className="flex items-center gap-1.5">

      <span className="text-sm text-gray-500">
        {title}
      </span>

      <Tooltip
        title={
          <div className="max-w-[240px] text-xs leading-relaxed">
            {description}
          </div>
        }
        placement="top"
        trigger={[
          "hover",
          "click",
        ]}
      >
        <span
          role="button"
          tabIndex={0}
          aria-label={`Información sobre ${title}`}
          onClick={(e) => {
            e.stopPropagation();
          }}
          onKeyDown={(e) => {
            e.stopPropagation();
          }}
          className="
            inline-flex
            h-4
            w-4
            cursor-help
            items-center
            justify-center
            rounded-full
            text-slate-400
            transition
            hover:bg-slate-100
            hover:text-slate-600
          "
        >
          <InfoCircleOutlined />
        </span>
      </Tooltip>

    </div>
  );
}

function cleanRut(value: string) {
  return value
    .replace(/\./g, "")
    .replace(/-/g, "")
    .replace(/\s/g, "")
    .toUpperCase();
}

function formatRut(value: string) {
  const clean = cleanRut(value);

  if (!clean) return "";

  const cuerpo = clean.slice(0, -1);
  const dv = clean.slice(-1);

  if (!cuerpo) return dv;

  const cuerpoConPuntos = cuerpo.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

  return `${cuerpoConPuntos}-${dv}`;
}

const prettyError = (e: unknown): string => {
  const ax = e as AxiosError<{ error?: string }>;
  return ax?.response?.data?.error || ax.message || "Error inesperado";
};

// ========= API helpers =========
async function apiListSolicitantes(params: ListParams, signal?: AbortSignal): Promise<ListResponse> {
  const { data } = await api.get<ListResponse>("/solicitantes", {
    params: { ...params, empresaId: params.empresaId ?? undefined },
    signal,
  });
  return data;
}

type MetricsResponse = {
  solicitantes: number;

  empresas: number;

  equipos: number;

  inactivos?: number;

  conLicencia?: number;
};

async function apiMetrics(
  params: {
    q?: string;

    empresaId?:
    number |
    null;

    estado?:
    EstadoSolicitanteFiltro;

    licencia?:
    LicenciaFiltro;
  }
) {
  const {
    data,
  } =
    await api.get<
      MetricsResponse
    >(
      "/solicitantes/metrics",
      {
        params: {
          ...params,

          empresaId:
            params.empresaId ??
            undefined,
        },
      }
    );

  return data;
}

async function apiCreateSolicitante(payload: {
  nombre: string;
  rut?: string | null;
  email?: string | null;
  telefono?: string | null;
  empresaId: number;
}) {
  const { data } = await api.post<SolicitanteRow>("/solicitantes", payload);
  return data;
}

async function apiUpdateSolicitante(
  id: number,
  payload: Partial<{
    nombre: string;
    rut: string | null;
    email: string | null;
    telefono: string | null;
    empresaId: number;
  }>
) {
  const { data } = await api.patch<SolicitanteRow>(`/solicitantes/${id}`, payload);
  return data;
}

async function apiDeleteSolicitante(
  id: number,
  opts: { transferToId?: number; fallback?: "null" | "sa" } = {}
) {
  const { data } = await api.delete<{ ok: boolean }>(`/solicitantes/${id}`, {
    params: {
      ...(opts.transferToId ? { transferToId: opts.transferToId } : {}),
      ...(opts.fallback ? { fallback: opts.fallback } : {}),
    },
  });
  return data;
}

async function apiGetSolicitante(id: number, includeMsDetails: boolean): Promise<SolicitanteRow> {
  const { data } = await api.get<SolicitanteRow>(`/solicitantes/${id}`, {
    params: { includeMsDetails },
  });
  return data;
}

async function apiCheckSolicitanteEmail(email: string, excludeId?: number) {
  const { data } = await api.get<CheckEmailResponse>("/solicitantes/check-email", {
    params: {
      email,
      ...(excludeId ? { excludeId } : {}),
    },
  });

  return data;
}

// ========= UI helpers (Tailwind) =========
const clsx = (...xs: Array<string | false | null | undefined>) => xs.filter(Boolean).join(" ");

const BadgeCount: React.FC<{ count: number }> = ({ count }) => (
  <span className="inline-flex min-w-[1.75rem] justify-center rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
    {count}
  </span>
);

const AccountBadge: React.FC<{ type: AccountType }> = ({ type }) => {
  if (type === "google")
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700">
        <GoogleOutlined /> Google
      </span>
    );
  if (type === "microsoft")
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">
        <WindowsOutlined /> Microsoft
      </span>
    );
  if (type === "local")
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
        Local
      </span>
    );
  return <span className="text-sm text-gray-400">—</span>;
};

const MsLicensesTag: React.FC<{ count: number; title?: string }> = ({ count, title }) =>
  count ? (
    <span title={title} className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
      {count} licencia{count === 1 ? "" : "s"}
    </span>
  ) : (
    <span className="text-sm text-gray-400">—</span>
  );

// ========= Toast system =========
type ToastKind = "success" | "error" | "info";
type Toast = { id: number; kind: ToastKind; message: string; detail?: string };
const useToasts = () => {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // keep push stable and reference the stable dismiss
  const push = useCallback((t: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, ...t }]);
    // schedule dismiss using the stable dismiss reference
    setTimeout(() => dismiss(id), 4200);
  }, [dismiss]);

  // keep a stable reference to dismiss for any external usage (if needed)
  const dismissRef = useRef(dismiss);
  dismissRef.current = dismiss;

  return { toasts, push, dismiss };
};
const ToastsView: React.FC<{
  toasts: Toast[];
  dismiss: (id: number) => void;
}> = ({ toasts, dismiss }) => (
  <div className="fixed top-4 right-4 z-[60] space-y-2">
    <AnimatePresence>
      {toasts.map((t) => {
        const color =
          t.kind === "success"
            ? "bg-emerald-600"
            : t.kind === "error"
              ? "bg-rose-600"
              : "bg-cyan-600";
        const Icon =
          t.kind === "success"
            ? CheckCircleFilled
            : t.kind === "error"
              ? ExclamationCircleFilled
              : InfoCircleFilled;
        return (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: -10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.97 }}
            className={clsx(
              "flex max-w-sm items-start gap-3 rounded-xl px-4 py-3 text-white shadow-lg",
              color
            )}
          >
            <Icon className="mt-0.5" />
            <div className="flex-1">
              <div className="text-sm font-semibold">{t.message}</div>
              {t.detail && <div className="text-[12px] opacity-90">{t.detail}</div>}
            </div>
            <button
              onClick={() => dismiss(t.id)}
              className="ml-2 rounded-lg/80 bg-white/15 px-2 py-1 text-xs hover:bg-white/25"
            >
              Cerrar
            </button>
          </motion.div>
        );
      })}
    </AnimatePresence>
  </div>
);

// ========= Modal Tailwind genérico para Crear/Editar =========
type TWModalProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  onOk?: () => Promise<void> | void;
  okText?: string;
  children: React.ReactNode;
  okDisabled?: boolean;
  loading?: boolean;
};
const TWModal: React.FC<TWModalProps> = ({
  open,
  title,
  onClose,
  onOk,
  okText = "Guardar",
  children,
  okDisabled,
  loading,
}) => {
  if (!open) return null;
  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-50 flex items-center justify-center"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      >
        <motion.div
          className="absolute inset-0 bg-black/30"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        />
        <motion.div
          className="relative w-full max-w-lg rounded-2xl bg-white p-5 shadow-lg"
          initial={{ y: 18, opacity: 0, scale: 0.98 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: 18, opacity: 0, scale: 0.98 }}
          transition={{ type: "spring", stiffness: 260, damping: 20 }}
        >
          <div className="mb-3 text-lg font-semibold">{title}</div>
          <div className="space-y-3">{children}</div>
          <div className="mt-5 flex items-center justify-end gap-2">
            <button className="rounded-xl border px-4 py-2 text-sm" onClick={onClose}>
              Cancelar
            </button>
            {onOk && (
              <button
                className={clsx(
                  "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium text-white",
                  okDisabled ? "bg-slate-300 cursor-not-allowed" : "bg-blue-600 hover:bg-blue-700"
                )}
                disabled={okDisabled || loading}
                onClick={() => void onOk()}
              >
                {loading && <LoadingOutlined />}
                {okText}
              </button>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};

// ========= Estado de upsert =========
type UpsertState = {
  nombre: string;
  rut: string | null;
  email: string | null;
  telefono: string | null;
  empresaId: number | null;
};

const emptyUpsert: UpsertState = {
  nombre: "",
  rut: null,
  email: null,
  telefono: null,
  empresaId: null,
};

function useUpsert(initial?: Partial<UpsertState>) {
  const [v, setV] = useState<UpsertState>({ ...emptyUpsert, ...(initial ?? {}) });
  return { v, setV };
}

// ========= Validaciones =========
const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
const isRut = (s: string) => {
  const clean = cleanRut(s);
  return /^\d{7,8}[0-9K]$/.test(clean);
};
const validateUpsert = (v: UpsertState) => {
  const errors: Partial<Record<keyof UpsertState, string>> = {};
  if (!v.nombre || v.nombre.trim().length < 2) errors.nombre = "Ingresa un nombre válido (mínimo 2 caracteres).";
  if (v.email && v.email.trim().length > 0 && !isEmail(v.email)) errors.email = "Email no tiene un formato válido.";
  if (!v.empresaId) errors.empresaId = "Selecciona una empresa.";
  if (v.rut && v.rut.trim().length > 0 && !isRut(v.rut)) {
    errors.rut = "RUT no tiene un formato válido.";
  }
  return errors;
};

// ========= Modal de Detalle (lazy) =========
const SolicitanteDetailModal = React.lazy(() => import("../components/modals-solicitantes/SolicitanteDetailModal"));
import type { SolicitanteForDetail } from "../components/modals-solicitantes/SolicitanteDetailModal";

// ========= Página =========
export default function SolicitantesPage() {
  const { toasts, push, dismiss } = useToasts();

  const [activeTab, setActiveTab] = useState<
    "listado" | "dashboard" | "inactivos"
  >("listado");

  // filtros (empresaId aquí SOLO filtra la lista)
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState(q);
  const { user, isCliente } = useAuth();

  const canManage = !isCliente;

  const [empresaId, setEmpresaId] = useState<number | null>(() => {
    if (isCliente && user?.empresaId) {
      return user.empresaId;
    }
    return null;
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [
    orderBy,
    setOrderBy,
  ] =
    useState<
      SolicitanteOrderBy
    >(
      "empresa"
    );


  const [
    orderDir,
    setOrderDir,
  ] =
    useState<
      "asc" |
      "desc"
    >(
      "asc"
    );

  const [dashboardRefreshTrigger, setDashboardRefreshTrigger] = useState(0);

  const estadoListado: EstadoSolicitanteFiltro =
    activeTab === "inactivos" ? "inactivos" : "activos";

  // debounce búsqueda
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q), 300);
    return () => clearTimeout(t);
  }, [q]);

  // data
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [list, setList] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [metrics, setMetrics] = useState<MetricsResponse | null>(null);

  // crear/editar
  const [creating, setCreating] = useState(false);
  const [savingCreate, setSavingCreate] = useState(false);
  const [checkingCreateEmail, setCheckingCreateEmail] = useState(false);
  const createForm = useUpsert();
  const [createErrors, setCreateErrors] = useState<Partial<Record<keyof UpsertState, string>>>({});

  const [editing, setEditing] = useState<SolicitanteRow | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const editForm = useUpsert();
  const [editErrors, setEditErrors] = useState<Partial<Record<keyof UpsertState, string>>>({});

  // detalle
  const [detailId, setDetailId] = useState<number | null>(null);
  const [detail, setDetail] = useState<SolicitanteForDetail | null>(null);

  // sync Google (modal separado)
  const [syncGoogleOpen, setSyncGoogleOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const [
    licenciaFiltro,
    setLicenciaFiltro,
  ] =
    useState<
      LicenciaFiltro
    >(
      "todos"
    );

  const [
    exporting,
    setExporting,
  ] =
    useState(
      false
    );

  // ===================== Sync Microsoft (nuevo) =====================
  const [syncMsOpen, setSyncMsOpen] =
    useState(false);

  const [syncingMs, setSyncingMs] =
    useState(false);

  const [msEmpresaId, setMsEmpresaId] =
    useState<number | null>(null);

  const [msEmail, setMsEmail] =
    useState<string>("");

  const [lastSyncDeactivated, setLastSyncDeactivated] = useState<DeactivatedUser[]>([]);

  const openSyncMicrosoft = () => {
    setSyncMsOpen(true);

    setMsEmpresaId(
      empresaId ?? null
    );

    setMsEmail("");
  };

  const runSyncMicrosoft = async () => {
    if (!msEmpresaId) {
      push({ kind: "error", message: "Selecciona una empresa", detail: "Debes elegir la empresa de destino." });
      return;
    }
    try {
      setSyncingMs(true);

      const payload: MsSyncPayload = {
        empresaId:
          msEmpresaId,

        ...(msEmail.trim()
          ? {
            email:
              msEmail
                .trim()
                .toLowerCase(),
          }
          : {}),
      };

      const resp = msEmail.trim()
        ? await api.put<SyncResponse>("/sync/microsoft/users", payload)
        : await api.post<SyncResponse>("/sync/microsoft/users", payload);

      const r = resp.data ?? {};

      const domainsUsed =
        Array.isArray(r.domains)
          ? r.domains
          : [];

      setLastSyncDeactivated(Array.isArray(r.deactivatedUsers) ? r.deactivatedUsers : []);

      push({
        kind:
          "success",

        message:
          "Sincronización Microsoft lista",

        detail:
          `Empresa: ${msEmpresaId} • ` +
          `Dominios: ${domainsUsed.length > 0
            ? domainsUsed.join(", ")
            : "—"
          } • ` +
          `Total: ${r.total ?? 0}, ` +
          `Creados: ${r.created ?? 0}, ` +
          `Actualizados: ${r.updated ?? 0}, ` +
          `Omitidos: ${r.skipped ?? 0}` +
          `${msEmail.trim()
            ? ""
            : `, Inactivos: ${r.deactivated ?? 0}`
          }`,
      });

      if (!msEmail.trim() && Array.isArray(r.deactivatedUsers) && r.deactivatedUsers.length > 0) {
        const preview = r.deactivatedUsers
          .slice(0, 3)
          .map((u) => u.nombre)
          .join(", ");

        push({
          kind: "info",
          message: `${r.deactivatedUsers.length} usuario(s) quedaron inactivos`,
          detail:
            r.deactivatedUsers.length > 3
              ? `${preview} y ${r.deactivatedUsers.length - 3} más`
              : preview,
        });
      }

      setSyncMsOpen(false);
      void reloadAll();
    } catch (e) {
      push({ kind: "error", message: "Falló la sincronización Microsoft", detail: prettyError(e) });
    } finally {
      setSyncingMs(false);
    }
  };

  // Empresas para selects (nuevo shape: { success, data, total })
  type EmpresaApi = {
    id_empresa: number; nombre: string, dominios: string[];
    dominioPrincipal?: string | null;
  };
  type EmpresasListResponse = { success?: boolean; data: EmpresaApi[]; total?: number };

  useEffect(() => {
    (async () => {
      try {
        const resp = await api.get<EmpresasListResponse>("/empresas");

        const empresasData = Array.isArray(resp.data?.data) ? resp.data.data : [];

        const items: Empresa[] = empresasData.map((e) => ({
          id_empresa: e.id_empresa,
          nombre: e.nombre,
          dominios: Array.isArray(e.dominios) ? e.dominios : [],
        }));

        setEmpresas(items);

      } catch (e: any) {

        // 👇 ignorar error cuando el token expira
        if (e?.response?.data?.error === "TOKEN_EXPIRED") return;

        push({
          kind: "error",
          message: "No se pudieron cargar las empresas",
          detail: prettyError(e),
        });
      }
    })();
  }, [push]);

  // Lista (con cancelación) + métricas
  const fetchList = useCallback(async () => {
    setLoading(true);
    const controller = new AbortController();
    try {
      const data = await apiListSolicitantes(
        {
          page,
          pageSize,
          q: debouncedQ || undefined,
          empresaId,
          orderBy,
          orderDir,
          estado: estadoListado,
          licencia:
            activeTab ===
              "listado"
              ? licenciaFiltro
              : "todos",
        },
        controller.signal
      );
      setList(data);
    } catch (e: any) {

      if (e?.response?.data?.error === "TOKEN_EXPIRED") return;

    } finally {
      setLoading(false);
    }
  }, [page, pageSize, debouncedQ, empresaId, orderBy, orderDir, estadoListado, push, licenciaFiltro]);

  const fetchMetrics = useCallback(async () => {
    try {
      const m = await apiMetrics({
        q: debouncedQ || undefined,
        empresaId,
        estado: estadoListado,
        licencia:
          activeTab ===
            "listado"
            ? licenciaFiltro
            : "todos",
      });
      setMetrics(m);
    } catch (e: any) {

      if (e?.response?.data?.error === "TOKEN_EXPIRED") return;

      push({
        kind: "error",
        message: "No se pudieron cargar las métricas",
        detail: prettyError(e),
      });
    }
  }, [debouncedQ, empresaId, estadoListado, licenciaFiltro, push]);

  useEffect(() => {
    void fetchList();
  }, [fetchList]);

  useEffect(() => {
    void fetchMetrics();
  }, [fetchMetrics]);

  useEffect(() => {
    setPage(1);
  }, [activeTab]);

  const reloadAll = async () => {
    await Promise.all([fetchList(), fetchMetrics()]);
  };

  // tooltip licencias
  const licTooltip = (r: SolicitanteRow): string | undefined =>
    r.msLicenses && r.msLicenses.length
      ? r.msLicenses.map((l) => l.displayName || l.skuPartNumber).join("\n")
      : undefined;

  const obtenerSolicitantesExport =
    async (): Promise<
      ExportSolicitanteRow[]
    > => {
      const {
        data,
      } =
        await api.get<
          ExportSolicitantesResponse
        >(
          "/solicitantes/export",
          {
            params: {
              q:
                debouncedQ ||
                undefined,

              empresaId:
                empresaId ??
                undefined,

              estado:
                estadoListado,

              licencia:
                activeTab ===
                  "listado"
                  ? licenciaFiltro
                  : "todos",

              orderBy,

              orderDir,
            },
          }
        );

      return data.items ??
        [];
    };

  const exportarSolicitantesExcel =
    async () => {
      try {
        setExporting(
          true
        );

        const items =
          await obtenerSolicitantesExport();

        if (
          items.length ===
          0
        ) {
          push({
            kind:
              "info",

            message:
              "No hay datos para exportar",

            detail:
              "Los filtros actuales no tienen solicitantes asociados.",
          });

          return;
        }

        /* =========================================
           CREAR WORKBOOK
        ========================================= */

        const wb =
          await XlsxPopulate
            .fromBlankAsync();

        const ws =
          wb.sheet(
            0
          );

        if (
          !ws
        ) {
          throw new Error(
            "No se pudo crear la hoja de Excel."
          );
        }

        /*
         * Si tu .d.ts de XlsxPopulate permite name():
         */
        (
          ws as any
        ).name(
          "Solicitantes"
        );

        /* =========================================
           TÍTULO
        ========================================= */

        ws.cell(
          "A1"
        ).value(
          "LISTADO DE SOLICITANTES"
        );

        (
          ws as any
        )
          .range(
            "A1:J1"
          )
          .merged(
            true
          )
          .style({
            bold:
              true,

            fontSize:
              16,

            horizontalAlignment:
              "center",

            verticalAlignment:
              "center",

            fill:
              "0891B2",

            fontColor:
              "FFFFFF",
          });

        (
          ws as any
        )
          .row(
            1
          )
          .height(
            28
          );

        /* =========================================
           DESCRIPCIÓN DE FILTROS
        ========================================= */

        const empresaNombre =
          empresaId
            ? empresas.find(
              e =>
                e.id_empresa ===
                empresaId
            )
              ?.nombre ??
            `Empresa ${empresaId}`
            : "Todas las empresas";

        const licenciaTexto =
          licenciaFiltro ===
            "con"
            ? "Con licencia Microsoft"
            : licenciaFiltro ===
              "sin"
              ? "Sin licencia Microsoft"
              : "Todas";

        const estadoTexto =
          estadoListado ===
            "inactivos"
            ? "Inactivos"
            : "Activos";

        ws.cell(
          "A2"
        ).value(
          `Estado: ${estadoTexto}`
        );

        ws.cell(
          "C2"
        ).value(
          `Empresa: ${empresaNombre}`
        );

        ws.cell(
          "F2"
        ).value(
          `Licencia: ${licenciaTexto}`
        );

        ws.cell(
          "I2"
        ).value(
          `Total: ${items.length}`
        );

        (
          ws as any
        )
          .range(
            "A2:J2"
          )
          .style({
            fontColor:
              "475569",

            fontSize:
              10,

            fill:
              "F8FAFC",
          });

        /* =========================================
   HEADERS
========================================= */

        const headers = [
          "ID",
          "Nombre",
          "RUT",
          "Email",
          "Teléfono",
          "Empresa",
          "Cuenta",
          "Equipos",
          "N° Licencias MS",
          "Licencias Microsoft",
        ];

        headers.forEach(
          (
            header,
            index
          ) => {
            ws
              .cell(
                4,
                index + 1
              )
              .value(
                header
              );
          }
        );

        ws
          .range(
            4,
            1,
            4,
            headers.length
          )
          .style({
            bold:
              true,

            fill:
              "E0F2FE",

            fontColor:
              "0F172A",

            horizontalAlignment:
              "center",

            verticalAlignment:
              "center",

            border:
              true,
          });

        /* =========================================
           FILAS
        ========================================= */

        items.forEach(
          (
            item,
            index
          ) => {
            const row =
              index + 5;

            const licencias =
              item
                .msLicenses
                .map(
                  licencia =>
                    licencia.displayName?.trim() ||
                    licencia.skuPartNumber.replaceAll(
                      "_",
                      " "
                    )
                )
                .join(
                  " · "
                );

            const cuenta =
              item.accountType ===
                "microsoft"
                ? "Microsoft"
                : item.accountType ===
                  "google"
                  ? "Google"
                  : item.accountType ===
                    "local"
                    ? "Local"
                    : "—";

            const values = [
              item.id_solicitante,
              item.nombre,
              item.rut ?? "",
              item.email ?? "",
              item.telefono ?? "",
              item.empresa ?? "",
              cuenta,
              item.equiposCount,
              item.msLicensesCount,
              licencias,
            ];

            values.forEach(
              (
                value,
                column
              ) => {
                ws
                  .cell(
                    row,
                    column + 1
                  )
                  .value(
                    value
                  );
              }
            );

            ws
              .range(
                row,
                1,
                row,
                headers.length
              )
              .style({
                verticalAlignment:
                  "center",

                border:
                  true,
              });
          }
        );

        /* =========================================
           ANCHOS
        ========================================= */

        const widths = [
          10,
          28,
          16,
          32,
          18,
          28,
          15,
          12,
          16,
          45,
        ];

        widths.forEach(
          (
            width,
            index
          ) => {
            (
              ws as any
            )
              .column(
                index + 1
              )
              .width(
                width
              );
          }
        );

        /* =========================================
           WRAP EN LICENCIAS
        ========================================= */

        if (
          items.length > 0
        ) {
          (
            ws as any
          )
            .range(
              5,
              10,
              items.length + 4,
              10
            )
            .style({
              wrapText:
                true,
            });
        }

        /* =========================================
           FREEZE HEADER
        ========================================= */

        if (
          typeof (
            ws as any
          ).freezePanes ===
          "function"
        ) {
          (
            ws as any
          ).freezePanes(
            4,
            0
          );
        }

        /* =========================================
           GENERAR ARCHIVO
        ========================================= */

        const output =
          await wb.outputAsync();

        const blob =
          new Blob(
            [
              output as ArrayBuffer,
            ],
            {
              type:
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            }
          );

        /* =========================================
           NOMBRE ARCHIVO
        ========================================= */

        const fecha =
          new Date()
            .toISOString()
            .slice(
              0,
              10
            );

        const empresaArchivo =
          empresaNombre
            .replace(
              /[\\/:*?"<>|]/g,
              "_"
            )
            .replace(
              /\s+/g,
              "_"
            );

        const licenciaArchivo =
          licenciaFiltro ===
            "con"
            ? "_ConLicencia"
            : licenciaFiltro ===
              "sin"
              ? "_SinLicencia"
              : "";

        const filename =
          `Solicitantes_${estadoTexto}_${empresaArchivo}${licenciaArchivo}_${fecha}.xlsx`;

        const url =
          URL.createObjectURL(
            blob
          );

        const link =
          document
            .createElement(
              "a"
            );

        link.href =
          url;

        link.download =
          filename;

        document
          .body
          .appendChild(
            link
          );

        link.click();

        link.remove();

        URL.revokeObjectURL(
          url
        );

        push({
          kind:
            "success",

          message:
            "Excel generado correctamente",

          detail:
            `${items.length} solicitante${items.length === 1 ? "" : "s"} exportado${items.length === 1 ? "" : "s"}.`,
        });
      } catch (
      error
      ) {
        console.error(
          "[Solicitantes.export]",
          error
        );

        push({
          kind:
            "error",

          message:
            "No se pudo generar el Excel",

          detail:
            prettyError(
              error
            ),
        });
      } finally {
        setExporting(
          false
        );
      }
    };

  const checkCreateEmailDuplicado = async (): Promise<string | null> => {
    const cleanEmail = createForm.v.email?.trim().toLowerCase() || "";

    setCreateErrors((prev) => ({ ...prev, email: undefined }));

    if (!cleanEmail) return null;

    if (!isEmail(cleanEmail)) {
      const msg = "Email no tiene un formato válido.";
      setCreateErrors((prev) => ({ ...prev, email: msg }));
      return msg;
    }

    try {
      setCheckingCreateEmail(true);

      const data = await apiCheckSolicitanteEmail(cleanEmail);

      if (data.exists) {
        const msg =
          data.message || "Ya existe un solicitante con ese correo electrónico.";

        setCreateErrors((prev) => ({ ...prev, email: msg }));
        return msg;
      }

      return null;
    } catch (e) {
      console.error("[Solicitantes.checkCreateEmailDuplicado]", e);
      return null;
    } finally {
      setCheckingCreateEmail(false);
    }
  };

  // Crear / Editar
  const openCreate = () => {
    if (!canManage) return;
    setCreating(true);
    setCreateErrors({});
    setCheckingCreateEmail(false);
    createForm.setV({ ...emptyUpsert, empresaId: empresaId ?? null });
  };

  const createInvalid = useMemo(() => {
    return (
      Object.keys(validateUpsert(createForm.v)).length > 0 ||
      !!createErrors.email ||
      checkingCreateEmail
    );
  }, [createForm.v, createErrors.email, checkingCreateEmail]);

  const saveCreate = async () => {
    const errs = validateUpsert(createForm.v);
    setCreateErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const duplicateMsg = await checkCreateEmailDuplicado();

    if (duplicateMsg) {
      push({
        kind: "error",
        message: "Correo ya registrado",
        detail: duplicateMsg,
      });
      return;
    }

    try {
      setSavingCreate(true);

      await apiCreateSolicitante({
        nombre: createForm.v.nombre.trim(),
        rut: createForm.v.rut ? createForm.v.rut.trim() : null,
        email: createForm.v.email ? createForm.v.email.trim().toLowerCase() : null,
        telefono: createForm.v.telefono ? createForm.v.telefono.trim() : null,
        empresaId: createForm.v.empresaId!,
      });

      setCreating(false);
      push({
        kind: "success",
        message: "¡Creado correctamente!",
        detail: "El solicitante se registró sin problemas.",
      });

      void reloadAll();
      setDashboardRefreshTrigger(Date.now());
    } catch (e) {
      push({
        kind: "error",
        message: "No se pudo crear el solicitante",
        detail: prettyError(e),
      });
    } finally {
      setSavingCreate(false);
    }
  };

  // Abrir modal de edición con datos cargados
  const openEdit = (row: SolicitanteRow) => {
    if (!canManage) return;
    setEditing(row);
    setEditErrors({});
    editForm.setV({
      nombre: row.nombre,
      rut: row.rut ?? null,
      email: row.email ?? null,
      telefono: row.telefono ?? null,
      empresaId: row.empresaId,
    });
  };

  const editInvalid = useMemo(() => {
    return Object.keys(validateUpsert(editForm.v)).length > 0;
  }, [editForm.v]);

  const saveEdit = async () => {
    if (!editing) return;
    const errs = validateUpsert(editForm.v);
    setEditErrors(errs);
    if (Object.keys(errs).length > 0) return;

    try {
      setSavingEdit(true);
      await apiUpdateSolicitante(editing.id_solicitante, {
        nombre: editForm.v.nombre.trim(),
        rut: editForm.v.rut ? editForm.v.rut.trim() : null,
        email: editForm.v.email ? editForm.v.email.trim() : null,
        telefono: editForm.v.telefono ? editForm.v.telefono.trim() : null,
        empresaId: editForm.v.empresaId!,
      });
      setEditing(null);
      push({ kind: "success", message: "¡Se ha actualizado correctamente!", detail: "Los cambios fueron guardados." });
      void reloadAll();
    } catch (e) {
      push({ kind: "error", message: "No se pudo actualizar", detail: prettyError(e) });
    } finally {
      setSavingEdit(false);
    }
  };

  const removeRow = async (row: SolicitanteRow) => {
    if (!canManage) return;
    if (!confirm(`Eliminar a "${row.nombre}"?`)) return;
    try {
      await apiDeleteSolicitante(row.id_solicitante, { fallback: "sa" });
      push({ kind: "success", message: "Eliminado correctamente", detail: `"${row.nombre}" fue eliminado.` });
      void reloadAll();
      setDashboardRefreshTrigger(Date.now());
    } catch (e) {
      push({ kind: "error", message: "No se pudo eliminar", detail: prettyError(e) });
    }
  };

  // Sync Google — la empresa se elige dentro del modal
  const openSyncGoogle = () => {
    setSyncGoogleOpen(true);
  };

  // Ejecutar sincronización Google (con o sin email específico)
  const runSyncGoogle = async ({
    empresaId,
    domain,
    email,
  }: {
    empresaId: number;
    domain: string;
    email?: string;
  }) => {
    try {
      setSyncing(true);
      const payload = { domain, empresaId, ...(email ? { email } : {}) };

      const resp = email
        ? await api.put<SyncResponse>("/sync/google/users", payload)
        : await api.post<SyncResponse>("/sync/google/users", payload);

      const r = resp?.data || {};

      setLastSyncDeactivated(Array.isArray(r.deactivatedUsers) ? r.deactivatedUsers : []);

      push({
        kind: "success",
        message: "Sincronización completada",
        detail:
          `Dominio: ${domain} • Empresa: ${empresaId} • ` +
          `Total: ${r.total ?? 0}, Creados: ${r.created ?? 0}, ` +
          `Actualizados: ${r.updated ?? 0}, Omitidos: ${r.skipped ?? 0}` +
          `${email ? "" : `, Inactivos: ${r.deactivated ?? 0}`}`,
      });

      if (!email && Array.isArray(r.deactivatedUsers) && r.deactivatedUsers.length > 0) {
        const preview = r.deactivatedUsers
          .slice(0, 3)
          .map((u) => u.nombre)
          .join(", ");

        push({
          kind: "info",
          message: `${r.deactivatedUsers.length} usuario(s) quedaron inactivos`,
          detail:
            r.deactivatedUsers.length > 3
              ? `${preview} y ${r.deactivatedUsers.length - 3} más`
              : preview,
        });
      }

      setSyncGoogleOpen(false);
      void reloadAll();
    } catch (e) {
      push({ kind: "error", message: "Falló la sincronización", detail: prettyError(e) });
    } finally {
      setSyncing(false);
    }
  };

  // Carga del detalle (por ID)
  useEffect(() => {
    const load = async () => {
      if (detailId == null) {
        setDetail(null);
        return;
      }
      try {
        const row = await apiGetSolicitante(detailId, true);
        // Mapear equipos al shape que espera el modal de detalle (agregar campos opcionales procesador/ram/disco)
        const equiposMapped: SolicitanteForDetail["equipos"] = (row.equipos ?? []).map((e) => {
          const rec = e as unknown as Record<string, unknown>;
          return {
            id_equipo: e.id_equipo,
            idSolicitante: e.idSolicitante,
            serial: e.serial,
            marca: e.marca,
            modelo: e.modelo,
            propiedad: e.propiedad,
            // propiedades adicionales opcionales que el detalle puede requerir
            procesador: typeof rec["procesador"] === "string" ? (rec["procesador"] as string) : null,
            ram: typeof rec["ram"] === "string" ? (rec["ram"] as string) : null,
            disco: typeof rec["disco"] === "string" ? (rec["disco"] as string) : null,
          };
        });

        const mapped: SolicitanteForDetail = {
          id_solicitante: row.id_solicitante,
          nombre: row.nombre,
          rut: row.rut ?? null,
          empresaId: row.empresaId,
          empresa: row.empresa,
          equipos: equiposMapped,
          accountType: row.accountType ?? null,
          msLicenses: Array.isArray(row.msLicenses) ? (row.msLicenses as MsLic[]) : [],
          msLicensesCount: row.msLicensesCount,
        };

        setDetail(mapped);
      } catch (e) {
        push({ kind: "error", message: "No se pudo cargar el detalle", detail: prettyError(e) });
      }
    };
    void load();
  }, [detailId, push]);

  const clearFilters =
    () => {
      setQ(
        ""
      );

      setEmpresaId(
        null
      );

      setOrderBy(
        "empresa"
      );

      setOrderDir(
        "asc"
      );

      setLicenciaFiltro(
        "todos"
      );

      setPage(
        1
      );
    };

  const msEmpresaSeleccionada =
    useMemo(
      () =>
        empresas.find(
          empresa =>
            empresa.id_empresa ===
            msEmpresaId
        ) ?? null,
      [
        empresas,
        msEmpresaId,
      ]
    );

  const msDominios =
    msEmpresaSeleccionada?.dominios ??
    [];

  const getRowIndex = (
    index:
      number
  ): number => {

    const currentPage =
      list?.page ??
      page;

    const currentPageSize =
      list?.pageSize ??
      pageSize;


    return (
      (
        currentPage -
        1
      ) *
      currentPageSize
    ) +
      index +
      1;
  };

  /* ======================= RENDER ======================= */
  return (
    <div className="min-h-screen relative overflow-hidden bg-gradient-to-b from-white via-white to-cyan-50">
      {/* Fondo decorativo */}
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute inset-0 [background:radial-gradient(circle_at_1px_1px,rgba(14,165,233,0.08)_1px,transparent_0)_0_0/22px_22px]" />
        <div className="absolute -top-32 -left-32 w-[60vw] max-w-[520px] aspect-square rounded-full blur-3xl bg-gradient-to-br from-cyan-200 to-indigo-200 opacity-40" />
        <div className="absolute -bottom-40 -right-40 w-[65vw] max-w-[560px] aspect-square rounded-full blur-3xl bg-gradient-to-tr from-fuchsia-200 to-cyan-200 opacity-40" />
      </div>

      {/* Hero / Toolbar */}
      <div className="px-3 sm:px-4 md:px-6 lg:px-8 pt-4 sm:pt-6 max-w-[1600px] mx-auto w-full">
        <motion.div
          className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-cyan-200 bg-white/80 backdrop-blur-xl shadow-sm"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
        >
          <div className="absolute inset-0 opacity-60 bg-[conic-gradient(from_180deg_at_50%_50%,rgba(14,165,233,0.06),transparent_30%,rgba(99,102,241,0.06),transparent_60%,rgba(236,72,153,0.06),transparent_90%)]" />
          <div className="relative p-4 sm:p-6 md:p-8">
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-slate-900">
              Solicitantes{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-600 to-indigo-600">
                RIDS.CL
              </span>
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-600">Gestiona solicitantes, cuentas y equipos. Filtra, edita y consulta detalles.</p>

            {/* Toolbar */}
            <div className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-3">
              {/* Búsqueda */}
              <div className="relative md:col-span-4">
                <SearchOutlined className="absolute left-3 top-1/2 -translate-y-1/2 text-cyan-600/70" />
                <input
                  className="w-full rounded-2xl border border-cyan-200/70 bg-white/90 pl-9 pr-10 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/30 focus:border-cyan-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]"
                  placeholder="Buscar por nombre, email o empresa…"
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Buscar solicitantes"
                />
                {q.length > 0 && (
                  <button
                    onClick={() => setQ("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-cyan-700/80 hover:text-cyan-900"
                    aria-label="Limpiar búsqueda"
                    title="Limpiar"
                    type="button"
                  >
                    <CloseCircleFilled />
                  </button>
                )}
              </div>

              {/* Filtro empresa (SOLO filtra la lista/tabla) */}
              {!isCliente && (
                <div className="md:col-span-3">
                  <select
                    className="w-full rounded-2xl border border-cyan-200/70 bg-white/90 px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-500/30"
                    value={empresaId ?? ""}
                    onChange={(e) => {
                      setEmpresaId(e.target.value ? Number(e.target.value) : null);
                      setPage(1);
                    }}
                    aria-label="Filtrar por empresa"
                  >
                    <option value="">Todas las empresas</option>
                    {empresas.map((e) => (
                      <option key={e.id_empresa} value={e.id_empresa}>
                        {e.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {activeTab === "listado" && (
                <div className="md:col-span-3">
                  <select
                    className="
                w-full
                rounded-2xl
                border
                border-cyan-200/70
                bg-white/90
                px-3
                py-2.5
                text-sm
                text-slate-900
                focus:border-cyan-400
                focus:outline-none
                focus:ring-2
                focus:ring-cyan-500/30
            "
                    value={
                      licenciaFiltro
                    }
                    onChange={
                      e => {
                        setLicenciaFiltro(
                          e.target
                            .value as LicenciaFiltro
                        );

                        setPage(
                          1
                        );
                      }
                    }
                    aria-label="Filtrar por licencia"
                  >
                    <option value="todos">
                      Todas las licencias
                    </option>

                    <option value="con">
                      Con licencia
                    </option>

                    <option value="sin">
                      Sin licencia
                    </option>
                  </select>
                </div>
              )}

              {/* Orden */}
              <div className="md:col-span-2">
                <select
                  className="
    w-full
    rounded-2xl
    border
    border-cyan-200/70
    bg-white/90
    px-3
    py-2.5
    text-sm
    text-slate-900
    focus:outline-none
    focus:ring-2
    focus:ring-cyan-500/30
  "
                  value={`${orderBy}:${orderDir}`}
                  onChange={(e) => {

                    const [
                      ob,
                      od,
                    ] =
                      e.target.value.split(
                        ":"
                      ) as [
                        SolicitanteOrderBy,
                        "asc" | "desc"
                      ];


                    setOrderBy(
                      ob
                    );

                    setOrderDir(
                      od
                    );

                    setPage(
                      1
                    );
                  }}
                  aria-label="Ordenar"
                >

                  <option value="empresa:asc">
                    Empresa A → Z
                  </option>

                  <option value="empresa:desc">
                    Empresa Z → A
                  </option>


                  <option value="nombre:asc">
                    Nombre A → Z
                  </option>

                  <option value="nombre:desc">
                    Nombre Z → A
                  </option>


                  <option value="rut:asc">
                    RUT ascendente
                  </option>

                  <option value="rut:desc">
                    RUT descendente
                  </option>


                  <option value="equipos:asc">
                    Equipos: menor a mayor
                  </option>

                  <option value="equipos:desc">
                    Equipos: mayor a menor
                  </option>


                  <option value="licencias:asc">
                    Licencias: menor a mayor
                  </option>

                  <option value="licencias:desc">
                    Licencias: mayor a menor
                  </option>


                  <option value="cuenta:asc">
                    Cuenta A → Z
                  </option>

                  <option value="cuenta:desc">
                    Cuenta Z → A
                  </option>


                  <option value="id:asc">
                    ID ascendente
                  </option>

                  <option value="id:desc">
                    ID descendente
                  </option>

                </select>
              </div>

              {/* Acciones */}
              <div className="md:col-span-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
                <button
                  onClick={clearFilters}
                  type="button"
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-cyan-200/70 bg-white/90 px-3 py-2.5 text-sm text-cyan-800 hover:bg-cyan-50 active:scale-[0.98] transition duration-200 w-full min-w-[120px] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/40 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                  title="Limpiar filtros"
                >
                  <CloseCircleFilled className="hidden sm:inline" />
                  <span className="truncate">Limpiar</span>
                </button>

                <button
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border px-3 py-2.5 text-sm border-cyan-200 text-cyan-800 bg-white hover:bg-cyan-50 transition w-full min-w-[120px]"
                  onClick={() => void reloadAll()}
                  title="Recargar"
                >
                  <ReloadOutlined /> <span className="hidden sm:inline">Recargar</span>
                </button>

                <button
                  type="button"
                  onClick={
                    () =>
                      void exportarSolicitantesExcel()
                  }
                  disabled={
                    exporting
                  }
                  className={clsx(
                    `
            inline-flex
            w-full
            min-w-[120px]
            items-center
            justify-center
            gap-2
            rounded-2xl
            border
            px-3
            py-2.5
            text-sm
            font-medium
            transition
        `,

                    exporting
                      ? `
                cursor-wait
                border-emerald-200
                bg-emerald-50
                text-emerald-500
            `
                      : `
                border-emerald-300
                bg-white
                text-emerald-700
                hover:bg-emerald-50
                active:scale-[0.98]
            `
                  )}
                  title="Exportar listado filtrado a Excel"
                >
                  {
                    exporting
                      ? (
                        <LoadingOutlined />
                      )
                      : (
                        <DownloadOutlined />
                      )
                  }

                  <span>
                    {
                      exporting
                        ? "Exportando..."
                        : "Exportar Excel"
                    }
                  </span>
                </button>

                {!isCliente && (
                  <button
                    className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-tr from-emerald-600 to-cyan-600 px-3 py-2.5 text-sm font-medium text-white hover:brightness-110 active:scale-[0.98] transition duration-200 w-full min-w-[120px] shadow-[0_6px_18px_-6px_rgba(16,185,129,0.45)]"
                    onClick={openCreate}
                    title="Nuevo solicitante"
                  >
                    <PlusOutlined /> <span className="hidden sm:inline">Nuevo</span>
                  </button>
                )}

                {/* Botón Google con estética Googley */}
                {!isCliente && (
                  <button
                    className={clsx(
                      "inline-flex items-center justify-center gap-2 rounded-2xl px-3 py-2.5 text-sm font-medium text-white transition w-full min-w-[120px]",
                      syncing
                        ? "bg-gradient-to-tr from-[#A8C7FA] to-[#81C995] cursor-wait"
                        : "bg-gradient-to-tr from-[#34A853] to-[#4285F4] hover:brightness-110 active:scale-[0.98] shadow-[0_6px_18px_-6px_rgba(66,133,244,0.45)]"
                    )}
                    onClick={openSyncGoogle}
                    disabled={syncing}
                    title="Actualizar cuentas desde Google Workspace"
                  >
                    <GoogleOutlined /> <span className="hidden sm:inline">Actualizar Google</span>
                  </button>
                )}

                {/* Botón Microsoft con estética Windows */}
                {!isCliente && (
                  <button
                    className={clsx(
                      "inline-flex items-center justify-center gap-2 rounded-2xl px-3 py-2.5 text-sm font-medium text-white transition w-full min-w-[120px]",
                      syncingMs
                        ? "bg-gradient-to-tr from-blue-400 to-blue-500 cursor-wait"
                        : "bg-gradient-to-tr from-blue-700 to-blue-600 hover:brightness-110 active:scale-[0.98] shadow-[0_6px_18px_-6px_rgba(37,99,235,0.45)]"
                    )}
                    onClick={openSyncMicrosoft}
                    disabled={syncingMs}
                    title="Actualizar cuentas desde Microsoft 365"
                  >
                    <WindowsOutlined /> <span className="hidden sm:inline">Actualizar Microsoft</span>
                  </button>
                )}
              </div>
            </div>

            {/* Separador */}
            <div className="mt-4 h-px bg-gradient-to-r from-transparent via-cyan-200/60 to-transparent" />
          </div>
        </motion.div>
      </div>

      {/* Dashboard Tab */}
      <div className="px-3 sm:px-4 md:px-6 lg:px-8 mt-4 max-w-[1600px] mx-auto w-full">
        <div className="flex items-center gap-2 rounded-2xl border border-cyan-200 bg-white/80 p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setActiveTab("listado")}
            className={clsx(
              "flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold transition",
              activeTab === "listado"
                ? "bg-gradient-to-r from-cyan-600 to-indigo-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-cyan-50"
            )}
          >
            Listado
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("dashboard")}
            className={clsx(
              "flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold transition",
              activeTab === "dashboard"
                ? "bg-gradient-to-r from-cyan-600 to-indigo-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-cyan-50"
            )}
          >
            Dashboard
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("inactivos")}
            className={clsx(
              "flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold transition",
              activeTab === "inactivos"
                ? "bg-gradient-to-r from-cyan-600 to-indigo-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-cyan-50"
            )}
          >
            Inactivos
          </button>
        </div>
      </div>

      {/* Métricas */}
      {(activeTab === "listado" || activeTab === "inactivos") && (
        <>
          <div className="px-3 sm:px-4 md:px-6 lg:px-8 mt-4 max-w-[1600px] mx-auto w-full">
            <motion.div
              initial={{
                opacity: 0,
                y: 8,
              }}
              animate={{
                opacity: 1,
                y: 0,
              }}
              transition={{
                delay: 0.05,
                duration: 0.2,
              }}
              className="
                    grid
                    grid-cols-1
                    gap-3
                    sm:grid-cols-2
                    lg:grid-cols-5
                "
            >
              {/* =====================================
                    SOLICITANTES
                ===================================== */}

              <div className="rounded-2xl border bg-white p-4 shadow-sm">
                <CardTitleWithInfo
                  title={
                    activeTab === "inactivos"
                      ? "Solicitantes inactivos"
                      : "Solicitantes activos"
                  }
                  description={
                    activeTab === "inactivos"
                      ? "Cantidad de solicitantes inactivos que coinciden con los filtros aplicados. Incluye a los solicitantes creados manualmente y a traves de la sincronización con el servicio de licencias correspondiente"
                      : "Cantidad de solicitantes activos que coinciden con la empresa, búsqueda y filtros actuales. Incluye a los solicitantes creados manualmente y a traves de la sincronización con el servicio de licencias correspondiente"
                  }
                />

                <div className="mt-1 text-2xl font-semibold">
                  {metrics?.solicitantes ?? 0}
                </div>
              </div>

              {/* =====================================
                    CON LICENCIA
                ===================================== */}

              {activeTab === "listado" && (
                <button
                  type="button"
                  onClick={() => {
                    setLicenciaFiltro((previous) =>
                      previous === "con"
                        ? "todos"
                        : "con"
                    );

                    setPage(1);
                  }}
                  className={clsx(
                    `
        cursor-pointer
        rounded-2xl
        border
        bg-white
        p-4
        text-left
        shadow-sm
        transition
        hover:border-indigo-300
        hover:bg-indigo-50/40
        active:scale-[0.99]
      `,
                    licenciaFiltro === "con"
                      ? `
            border-indigo-400
            bg-indigo-50/60
            ring-2
            ring-indigo-200
          `
                      : ""
                  )}
                >
                  <CardTitleWithInfo
                    title="Con licencia"
                    description="Solicitantes activos que tienen al menos una licencia Microsoft 365 asignada, identificada mediante la sincronización con Microsoft 365."
                  />

                  <div className="mt-1 text-2xl font-semibold text-indigo-600">
                    {metrics?.conLicencia ?? 0}
                  </div>
                </button>
              )}

              {/* =====================================
                    EMPRESAS
                ===================================== */}

              <div className="rounded-2xl border bg-white p-4 shadow-sm">
                <CardTitleWithInfo
                  title="Empresas"
                  description="Número de empresas distintas asociadas a los solicitantes que coinciden con los filtros actuales."
                />

                <div className="mt-1 text-2xl font-semibold">
                  {metrics?.empresas ?? 0}
                </div>
              </div>

              {/* =====================================
                    EQUIPOS
                ===================================== */}

              <div className="rounded-2xl border bg-white p-4 shadow-sm">
                <CardTitleWithInfo
                  title="Equipos"
                  description="Total de equipos activos asociados a los solicitantes que coinciden con los filtros actuales."
                />

                <div className="mt-1 text-2xl font-semibold">
                  {metrics?.equipos ?? 0}
                </div>
              </div>

              {/* =====================================
                    INACTIVOS
                ===================================== */}

              <div className="rounded-2xl border bg-white p-4 shadow-sm">
                <CardTitleWithInfo
                  title="Inactivos actuales"
                  description="Cantidad de solicitantes actualmente desactivados o eliminados lógicamente, ya sea mediante sincronización con Microsoft 365, Google Workspace o por gestión manual."
                />

                <div className="mt-1 text-2xl font-semibold text-rose-600">
                  {metrics?.inactivos ?? 0}
                </div>
              </div>
            </motion.div>
          </div>

          {/* Lista responsiva: Cards (mobile) / Tabla (md+) */}
          <main className="px-3 sm:px-4 md:px-6 lg:px-8 pb-24 md:pb-10 mt-4 max-w-[1600px] mx-auto w-full">
            {/* Cards (mobile) */}
            <section className="md:hidden space-y-3" aria-live="polite" aria-busy={loading ? "true" : "false"}>
              {loading && (
                <div className="space-y-3">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={`skc-${i}`} className="rounded-2xl border border-cyan-200 bg-white p-4 animate-pulse">
                      <div className="h-4 w-28 bg-cyan-50 rounded mb-2" />
                      <div className="h-3 w-3/4 bg-cyan-50 rounded mb-2" />
                      <div className="h-3 w-1/2 bg-cyan-50 rounded" />
                    </div>
                  ))}
                </div>
              )}
              <AnimatePresence>
                {!loading && (list?.items?.length ?? 0) === 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    className="rounded-2xl border border-cyan-200 bg-white text-slate-600 p-4 text-center"
                  >
                    Sin resultados.
                  </motion.div>
                )}
              </AnimatePresence>
              <AnimatePresence>
                {!loading &&
                  list?.items?.map(
                    (
                      r,
                      index
                    ) => {
                      const empresaNombre = r.empresa?.nombre ?? "—";
                      return (
                        <motion.article
                          key={r.id_solicitante}
                          layout
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          className="rounded-2xl border border-cyan-200 bg-white p-4 transition hover:shadow-md"
                        >
                          <header className="flex items-start justify-between gap-3">
                            <div>
                              <div className="text-xs text-slate-500">
                                N° {getRowIndex(index)}
                              </div>
                              <button className="text-base font-semibold text-cyan-700 hover:underline" onClick={() => setDetailId(r.id_solicitante)} title="Ver detalle">
                                {r.nombre}
                              </button>
                              <p className="text-xs text-slate-600 mt-0.5">{empresaNombre}</p>
                            </div>
                            <AccountBadge type={r.accountType} />
                          </header>

                          <p className="text-sm text-slate-700 mt-2">
                            <span className="text-slate-500">Email:</span> {r.email ?? "—"}
                          </p>

                          <p className="text-sm text-slate-700 mt-1">
                            <span className="text-slate-500">Teléfono:</span> {r.telefono ?? "—"}
                          </p>

                          <div className="mt-3 flex items-center gap-2">
                            <BadgeCount count={r.equipos?.length ?? 0} />
                            <MsLicensesTag count={r.msLicensesCount} title={licTooltip(r)} />
                          </div>

                          <div className="flex gap-2">
                            <button
                              className="inline-flex items-center gap-1 rounded-lg border border-cyan-200 text-cyan-700 px-2 py-1 hover:bg-cyan-50 transition"
                              onClick={() => setDetailId(r.id_solicitante)}
                              aria-label={`Ver detalle de ${r.nombre}`}
                            >
                              Detalle
                            </button>

                            {activeTab === "listado" && (
                              <>
                                <button
                                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 text-emerald-700 px-2 py-1 hover:bg-emerald-50 transition"
                                  onClick={() => openEdit(r)}
                                  aria-label={`Editar solicitante ${r.nombre}`}
                                >
                                  <EditOutlined /> Editar
                                </button>

                                <button
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 text-rose-700 px-2 py-1 hover:bg-rose-50 transition"
                                  onClick={() => void removeRow(r)}
                                  aria-label={`Eliminar solicitante ${r.nombre}`}
                                >
                                  <DeleteOutlined /> Eliminar
                                </button>
                              </>
                            )}
                          </div>
                        </motion.article>
                      );
                    })}
              </AnimatePresence>
            </section>

            {/* Tabla (desktop) */}
            <section className="hidden md:block rounded-3xl border border-cyan-200 bg-white overflow-hidden" aria-live="polite" aria-busy={loading ? "true" : "false"}>
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-gradient-to-r from-cyan-50 to-indigo-50 text-slate-800 border-b border-cyan-200 sticky top-0 z-10">
                    <tr>
                      <th
                        className="
    w-16
    px-4
    py-3
    text-left
    font-semibold
  "
                      >
                        N°
                      </th>
                      <th className="px-4 py-3 text-left font-semibold">Nombre</th>
                      <th className="px-4 py-3 text-left">RUT</th>
                      <th className="px-4 py-3 text-left font-semibold">Empresa</th>
                      <th className="px-4 py-3 text-center font-semibold">Equipos</th>
                      <th className="px-4 py-3 text-left font-semibold">Cuenta</th>
                      <th className="px-4 py-3 text-left font-semibold">Licencias MS</th>
                      <th className="px-4 py-3 w-56 text-left font-semibold">Acciones</th>
                    </tr>
                  </thead>
                  <AnimatePresence initial={false}>
                    <tbody className="text-slate-800">
                      {loading &&
                        Array.from({ length: 6 }).map((_, i) => (
                          <tr key={`skt-${i}`} className="border-t border-cyan-100 animate-pulse">
                            <td className="px-4 py-3">
                              <div className="h-4 w-10 bg-cyan-50 rounded" />
                            </td>
                            <td className="px-4 py-3">
                              <div className="h-4 w-40 bg-cyan-50 rounded" />
                              <div className="h-3 w-28 bg-cyan-50 rounded mt-2" />
                            </td>
                            <td className="px-4 py-3">
                              <div className="h-4 w-40 bg-cyan-50 rounded" />
                              <div className="h-3 w-28 bg-cyan-50 rounded mt-2" />
                            </td>
                            <td className="px-4 py-3">
                              <div className="h-4 w-28 bg-cyan-50 rounded" />
                            </td>
                            <td className="px-4 py-3 text-center">
                              <div className="h-4 w-10 bg-cyan-50 rounded inline-block" />
                            </td>
                            <td className="px-4 py-3">
                              <div className="h-4 w-20 bg-cyan-50 rounded" />
                            </td>
                            <td className="px-4 py-3">
                              <div className="h-4 w-24 bg-cyan-50 rounded" />
                            </td>
                            <td className="px-4 py-3">
                              <div className="h-8 w-40 bg-cyan-50 rounded" />
                            </td>
                          </tr>
                        ))}

                      {!loading && (list?.items?.length ?? 0) === 0 && (
                        <tr>
                          <td colSpan={8} className="px-4 py-10 text-center text-slate-600">
                            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                              Sin resultados
                            </motion.div>
                          </td>
                        </tr>
                      )}

                      {!loading &&
                        list?.items?.map(
                          (
                            r,
                            index
                          ) => (
                            <motion.tr
                              key={r.id_solicitante}
                              initial={{ opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -6 }}
                              className="border-t border-cyan-100 transition-colors odd:bg-white even:bg-slate-50/40 hover:bg-cyan-50/60"
                            >
                              <td className="px-4 py-3 font-medium text-slate-500">
                                {getRowIndex(
                                  index
                                )}
                              </td>
                              <td className="px-4 py-3">
                                <button
                                  className="text-left text-cyan-700 hover:underline"
                                  onClick={() => setDetailId(r.id_solicitante)}
                                  title="Ver detalle"
                                  aria-label={`Ver detalle de ${r.nombre}`}
                                >
                                  {r.nombre}
                                </button>
                                <div className="text-xs text-slate-500">{r.email ?? "—"}</div>
                                <div className="text-xs text-slate-500">{r.telefono ?? "—"}</div>
                              </td>
                              <td className="px-4 py-3">
                                {r.rut ? (
                                  <span className="font-medium text-slate-700">
                                    {r.rut}
                                  </span>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                              <td className="px-4 py-3">
                                {r.empresa?.nombre ? (
                                  <span className="rounded-full bg-cyan-50 px-2 py-0.5 text-xs font-medium text-cyan-700">
                                    {r.empresa.nombre}
                                  </span>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                              <td className="px-4 py-3 text-center">
                                <BadgeCount count={r.equipos?.length ?? 0} />
                              </td>
                              <td className="px-4 py-3">
                                <AccountBadge type={r.accountType} />
                              </td>
                              <td className="px-4 py-3">
                                <MsLicensesTag count={r.msLicensesCount} title={licTooltip(r)} />
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex gap-2">
                                  <button
                                    className="inline-flex items-center gap-1 rounded-lg border border-cyan-200 text-cyan-700 px-2 py-1 hover:bg-cyan-50 transition"
                                    onClick={() => setDetailId(r.id_solicitante)}
                                    aria-label={`Ver detalle de ${r.nombre}`}
                                  >
                                    Detalle
                                  </button>

                                  {activeTab === "listado" && (
                                    <>
                                      <button
                                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 text-emerald-700 px-2 py-1 hover:bg-emerald-50 transition"
                                        onClick={() => openEdit(r)}
                                        aria-label={`Editar solicitante ${r.nombre}`}
                                      >
                                        <EditOutlined /> Editar
                                      </button>

                                      <button
                                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 text-rose-700 px-2 py-1 hover:bg-rose-50 transition"
                                        onClick={() => void removeRow(r)}
                                        aria-label={`Eliminar solicitante ${r.nombre}`}
                                      >
                                        <DeleteOutlined /> Eliminar
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </motion.tr>
                          ))}
                    </tbody>
                  </AnimatePresence>
                </table>
              </div>

              {/* Paginación */}
              <div className="flex items-center justify-between border-t px-4 py-3 bg-slate-50 text-sm">
                <div>
                  {list
                    ? `${(list.page - 1) * list.pageSize + 1}-${Math.min(
                      list.page * list.pageSize,
                      list.total
                    )} de ${list.total}`
                    : "0-0 de 0"}
                </div>
                <div className="flex items-center gap-2">
                  <select
                    className="rounded-lg border px-2 py-1"
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    aria-label="Tamaño de página"
                  >
                    {[10, 20, 50, 100].map((s) => (
                      <option key={s} value={s}>
                        {s}/pág
                      </option>
                    ))}
                  </select>
                  <button
                    className="rounded-lg border px-3 py-1 disabled:opacity-50"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    aria-label="Página anterior"
                    title="Página anterior"
                  >
                    ←
                  </button>
                  <div>
                    Página {list?.page ?? page} / {list?.totalPages ?? 1}
                  </div>
                  <button
                    className="rounded-lg border px-3 py-1 disabled:opacity-50"
                    disabled={!list || page >= list.totalPages}
                    onClick={() => setPage((p) => (list ? Math.min(list.totalPages, p + 1) : p))}
                    aria-label="Página siguiente"
                    title="Página siguiente"
                  >
                    →
                  </button>
                </div>
              </div>
            </section>
          </main>
        </>
      )}

      {/*Tab Activa de Dashboard*/}
      {activeTab === "dashboard" && (
        <main className="px-3 sm:px-4 md:px-6 lg:px-8 pb-24 md:pb-10 mt-4 max-w-[1600px] mx-auto w-full">
          <SolicitantesDashboardTab
            empresaId={empresaId ?? null}
            refreshTrigger={dashboardRefreshTrigger}
          />
        </main>
      )}

      {/* Modal Crear */}
      <TWModal
        open={creating}
        title="Nuevo solicitante"
        onClose={() => setCreating(false)}
        onOk={saveCreate}
        okText="Crear"
        okDisabled={createInvalid || checkingCreateEmail}
        loading={savingCreate || checkingCreateEmail}
      >
        <label className="block text-sm">
          Nombre
          <input
            className={clsx(
              "mt-1 w-full rounded-xl border px-3 py-2",
              createErrors.nombre ? "border-rose-300 focus:border-rose-400" : ""
            )}
            value={createForm.v.nombre}
            onChange={(e) => {
              const v = { ...createForm.v, nombre: e.target.value };
              createForm.setV(v);
              setCreateErrors((prev) => ({ ...prev, nombre: undefined }));
            }}
          />
          {createErrors.nombre && <div className="mt-1 text-xs text-rose-600">{createErrors.nombre}</div>}
        </label>
        <label className="block">
          <span className="text-sm font-medium text-slate-700">RUT</span>

          <input
            value={createForm.v.rut ?? ""}
            onChange={(e) =>
              createForm.setV((p) => ({
                ...p,
                rut: formatRut(e.target.value),
              }))
            }
            placeholder="Ej: 12.345.678-9"
            maxLength={12}
            className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
          />

          {createErrors.rut && (
            <div className="mt-1 text-xs text-rose-600">
              {createErrors.rut}
            </div>
          )}
        </label>
        <label className="block text-sm">
          Email
          <input
            type="email"
            className={clsx(
              "mt-1 w-full rounded-xl border px-3 py-2",
              createErrors.email ? "border-rose-300 focus:border-rose-400" : ""
            )}
            value={createForm.v.email ?? ""}
            onBlur={() => {
              void checkCreateEmailDuplicado();
            }}
            onChange={(e) => {
              const v = { ...createForm.v, email: e.target.value || null };
              createForm.setV(v);
              setCreateErrors((prev) => ({ ...prev, email: undefined }));
            }}
          />

          {checkingCreateEmail && (
            <div className="mt-1 text-xs text-cyan-600">
              Validando correo...
            </div>
          )}

          {createErrors.email && (
            <div className="mt-1 text-xs text-rose-600">
              {createErrors.email}
            </div>
          )}
        </label>

        <label className="block text-sm">
          Teléfono
          <input
            className="mt-1 w-full rounded-xl border px-3 py-2"
            value={createForm.v.telefono ?? ""}
            onChange={(e) => {
              const v = { ...createForm.v, telefono: e.target.value || null };
              createForm.setV(v);
            }}
          />
        </label>

        <label className="block text-sm">
          Empresa
          <select
            className={clsx(
              "mt-1 w-full rounded-xl border px-3 py-2",
              createErrors.empresaId ? "border-rose-300 focus:border-rose-400" : ""
            )}
            value={createForm.v.empresaId ?? ""}
            onChange={(e) => {
              const v = { ...createForm.v, empresaId: e.target.value ? Number(e.target.value) : null };
              createForm.setV(v);
              setCreateErrors((prev) => ({ ...prev, empresaId: undefined }));
            }}
          >
            <option value="">Selecciona…</option>
            {empresas.map((e) => (
              <option key={e.id_empresa} value={e.id_empresa}>
                {e.nombre}
              </option>
            ))}
          </select>
          {createErrors.empresaId && <div className="mt-1 text-xs text-rose-600">{createErrors.empresaId}</div>}
        </label>
      </TWModal>

      {/* Modal Editar */}
      <TWModal
        open={!!editing}
        title="Editar solicitante"
        onClose={() => setEditing(null)}
        onOk={saveEdit}
        okText="Guardar"
        okDisabled={editInvalid}
        loading={savingEdit}
      >
        <label className="block text-sm">
          Nombre
          <input
            className={clsx(
              "mt-1 w-full rounded-xl border px-3 py-2",
              editErrors.nombre ? "border-rose-300 focus:border-rose-400" : ""
            )}
            value={editForm.v.nombre}
            onChange={(e) => {
              const v = { ...editForm.v, nombre: e.target.value };
              editForm.setV(v);
              setEditErrors((prev) => ({ ...prev, nombre: undefined }));
            }}
          />
          {editErrors.nombre && <div className="mt-1 text-xs text-rose-600">{editErrors.nombre}</div>}
        </label>

        <label className="block">
          <span className="text-sm font-medium text-slate-700">RUT</span>

          <input
            value={editForm.v.rut ?? ""}
            onChange={(e) =>
              editForm.setV((p) => ({
                ...p,
                rut: formatRut(e.target.value),
              }))
            }
            placeholder="Ej: 12.345.678-9"
            maxLength={12}
            className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
          />

          {editErrors.rut && (
            <div className="mt-1 text-xs text-rose-600">
              {editErrors.rut}
            </div>
          )}
        </label>

        <label className="block text-sm">
          Email
          <input
            className={clsx(
              "mt-1 w-full rounded-xl border px-3 py-2",
              editErrors.email ? "border-rose-300 focus:border-rose-400" : ""
            )}
            value={editForm.v.email ?? ""}
            onChange={(e) => {
              const v = { ...editForm.v, email: e.target.value || null };
              editForm.setV(v);
              setEditErrors((prev) => ({ ...prev, email: undefined }));
            }}
          />
          {editErrors.email && <div className="mt-1 text-xs text-rose-600">{editErrors.email}</div>}
        </label>

        <label className="block text-sm">
          Teléfono
          <input
            className="mt-1 w-full rounded-xl border px-3 py-2"
            value={editForm.v.telefono ?? ""}
            onChange={(e) => {
              const v = { ...editForm.v, telefono: e.target.value || null };
              editForm.setV(v);
            }}
          />
        </label>

        <label className="block text-sm">
          Empresa
          <select
            className={clsx(
              "mt-1 w-full rounded-xl border px-3 py-2",
              editErrors.empresaId ? "border-rose-300 focus:border-rose-400" : ""
            )}
            value={editForm.v.empresaId ?? ""}
            onChange={(e) => {
              const v = { ...editForm.v, empresaId: e.target.value ? Number(e.target.value) : null };
              editForm.setV(v);
              setEditErrors((prev) => ({ ...prev, empresaId: undefined }));
            }}
          >
            <option value="">Selecciona…</option>
            {empresas.map((e) => (
              <option key={e.id_empresa} value={e.id_empresa}>
                {e.nombre}
              </option>
            ))}
          </select>
          {editErrors.empresaId && <div className="mt-1 text-xs text-rose-600">{editErrors.empresaId}</div>}
        </label>
      </TWModal>

      {/* Modal Sync Google — ahora elige la empresa en el modal */}
      <SyncGoogleModal
        open={syncGoogleOpen}
        empresas={empresas}
        syncing={syncing}
        onClose={() => setSyncGoogleOpen(false)}
        onSubmit={runSyncGoogle}
      />

      {/* Modal Sync Microsoft */}
      <TWModal
        open={syncMsOpen}
        title="Actualizar Microsoft 365"
        onClose={() =>
          setSyncMsOpen(false)
        }
        onOk={runSyncMicrosoft}
        okText="Sincronizar"
        loading={syncingMs}
        okDisabled={
          !msEmpresaId ||
          msDominios.length === 0
        }
      >
        <div className="grid gap-3">
          <label className="block text-sm">
            Empresa

            <select
              className="
          mt-1
          w-full
          rounded-xl
          border
          px-3
          py-2
        "
              value={
                msEmpresaId ??
                ""
              }
              onChange={e => {
                const id =
                  e.target.value
                    ? Number(
                      e.target.value
                    )
                    : null;

                setMsEmpresaId(
                  id
                );
              }}
            >
              <option value="">
                Selecciona…
              </option>

              {empresas.map(
                empresa => (
                  <option
                    key={
                      empresa.id_empresa
                    }
                    value={
                      empresa.id_empresa
                    }
                  >
                    {empresa.nombre}
                  </option>
                )
              )}
            </select>
          </label>

          {msEmpresaId && (
            <div>
              <div
                className="
            text-sm
            font-medium
            text-slate-700
          "
              >
                Dominios configurados
              </div>

              {msDominios.length > 0 ? (
                <>
                  <div
                    className="
                mt-2
                flex
                flex-wrap
                gap-1.5
              "
                  >
                    {msDominios.map(
                      dominio => (
                        <span
                          key={
                            dominio
                          }
                          className="
                      inline-flex
                      items-center
                      rounded-full
                      border
                      border-cyan-200
                      bg-cyan-50
                      px-2.5
                      py-1
                      text-xs
                      font-medium
                      text-cyan-800
                    "
                        >
                          {dominio}
                        </span>
                      )
                    )}
                  </div>

                  <div
                    className="
                mt-1.5
                text-[11px]
                text-slate-500
              "
                  >
                    La sincronización
                    consultará automáticamente
                    todos estos dominios.
                  </div>
                </>
              ) : (
                <div
                  className="
              mt-1
              text-xs
              text-rose-600
            "
                >
                  Esta empresa no tiene
                  dominios configurados.
                </div>
              )}
            </div>
          )}

          <label className="block text-sm">
            Email específico (opcional)

            <input
              className="
          mt-1
          w-full
          rounded-xl
          border
          px-3
          py-2
        "
              placeholder="usuario@empresa.cl"
              value={msEmail}
              onChange={e =>
                setMsEmail(
                  e.target.value
                )
              }
            />

            <div
              className="
          mt-1
          text-[11px]
          text-slate-500
        "
            >
              Si indicas un email, se sincroniza
              solo ese usuario. Si lo dejas vacío,
              se sincronizan todos los usuarios
              pertenecientes a los dominios
              configurados.
            </div>
          </label>
        </div>
      </TWModal>
      {/* Modal de Detalle */}
      <Suspense fallback={null}>
        {detail && (
          <SolicitanteDetailModal
            open
            onClose={() => {
              setDetail(null);
              setDetailId(null);
            }}
            solicitante={detail}
          />
        )}
      </Suspense>

      {/* Toasts */}
      <ToastsView toasts={toasts} dismiss={dismiss} />
    </div>
  );
}
