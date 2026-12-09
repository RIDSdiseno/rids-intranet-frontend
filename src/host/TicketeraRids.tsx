// src/host/TicketeraRids.tsx
// Este archivo contiene el componente principal de la ticketera, con la lista de tickets, filtros, resumen y acciones masivas.
import { useEffect, useRef, useMemo, useState } from "react";
import {
    Card,
    Tag,
    Spin,
    Button,
    Input,
    Select,
    Space,
    message,
    notification,
    Badge,
    Row,
    Col,
    Dropdown,
    Pagination,
    DatePicker,
    Tooltip,
} from "antd";
import type { MenuProps } from "antd";
import dayjs from "dayjs";
import {
    PlusOutlined,
    ReloadOutlined,
    UserOutlined,
    MessageOutlined,
    SearchOutlined,
    ClockCircleOutlined,
    CheckCircleOutlined,
    ExclamationCircleOutlined,
    TeamOutlined,
    MoreOutlined,
    ArrowUpOutlined,
    ArrowDownOutlined,
    BellOutlined,
    SettingOutlined,
    DeleteOutlined,
    LockOutlined,
    RobotOutlined,
} from "@ant-design/icons";

import { useNavigate, useSearchParams } from "react-router-dom";

import { socket } from "../lib/socket";
import { api } from "../api/api";

import { DeleteTicketModal } from "../components/modals-ticketera/DeleteTicket";
import { BulkAssignModal } from "../components/modals-ticketera/BulkAssign";
import { BulkMergeModal } from "../components/modals-ticketera/BulkMerge";
import { CrearTicketDrawer } from "../components/modals-ticketera/CrearTicket";

import { useAuth } from "../components/hooks/useAuth";

// Tipos y utilidades
type TicketSla = {
    targets?: {
        firstResponseMinutes: number;
        resolutionMinutes: number;
    };
    startsAt?: string | null | Date;
    waitingAssignment?: boolean;
    firstResponse?: {
        dueAt: string | null | Date;
        at?: string | null | Date;
        elapsedMinutes?: number | null;
        status: "PENDING" | "OK" | "BREACHED";
        remainingMinutes?: number | null;
    };
    resolution?: {
        dueAt: string | null | Date;
        at?: string | null | Date;
        elapsedMinutes?: number | null;
        status: "PENDING" | "OK" | "BREACHED";
        remainingMinutes?: number | null;
    };
    paused?: boolean;
};

type Ticket = {
    id: number;
    publicId?: string;
    subject: string;
    status: string;
    priority: string;
    empresa?: { nombre: string };
    assignee?: {
        id_tecnico: number;
        nombre: string;
        email?: string;
    };
    createdAt?: string;
    updatedAt?: string;
    closedAt?: string | null;
    resolvedAt?: string | null;
    requester?: {
        nombre: string;
        email?: string;
    };
    fromEmail?: string;
    lastActivityAt?: string;
    lastMessageDirection?: "INBOUND" | "OUTBOUND" | "INTERNAL" | null;
    sla?: TicketSla;
    aiNoTicket?: boolean | null;
    aiNoTicketTipo?: string | null;
    aiNoTicketMotivo?: string | null;
    aiSummary?: string | null;
    aiSummaryDetalle?: unknown;
};

/** Contenido del tooltip «Resumen IA» del listado: línea corta + problema + pendiente. */
function ResumenIaTooltip({ resumen, detalle }: { resumen: string; detalle: unknown }) {
    const d = detalle && typeof detalle === "object" ? (detalle as Record<string, unknown>) : {};
    const problema = typeof d.problema === "string" ? d.problema.trim() : "";
    const pendiente = typeof d.pendiente === "string" ? d.pendiente.trim() : "";

    return (
        <div className="space-y-1.5 text-[13px] leading-snug">
            <div className="font-semibold">{resumen}</div>
            {problema && (
                <div>
                    <span className="font-semibold text-blue-200">Problema: </span>
                    {problema}
                </div>
            )}
            {pendiente && (
                <div>
                    <span className="font-semibold text-amber-200">Pendiente: </span>
                    {pendiente}
                </div>
            )}
        </div>
    );
}

const TIPO_NO_TICKET_LABEL: Record<string, string> = {
    RESPUESTA_AUTOMATICA: "Respuesta automática",
    BOLETIN_PUBLICIDAD: "Boletín o publicidad",
    NOTIFICACION_SISTEMA: "Notificación de sistema",
    AGRADECIMIENTO_CIERRE: "Agradecimiento / cierre",
    SPAM: "Spam",
    OTRO: "Otro",
};

type Empresa = { id_empresa: number; nombre: string };
type SolicitanteOption = { value: number; label: string; email?: string | null };
type Tecnico = {
    id_tecnico: number;
    nombre: string;
    avatar?: string;
    online?: boolean;
};

// Constantes y funciones auxiliares
const buildMensajeInicial = (tecnico?: {
    nombre?: string;
    cargo?: string;
    email?: string;
    telefono?: string;
}) => {
    const firma = [
        tecnico?.nombre,
        tecnico?.cargo,
        tecnico?.email,
        tecnico?.telefono,
    ]
        .filter(Boolean)
        .join("\n");

    return `Estimado(a),

Gracias por contactarnos.

Quedamos atentos a su respuesta,
Saludos cordiales.

${firma}`.trim();
};

type AreaFilter = "TODAS" | "SOPORTE" | "INFORMATICA" | "VENTAS";

const TICKET_STATUS_LABEL: Record<string, string> = {
    NEW: "Nuevo",
    OPEN: "Abierto",
    PENDING: "Pendiente",
    CLOSED: "Cerrado",
};

const TICKET_PRIORITY_LABEL: Record<string, string> = {
    LOW: "Baja",
    NORMAL: "Media",
    HIGH: "Alta",
    URGENT: "Urgente",
};

const PRIORITY_ICONS = {
    LOW: <ArrowDownOutlined style={{ color: "#52c41a" }} />,
    NORMAL: <ExclamationCircleOutlined style={{ color: "#faad14" }} />,
    HIGH: <ArrowUpOutlined style={{ color: "#ff4d4f" }} />,
    URGENT: <ExclamationCircleOutlined style={{ color: "#f5222d" }} />,
};

const AREA_OPTIONS: Array<{ value: AreaFilter; label: string }> = [
    { value: "TODAS", label: "Todas las áreas" },
    { value: "SOPORTE", label: "Soporte" },
    { value: "INFORMATICA", label: "Informática" },
    { value: "VENTAS", label: "Ventas" },
];

// Fuera de ambos componentes, al inicio del archivo
function formatMinutes(min: number | null | undefined): string {
    if (min === null || min === undefined) return "—";
    if (min < 60) return `${min} min`;
    const h = Math.floor(min / 60);
    const m = min % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

type LiveSlaStatus = "PENDING" | "OK" | "BREACHED";

type LiveSlaItem = {
    dueAt?: string | null | Date;
    at?: string | null | Date;
    status?: LiveSlaStatus;
};

function getLiveSlaStatus(
    sla: LiveSlaItem | undefined,
    now: number
): LiveSlaStatus | undefined {
    if (!sla) return undefined;

    /*
     * Si ya existe una fecha de término, respetamos el estado
     * calculado por el backend.
     */
    if (sla.at) {
        return sla.status;
    }

    if (!sla.dueAt) {
        return sla.status;
    }

    const dueTime = new Date(sla.dueAt).getTime();

    if (Number.isNaN(dueTime)) {
        return sla.status;
    }

    return now >= dueTime ? "BREACHED" : "PENDING";
}

function getLiveRemainingMinutes(
    sla: LiveSlaItem | undefined,
    now: number
): number | null {
    if (!sla?.dueAt || sla.at) {
        return null;
    }

    const dueTime = new Date(sla.dueAt).getTime();

    if (Number.isNaN(dueTime)) {
        return null;
    }

    return Math.ceil((dueTime - now) / 60_000);
}

// Fuerza la actualización inmediata de la campana global de recordatorios.
// Esto evita esperar los 60 segundos del polling automático.
function actualizarCampanaRecordatorios() {
    window.dispatchEvent(
        new Event("recordatorios:actualizar")
    );
}

function formatRemainingSla(minutes: number | null): string {
    if (minutes === null) {
        return "";
    }

    const absoluteMinutes = Math.abs(minutes);
    const days = Math.floor(absoluteMinutes / 1440);
    const hours = Math.floor((absoluteMinutes % 1440) / 60);
    const remainingMinutes = absoluteMinutes % 60;

    const parts: string[] = [];

    if (days > 0) {
        parts.push(`${days}d`);
    }

    if (hours > 0) {
        parts.push(`${hours}h`);
    }

    parts.push(`${remainingMinutes}m`);

    return minutes >= 0
        ? ` · quedan ${parts.join(" ")}`
        : ` · vencido hace ${parts.join(" ")}`;
}

// Componente para mostrar el resumen de SLA con barra de progreso y colores según cumplimiento
function SlaCard({
    title, icon, compliance, breached, pending, total, avgMinutes, color, loading,
}: {
    title: string;
    icon: React.ReactNode;
    compliance: number;
    breached: number;
    pending: number;
    total: number;
    avgMinutes: number | null | undefined;
    color: string;
    loading: boolean;
}) {
    const barColor = compliance >= 90 ? "#52c41a" : compliance >= 70 ? "#faad14" : "#ff4d4f";

    return (
        <Card size="small" className="rounded-2xl shadow-sm" style={{ borderLeft: `4px solid ${color}` }}>
            <div className="flex justify-between items-start gap-3">
                <div className="flex-1">
                    <div className="text-gray-500 text-sm mb-1">{title}</div>
                    {loading ? <Spin size="small" /> : (
                        <>
                            <div className="text-3xl font-bold leading-none" style={{ color: barColor }}>
                                {compliance}%
                            </div>

                            {/* Barra de progreso */}
                            <div className="mt-2 mb-2 h-1.5 rounded-full bg-gray-100 overflow-hidden">
                                <div
                                    className="h-full rounded-full transition-all duration-500"
                                    style={{ width: `${compliance}%`, backgroundColor: barColor }}
                                />
                            </div>

                            {/* Total evaluados */}
                            <div className="text-xs text-gray-400 mb-1">
                                {total} tickets evaluados
                            </div>

                            {/* Vencidos · Pendientes */}
                            <div className="text-xs">
                                <span className="text-red-400 font-medium">{breached} vencidos</span>
                                {" · "}
                                <span className="text-amber-400 font-medium">{pending} pendientes</span>
                            </div>

                            {/* Tiempo promedio */}
                            {avgMinutes != null && (
                                <div className="text-xs text-gray-400 mt-1">
                                    Promedio: <span className="font-medium text-gray-600">{formatMinutes(avgMinutes)}</span>
                                </div>
                            )}
                        </>
                    )}
                </div>
                <div className="mt-1" style={{ color }}>{icon}</div>
            </div>
        </Card>
    );
}

// Componente principal de la ticketera
export default function TicketeraRids() {
    const navigate = useNavigate();

    const { isCliente, isAdminLike } = useAuth();

    const [notificationApi, notificationContextHolder] = notification.useNotification();

    const [searchParams, setSearchParams] = useSearchParams();

    // Estados principales
    const [tickets, setTickets] = useState<Ticket[]>([]);
    const [loading, setLoading] = useState(false);

    const [searchText, setSearchText] = useState(searchParams.get("search") ?? "");

    const [debouncedSearchText, setDebouncedSearchText] =
        useState(searchText);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setPage(1);
            setDebouncedSearchText(searchText.trim());
        }, 450);

        return () => {
            window.clearTimeout(timer);
        };
    }, [searchText]);

    const validTabs = ["ALL", "NEW", "OPEN", "PENDING", "CLOSED"];

    const initialTab =
        searchParams.get("tab") && validTabs.includes(searchParams.get("tab")!)
            ? searchParams.get("tab")!
            : searchParams.get("status") &&
                ["NEW", "OPEN", "PENDING", "CLOSED"].includes(searchParams.get("status")!)
                ? searchParams.get("status")!
                : "OPEN";

    const [activeTab, setActiveTab] = useState(initialTab);

    const [drawerCrear, setDrawerCrear] = useState(false);

    const [empresas, setEmpresas] = useState<Empresa[]>([]);
    const [solicitantes, setSolicitantes] = useState<SolicitanteOption[]>([]);
    const [tecnicos, setTecnicos] = useState<Tecnico[]>([]);

    const initialStatusFilter =
        searchParams.get("status") ??
        (initialTab === "ALL" ? undefined : initialTab);

    const [statusFilter, setStatusFilter] = useState<string | undefined>(
        initialStatusFilter
    );

    const [priorityFilter, setPriorityFilter] = useState<string | undefined>(
        searchParams.get("priority") ?? undefined
    );

    const [assigneeFilter, setAssigneeFilter] = useState<number | undefined>(
        searchParams.get("assigneeId") ? Number(searchParams.get("assigneeId")) : undefined
    );

    const [areaFilter, setAreaFilter] = useState<AreaFilter>(
        (searchParams.get("area") as AreaFilter) ?? "TODAS"
    );

    const [empresaFilter, setEmpresaFilter] = useState<number | undefined>(
        searchParams.get("empresaId") ? Number(searchParams.get("empresaId")) : undefined
    );

    const [sortOrder, setSortOrder] = useState<"recent_first" | "old_first">(
        (searchParams.get("sortOrder") as "recent_first" | "old_first") ?? "recent_first"
    );

    const [page, setPage] = useState(Number(searchParams.get("page") ?? 1));
    const [pageSize, setPageSize] = useState(Number(searchParams.get("pageSize") ?? 30));

    const [totalTickets, setTotalTickets] = useState(0);

    const [dateRange, setDateRange] = useState<[string, string] | null>(
        searchParams.get("from") && searchParams.get("to")
            ? [searchParams.get("from")!, searchParams.get("to")!]
            : null
    );

    const [newTicketsCount, setNewTicketsCount] = useState<number>(0);
    const [now, setNow] = useState(() => Date.now());
    const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});

    const [selectedTickets, setSelectedTickets] = useState<number[]>([]);

    const [bulkAssignModalOpen, setBulkAssignModalOpen] = useState(false);
    const [bulkMergeModalOpen, setBulkMergeModalOpen] = useState(false);
    const [selectedTechnicianId, setSelectedTechnicianId] = useState<number | null>(
        null
    );
    const [selectedMainTicketId, setSelectedMainTicketId] = useState<number | null>(
        null
    );

    const [creatingTicket, setCreatingTicket] = useState(false);

    const [createFiles, setCreateFiles] = useState<File[]>([]);

    const [showResumen, setShowResumen] = useState(() => {
        const saved = localStorage.getItem("helpdesk_show_resumen");
        return saved !== null ? saved === "true" : true;
    });

    const [deleteModalOpen, setDeleteModalOpen] = useState(false);
    const [ticketToDelete, setTicketToDelete] = useState<number | null>(null);
    const [deletingTicket, setDeletingTicket] = useState(false);

    const [slaSummary, setSlaSummary] = useState<any>(null);
    const [loadingSla, setLoadingSla] = useState(false);

    const [form, setForm] = useState({
        empresaId: undefined as number | undefined,
        requesterId: undefined as number | undefined,
        subject: "",
        message: buildMensajeInicial(),
        fromEmail: "",
        priority: "NORMAL",
        assigneeId: undefined as number | undefined,
    });

    const ignoreNextSocketReload = useRef(false);

    // Funciones auxiliares
    function formatRelativeTime(date: string | Date) {
        const diffMs = Date.now() - new Date(date).getTime();
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMins / 60);
        const diffDays = Math.floor(diffHours / 24);
        if (diffMins < 1) return "Ahora";
        if (diffMins < 60) return `Hace ${diffMins} min`;
        if (diffHours < 24) return `Hace ${diffHours} h`;
        if (diffDays < 7) return `Hace ${diffDays} d`;
        return new Date(date).toLocaleDateString("es-CL");
    }

    const STATUS_LABELS: Record<string, string> = {
        NEW: "Nuevo",
        OPEN: "Abierto",
        PENDING: "Pendiente",
        CLOSED: "Cerrado",
    };

    const slaColor = (status?: string) => {
        switch (status) {
            case "OK":
                return "green";
            case "BREACHED":
                return "red";
            case "PENDING":
                return "gold";
            default:
                return "default";
        }
    };

    const slaLabel = (status?: string) => {
        switch (status) {
            case "OK":
                return "Cumplido";
            case "BREACHED":
                return "Vencido";
            case "PENDING":
                return "Pendiente";
            default:
                return "N/A";
        }
    };

    const configMenuItems: MenuProps["items"] = [
        {
            key: "dashboard",
            label: "Dashboard",
            onClick: () => navigate("/helpdesk/dashboard"),
        },
        {
            key: "tickets-dashboard",
            label: "Dashboard de tickets",
            onClick: () => navigate("/helpdesk/tickets-dashboard"),
        },
        {
            key: "config",
            label: "Configuración",
            onClick: () => navigate("/helpdesk/email-templates"),
        },
    ];

    const changeTab = (
        tab: "ALL" | "NEW" | "OPEN" | "PENDING" | "CLOSED"
    ) => {
        setPage(1);
        setActiveTab(tab);
        setStatusFilter(tab === "ALL" ? undefined : tab);
    };

    function getTicketActivityMeta(ticket: Ticket) {
        if (ticket.status === "CLOSED") {
            return {
                label: "Cerrado",
                color: "default",
                icon: <CheckCircleOutlined />,
            };
        }

        const activityDate = ticket.lastActivityAt ?? ticket.updatedAt ?? ticket.createdAt;
        if (!activityDate) {
            return {
                label: "Sin actividad",
                color: "default",
                icon: <MessageOutlined />,
            };
        }

        const diffHours =
            (Date.now() - new Date(activityDate).getTime()) / (1000 * 60 * 60);

        if (diffHours < 1) {
            return {
                label: "Actividad reciente",
                color: "blue",
                icon: <ClockCircleOutlined />,
            };
        }

        return {
            label: "Vencido",
            color: "red",
            icon: <ExclamationCircleOutlined />,
        };
    }

    function formatTime(date: string | Date) {
        return new Date(date).toLocaleTimeString("es-CL", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
        });
    }

    // Esta función devuelve el texto para la última actividad del ticket, como "Cerrado hace 2h" o "Respondido por solicitante hace 30m"
    function getTicketActivityText(ticket: Ticket) {
        if (ticket.status === "CLOSED") {
            const closedDate =
                ticket.closedAt ??
                ticket.updatedAt ??
                ticket.lastActivityAt ??
                ticket.createdAt;

            if (!closedDate) {
                return {
                    icon: <CheckCircleOutlined />,
                    text: "Cerrado",
                };
            }

            return {
                icon: <CheckCircleOutlined />,
                text: `Cerrado a las ${formatTime(closedDate)} · ${formatRelativeTime(closedDate)}`,
            };
        }

        const activityDate =
            ticket.lastActivityAt ??
            ticket.updatedAt ??
            ticket.createdAt;

        if (!activityDate) {
            return null;
        }

        const relative = formatRelativeTime(activityDate);

        if (!ticket.lastMessageDirection) {
            return {
                icon: <UserOutlined />,
                text: `Creado ${relative}`,
            };
        }

        if (ticket.lastMessageDirection === "INBOUND") {
            return {
                icon: <MessageOutlined />,
                text: `Respondido por solicitante ${relative}`,
            };
        }

        if (ticket.lastMessageDirection === "OUTBOUND") {
            return {
                icon: <TeamOutlined />,
                text: `Respondido por soporte ${relative}`,
            };
        }

        return {
            icon: <ClockCircleOutlined />,
            text: `Actividad ${relative}`,
        };
    }

    const filteredTickets = useMemo(() => {
        const filtered = [...tickets].filter((ticket) => {
            if (activeTab === "unassigned") return !ticket.assignee;
            if (activeTab === "my") return ticket.assignee?.id_tecnico === 1;
            return true;
        });

        if (sortOrder === "old_first") {
            return [...filtered].reverse();
        }

        return filtered;
    }, [tickets, activeTab, sortOrder]);

    const getTicketCount = (status: string) => {
        if (status === "all") {
            return Object.values(statusCounts).reduce((acc, val) => acc + val, 0);
        }
        return statusCounts[status] ?? 0;
    };

    // Función para cargar tickets desde la API con los filtros aplicados
    const loadTickets = async (
        options: {
            silent?: boolean;
        } = {}
    ) => {
        try {
            if (!options.silent) {
                setLoading(true);
            }

            const params = new URLSearchParams();
            params.append("page", page.toString());
            params.append("pageSize", pageSize.toString());

            // El servidor filtra por empresa automáticamente para CLIENTE.
            // No enviamos filtros internos que el backend ignoraría de todos modos.
            if (statusFilter) params.append("status", statusFilter);

            if (!isCliente) {
                if (priorityFilter) params.append("priority", priorityFilter);
                if (assigneeFilter) params.append("assigneeId", assigneeFilter.toString());
                const selectedArea = areaFilter === "TODAS" ? undefined : areaFilter;
                if (selectedArea) params.append("area", selectedArea);
                if (empresaFilter) params.append("empresaId", String(empresaFilter));
            }

            if (debouncedSearchText) {
                params.append("search", debouncedSearchText);
            }
            if (dateRange) {
                params.append("from", dateRange[0]);
                params.append("to", dateRange[1]);
            }

            const { data } = await api.get(`/helpdesk/tickets?${params.toString()}`);
            setTickets(data?.tickets ?? []);
            setTotalTickets(data?.total ?? 0);
            setStatusCounts(data?.counts ?? {});
        } catch (error) {
            console.error("Error al cargar tickets:", error);

            if (!options.silent) {
                message.error("Error al cargar tickets");
            }
        } finally {
            if (!options.silent) {
                setLoading(false);
            }
        }
    };

    // Funciones para cargar datos relacionados como empresas, solicitantes y técnicos para los filtros y formularios
    const loadEmpresas = async () => {
        const { data } = await api.get("/empresas");
        setEmpresas(data?.data ?? []);
    };

    // Cuando se selecciona una empresa, cargamos sus solicitantes para el filtro y el formulario de creación de tickets
    const loadSolicitantes = async (empresaId: number) => {
        const { data } = await api.get(`/solicitantes/by-empresa?empresaId=${empresaId}`);

        setSolicitantes(
            (data?.items ?? []).map((s: any) => ({
                value: s.id,
                label: s.email ? `${s.nombre} (${s.email})` : s.nombre,
                email: s.email ?? null,
            }))
        );
    };

    // Cargamos la lista de técnicos para el filtro de asignados y el formulario de creación/edición de tickets
    const loadTecnicos = async () => {
        try {
            const { data } = await api.get("/tecnicos");
            setTecnicos(Array.isArray(data) ? data : data?.data ?? []);
        } catch {
            message.error("No se pudieron cargar los técnicos");
            setTecnicos([]);
        }
    };

    // Función para cargar el resumen de SLA, que muestra el porcentaje de tickets que cumplen con la primera respuesta y resolución dentro del tiempo establecido, además de los vencidos y pendientes
    const loadSla = async (
        options: {
            silent?: boolean;
        } = {}
    ) => {
        try {
            if (!options.silent) {
                setLoadingSla(true);
            }
            const params = new URLSearchParams();
            if (dateRange) {
                params.append("from", dateRange[0]);
                params.append("to", dateRange[1]);
            }
            const { data } = await api.get(`/helpdesk/tickets/sla?${params.toString()}`);
            if (data?.ok) setSlaSummary(data.sla);
        } catch (error) {
            console.error("Error al cargar SLA", error);
        } finally {
            if (!options.silent) {
                setLoadingSla(false);
            }
        }
    };

    const loadTicketsRef = useRef(loadTickets);
    const loadSlaRef = useRef(loadSla);
    const socketViewConfigRef = useRef({
        isCliente,
    });

    useEffect(() => {
        loadTicketsRef.current = loadTickets;
    });

    useEffect(() => {
        loadSlaRef.current = loadSla;
    });

    useEffect(() => {
        socketViewConfigRef.current = {
            isCliente,
        };
    }, [isCliente]);

    // Guardamos en localStorage la preferencia de mostrar u ocultar el resumen para mantenerla entre recargas de página
    useEffect(() => {
        localStorage.setItem("helpdesk_show_resumen", String(showResumen));
    }, [showResumen]);

    useEffect(() => {
        if (isCliente) return;

        void loadEmpresas();
        void loadTecnicos();
    }, [isCliente]);

    // Configuramos el socket para recibir notificaciones en tiempo real cuando se creen nuevos tickets, se respondan o cambien de estado, y actualizamos la lista de tickets y el resumen de SLA automáticamente. También mostramos una notificación emergente con la información del ticket afectado.
    useEffect(() => {
        socket.connect();
        socket.on("connect", () => console.log("🟢 Socket conectado", socket.id));
        socket.on("disconnect", () => console.log("🔴 Socket desconectado"));
        return () => {
            socket.disconnect();
        };
    }, []);

    // Manejadores para eventos de socket relacionados con tickets: creación, respuesta del solicitante y cambio de estado. Cada uno muestra una notificación y recarga la lista de tickets y el resumen de SLA.
    useEffect(() => {
        const onTicketCreated = (payload: any) => {
            if (ignoreNextSocketReload.current) {
                ignoreNextSocketReload.current = false;
                return;
            }

            setNewTicketsCount((prev) => prev + 1);

            notification.info({
                message: "Nuevo ticket recibido",
                description: payload?.subject
                    ? `#${payload.id ?? ""} - ${payload.subject}`
                    : "Ha llegado un nuevo ticket",
                placement: "topRight",
                duration: 6,
            });

            /*
             * Refresca la campana para mostrar el recordatorio
             * generado por la llegada de un nuevo ticket.
             */
            actualizarCampanaRecordatorios();

            void loadTicketsRef.current();

            const currentView = socketViewConfigRef.current;

            if (!currentView.isCliente) {
                void loadSlaRef.current({
                    silent: true,
                });
            }
        };

        const onCustomerReplied = (payload: any) => {
            if (ignoreNextSocketReload.current) {
                ignoreNextSocketReload.current = false;
                return;
            }

            notification.warning({
                message: "Nueva respuesta del solicitante",
                description: payload?.subject
                    ? `#${payload.ticketId ?? payload.id ?? ""} - ${payload.subject}`
                    : `El ticket #${payload?.ticketId ?? payload?.id ?? ""} recibió una respuesta`,
                placement: "topRight",
                duration: 6,
            });

            /*
             * Refresca la campana para mostrar el recordatorio
             * generado por la respuesta del solicitante.
             */
            actualizarCampanaRecordatorios();

            void loadTicketsRef.current();

            const currentView = socketViewConfigRef.current;

            if (!currentView.isCliente) {
                void loadSlaRef.current({
                    silent: true,
                });
            }
        };

        const onStatusChanged = (payload: any) => {
            if (ignoreNextSocketReload.current) {
                ignoreNextSocketReload.current = false;
                return;
            }

            const newStatusLabel =
                STATUS_LABELS[payload?.newStatus] || payload?.newStatus || "Actualizado";

            if (payload?.newStatus === "PENDING") {
                notification.warning({
                    message: "Ticket marcado como pendiente",
                    description: payload?.subject
                        ? `#${payload.ticketId ?? payload.id ?? ""} - ${payload.subject}. El SLA quedó pausado.`
                        : `El ticket #${payload?.ticketId ?? payload?.id ?? ""} quedó pendiente y el SLA fue pausado.`,
                    placement: "topRight",
                    duration: 6,
                });

                /*
                 * Refresca la campana porque el backend pudo crear
                 * un recordatorio automático al pasar a PENDING.
                 */
                actualizarCampanaRecordatorios();

                void loadTicketsRef.current();

                const currentView = socketViewConfigRef.current;

                if (!currentView.isCliente) {
                    void loadSlaRef.current({
                        silent: true,
                    });
                }

                return;
            }
            notification.success({
                message: "Estado actualizado",
                description: payload?.subject
                    ? `#${payload.ticketId ?? payload.id ?? ""} - ${payload.subject} → ${newStatusLabel}`
                    : `El ticket #${payload?.ticketId ?? payload?.id ?? ""} cambió a ${newStatusLabel}`,
                placement: "topRight",
                duration: 4,
            });

            void loadTicketsRef.current();

            const currentView = socketViewConfigRef.current;

            if (!currentView.isCliente) {
                void loadSlaRef.current({
                    silent: true,
                });
            }
        };

        socket.on("ticket.created", onTicketCreated);
        socket.on("ticket.customer_replied", onCustomerReplied);
        socket.on("ticket.status_changed", onStatusChanged);

        return () => {
            socket.off("ticket.created", onTicketCreated);
            socket.off("ticket.customer_replied", onCustomerReplied);
            socket.off("ticket.status_changed", onStatusChanged);
        };
    }, []);

    useEffect(() => {
        const intervalId = window.setInterval(() => {
            setNow(Date.now());
        }, 30_000);

        return () => {
            window.clearInterval(intervalId);
        };
    }, []);

    useEffect(() => {
        const intervalId = window.setInterval(() => {
            void loadTicketsRef.current({
                silent: true,
            });
        }, 2 * 60_000);

        return () => {
            window.clearInterval(intervalId);
        };
    }, []);

    useEffect(() => {
        if (isCliente) {
            return;
        }

        const intervalId = window.setInterval(() => {
            void loadSlaRef.current({
                silent: true,
            });
        }, 5 * 60_000);

        return () => {
            window.clearInterval(intervalId);
        };
    }, [isCliente]);

    useEffect(() => {
        void loadTickets();
    }, [
        page,
        pageSize,
        statusFilter,
        priorityFilter,
        assigneeFilter,
        areaFilter,
        empresaFilter,
        dateRange,
        debouncedSearchText,
    ]);

    useEffect(() => {
        if (isCliente) return;

        void loadSla();
    }, [
        dateRange,
        isCliente,
    ]);

    // Cada vez que cambian los filtros, la búsqueda o la paginación, actualizamos los parámetros de la URL para reflejar el estado actual de la aplicación y permitir compartir enlaces con los mismos filtros aplicados. Solo incluimos en los parámetros aquellos filtros que tienen un valor diferente al predeterminado para mantener la URL limpia.
    useEffect(() => {
        const nextParams = new URLSearchParams();

        if (searchText) nextParams.set("search", searchText);
        if (activeTab) nextParams.set("tab", activeTab);
        if (statusFilter) nextParams.set("status", statusFilter);
        if (priorityFilter) nextParams.set("priority", priorityFilter);
        if (assigneeFilter) nextParams.set("assigneeId", String(assigneeFilter));
        if (areaFilter && areaFilter !== "TODAS") nextParams.set("area", areaFilter);
        if (sortOrder !== "recent_first") nextParams.set("sortOrder", sortOrder);
        if (page !== 1) nextParams.set("page", String(page));
        if (pageSize !== 30) nextParams.set("pageSize", String(pageSize));
        if (empresaFilter) nextParams.set("empresaId", String(empresaFilter));

        if (dateRange) {
            nextParams.set("from", dateRange[0]);
            nextParams.set("to", dateRange[1]);
        }

        setSearchParams(nextParams, { replace: true });
    }, [
        searchText,
        activeTab,
        statusFilter,
        priorityFilter,
        assigneeFilter,
        areaFilter,
        sortOrder,
        page,
        pageSize,
        dateRange,
        empresaFilter,
        setSearchParams,
    ]);

    /*
 * Rango de fechas con calendario (RangePicker).
 * dateRange guarda [desde, hasta) en ISO: "hasta" es el inicio del día
 * siguiente al último día elegido, porque el backend filtra con `lt`.
 */
    const hoy = dayjs();
    const presetsRango = [
        { label: "Hoy", value: [hoy.startOf("day"), hoy.endOf("day")] },
        { label: "Ayer", value: [hoy.subtract(1, "day").startOf("day"), hoy.subtract(1, "day").endOf("day")] },
        { label: "Últimos 7 días", value: [hoy.subtract(6, "day").startOf("day"), hoy.endOf("day")] },
        { label: "Últimos 30 días", value: [hoy.subtract(29, "day").startOf("day"), hoy.endOf("day")] },
        { label: "Este mes", value: [hoy.startOf("month"), hoy.endOf("day")] },
        {
            label: "Mes anterior",
            value: [hoy.subtract(1, "month").startOf("month"), hoy.subtract(1, "month").endOf("month")],
        },
    ] as { label: string; value: [dayjs.Dayjs, dayjs.Dayjs] }[];

    const valorRango: [dayjs.Dayjs, dayjs.Dayjs] | null = dateRange
        ? [dayjs(dateRange[0]), dayjs(dateRange[1]).subtract(1, "millisecond")]
        : null;

    const cambiarRango = (desde: dayjs.Dayjs | null, hasta: dayjs.Dayjs | null) => {
        setPage(1);

        if (!desde || !hasta) {
            setDateRange(null);
            return;
        }

        setDateRange([
            desde.startOf("day").toISOString(),
            hasta.add(1, "day").startOf("day").toISOString(),
        ]);
    };

    const crearTicket = async () => {
        if (!form.subject?.trim()) {
            message.warning("El asunto es obligatorio");
            return;
        }

        try {
            setCreatingTicket(true);
            ignoreNextSocketReload.current = true;

            const formData = new FormData();

            if (form.empresaId) formData.append("empresaId", String(form.empresaId));
            if (form.requesterId) formData.append("requesterId", String(form.requesterId));
            if (form.fromEmail) formData.append("fromEmail", form.fromEmail);
            if (form.assigneeId) formData.append("assigneeId", String(form.assigneeId));

            formData.append("subject", form.subject);
            formData.append("message", form.message || "");
            formData.append("priority", form.priority || "NORMAL");

            createFiles.forEach((file) => {
                formData.append("attachments", file);
            });

            await api.post("/helpdesk/tickets", formData);

            message.success("Ticket creado correctamente");
            setDrawerCrear(false);
            setCreateFiles([]);

            setForm({
                empresaId: undefined,
                requesterId: undefined,
                fromEmail: "",
                subject: "",
                message: buildMensajeInicial(),
                priority: "NORMAL",
                assigneeId: undefined,
            });

            await loadTickets();
            if (!isCliente && showResumen) {
                await loadSla();
            }
        } catch (error: any) {
            ignoreNextSocketReload.current = false;

            console.error("❌ Error creando ticket:", {
                status: error?.response?.status,
                data: error?.response?.data,
                message: error?.message,
            });

            const errorMessage =
                error?.response?.data?.detail ||
                error?.response?.data?.message ||
                error?.response?.data?.error ||
                error?.message ||
                "Error al crear ticket";

            notificationApi.error({
                message: "No se pudo crear el ticket",
                description: errorMessage,
                placement: "topRight",
                duration: 6,
            });
        } finally {
            setCreatingTicket(false);
        }
    };

    const handleDelete = (ticketId: number) => {
        setTicketToDelete(ticketId);
        setDeleteModalOpen(true);
    };

    // función confirmar la eliminación de un ticket.
    const confirmDelete = async () => {
        if (!ticketToDelete) {
            return;
        }

        try {
            setDeletingTicket(
                true
            );

            await api.delete(
                `/helpdesk/tickets/${ticketToDelete}`
            );

            message.success(
                "Ticket eliminado correctamente"
            );

            setDeleteModalOpen(
                false
            );

            setTickets(
                (
                    prev
                ) =>
                    prev.filter(
                        (
                            ticket
                        ) =>
                            ticket.id !==
                            ticketToDelete
                    )
            );

            setTicketToDelete(
                null
            );
        } catch (
        error: any
        ) {
            if (
                error?.response
                    ?.status ===
                403
            ) {
                notificationApi.warning({
                    message:
                        "Permiso denegado",

                    description:
                        "No tienes permisos para eliminar tickets.",

                    placement:
                        "topRight",

                    duration:
                        5,
                });

                return;
            }

            message.error(
                error?.response
                    ?.data
                    ?.message ||
                "No se pudo eliminar el ticket"
            );
        } finally {
            setDeletingTicket(
                false
            );
        }
    };

    // Función para cerrar múltiples tickets seleccionados a la vez.
    const bulkClose = async () => {
        if (!selectedTickets.length) return;

        try {
            await api.patch("/helpdesk/tickets/bulk", {
                ticketIds: selectedTickets,
                status: "CLOSED",
            });

            message.success("Tickets cerrados correctamente");

            setSelectedTickets([]);

            // Actualiza la campana para quitar recordatorios cancelados.
            actualizarCampanaRecordatorios();

            await loadTickets();

            if (!isCliente && showResumen) {
                await loadSla();
            }
        } catch (error: any) {
            message.error(
                error?.response?.data?.message ||
                "Error al cerrar tickets"
            );
        }
    };

    const bulkPending = async () => {
        if (!selectedTickets.length) return;

        try {
            await api.patch("/helpdesk/tickets/bulk", {
                ticketIds: selectedTickets,
                status: "PENDING",
            });

            message.success(
                "Tickets marcados como pendientes. Se crearon recordatorios automáticos."
            );

            setSelectedTickets([]);

            // Actualiza la campana para mostrar los nuevos recordatorios.
            actualizarCampanaRecordatorios();

            await loadTickets();

            if (!isCliente && showResumen) {
                await loadSla();
            }
        } catch (error: any) {
            message.error({
                content:
                    error?.response?.data?.message ||
                    "Error al marcar tickets como pendientes",
                duration: 6,
            });
        }
    };

    const handlePendingTicket = async (ticketId: number) => {
        try {
            ignoreNextSocketReload.current = true;

            await api.patch(`/helpdesk/tickets/${ticketId}`, {
                status: "PENDING",
            });

            message.success(
                "Ticket marcado como pendiente. Se creó un recordatorio automático."
            );

            // Actualiza la campana para mostrar el nuevo recordatorio sin esperar el polling.
            actualizarCampanaRecordatorios();

            await loadTickets();

            if (!isCliente && showResumen) {
                await loadSla();
            }
        } catch (error: any) {
            ignoreNextSocketReload.current = false;

            message.error({
                content:
                    error?.response?.data?.message ||
                    "No se pudo marcar el ticket como pendiente",
                duration: 6,
            });
        }
    };

    const handleCloseTicket = async (ticketId: number) => {
        try {
            ignoreNextSocketReload.current = true;

            setTickets((prev) =>
                prev.map((ticket) =>
                    ticket.id === ticketId
                        ? { ...ticket, status: "CLOSED" }
                        : ticket
                )
            );

            await api.patch(`/helpdesk/tickets/${ticketId}`, {
                status: "CLOSED",
            });

            message.success("Ticket cerrado correctamente");

            // Si el ticket tenía recordatorio automático por PENDING,
            // la campana se actualiza para quitarlo.
            actualizarCampanaRecordatorios();

            await loadTickets();

            if (!isCliente && showResumen) {
                await loadSla();
            }
        } catch {
            ignoreNextSocketReload.current = false;

            message.error("No se pudo cerrar el ticket");

            await loadTickets();

            if (!isCliente && showResumen) {
                await loadSla();
            }
        }
    };

    const bulkAssign = () => {
        if (!selectedTickets.length) return;
        setSelectedTechnicianId(null);
        setBulkAssignModalOpen(true);
    };

    // Esta función se llama al confirmar la asignación masiva de tickets a un técnico seleccionado. Envía la solicitud a la API para actualizar el campo assigneeId de los tickets seleccionados, luego recarga la lista de tickets y el resumen de SLA para reflejar los cambios.
    const handleBulkAssignConfirm = async () => {
        if (!selectedTechnicianId) {
            message.warning("Selecciona un técnico");
            return;
        }

        try {
            await api.patch("/helpdesk/tickets/bulk", {
                ticketIds: selectedTickets,
                assigneeId: selectedTechnicianId,
            });

            message.success("Tickets asignados correctamente");

            setSelectedTickets([]);
            setBulkAssignModalOpen(false);
            setSelectedTechnicianId(null);

            await loadTickets();

            if (!isCliente && showResumen) {
                await loadSla();
            }
        } catch (error: any) {
            console.error("❌ Error asignación masiva:", {
                status: error?.response?.status,
                data: error?.response?.data,
                message: error?.message,
            });

            const backendMessage =
                error?.response?.data?.message ||
                error?.message ||
                "Error al asignar tickets";

            if (error?.response?.status === 403) {
                notificationApi.warning({
                    message: "Permiso denegado",
                    description: backendMessage,
                    placement: "topRight",
                    duration: 5,
                });

                return;
            }

            message.error(backendMessage);
        }
    };

    const bulkMerge = () => {
        if (selectedTickets.length < 2) {
            message.warning("Selecciona al menos 2 tickets para fusionar");
            return;
        }
        setSelectedMainTicketId(null);
        setBulkMergeModalOpen(true);
    };

    // Esta función se llama al confirmar la fusión masiva de tickets. Envía la solicitud a la API para fusionar los tickets seleccionados en un ticket principal, luego recarga la lista de tickets y el resumen de SLA para reflejar los cambios. También muestra mensajes de éxito o error según corresponda.
    const handleBulkMergeConfirm = async () => {
        if (!selectedMainTicketId) {
            message.warning("Debes seleccionar un ticket principal");
            return;
        }

        try {
            const { data } = await api.post("/helpdesk/tickets/bulk-merge", {
                mainTicketId: selectedMainTicketId,
                ticketIds: selectedTickets,
            });

            if (!data?.ok) {
                message.error(data?.message || "Error al fusionar tickets");
                return;
            }

            message.success("Tickets fusionados correctamente");
            setSelectedTickets([]);
            setBulkMergeModalOpen(false);
            setSelectedMainTicketId(null);
            await loadTickets();
        } catch (error: any) {
            message.error(
                error?.response?.data?.message || "Error al fusionar tickets"
            );
        }
    };

    const toggleSelectTicket = (ticketId: number, checked: boolean) => {
        setSelectedTickets((prev) =>
            checked ? [...new Set([...prev, ticketId])] : prev.filter((id) => id !== ticketId)
        );
    };

    const toggleSelectAllVisible = (checked: boolean) => {
        if (!checked) {
            setSelectedTickets([]);
            return;
        }
        setSelectedTickets(filteredTickets.map((t) => t.id));
    };

    const getSlaStatus = (value = 0) => {
        if (value >= 90) {
            return { color: "green" };
        }
        if (value >= 70) {
            return { color: "gold" };
        }
        return { color: "red" };
    };

    const assignTicketInline = async (
        ticketId: number,
        assigneeId?: number
    ) => {
        try {
            await api.patch(`/helpdesk/tickets/${ticketId}`, {
                assigneeId: assigneeId ?? null,
            });

            const tecnicoSeleccionado = assigneeId
                ? tecnicos.find(
                    (tecnico) =>
                        tecnico.id_tecnico === assigneeId
                )
                : undefined;

            setTickets((prev) =>
                prev.map((ticket) =>
                    ticket.id === ticketId
                        ? {
                            ...ticket,
                            assignee: tecnicoSeleccionado
                                ? {
                                    id_tecnico:
                                        tecnicoSeleccionado.id_tecnico,
                                    nombre:
                                        tecnicoSeleccionado.nombre,
                                }
                                : undefined,
                        }
                        : ticket
                )
            );

            message.success(
                assigneeId
                    ? "Técnico asignado correctamente"
                    : "Asignación eliminada correctamente"
            );

            if (!isCliente && showResumen) {
                void loadSla();
            }
        } catch (error: any) {
            console.error("❌ Error asignando técnico:", {
                status: error?.response?.status,
                data: error?.response?.data,
                message: error?.message,
            });

            const backendMessage =
                error?.response?.data?.message ||
                error?.message ||
                "No se pudo asignar el técnico";

            if (error?.response?.status === 403) {
                notificationApi.warning({
                    message: "Permiso denegado",
                    description: backendMessage,
                    placement: "topRight",
                    duration: 5,
                });
            } else {
                message.error(backendMessage);
            }

            await loadTickets();
        }
    };

    // Renderizamos el componente principal con el resumen de SLA, los filtros, la lista de tickets y las acciones disponibles. Utilizamos componentes de Ant Design para la interfaz y aplicamos estilos personalizados para mejorar la apariencia.
    return (
        <div className="min-h-screen bg-gray-50">
            {notificationContextHolder}
            <div className="max-w-[1400px] mx-auto px-4 md:px-6 py-4">
                <div className="mb-5 space-y-2">
                    <div className="flex justify-between items-center mb-4">

                        {!isCliente && (
                            <Button onClick={() => setShowResumen(v => !v)}>
                                {showResumen ? "Ocultar resumen" : "Mostrar resumen"}
                            </Button>
                        )}

                        <Space>
                            {/* Solo roles internos pueden crear tickets desde el panel */}
                            {!isCliente && (
                                <Button
                                    type="primary"
                                    icon={<PlusOutlined />}
                                    disabled={creatingTicket}
                                    onClick={() => {
                                        setForm({
                                            empresaId: undefined,
                                            requesterId: undefined,
                                            subject: "",
                                            message: buildMensajeInicial(),
                                            fromEmail: "",
                                            priority: "NORMAL",
                                            assigneeId: undefined,
                                        });
                                        setCreateFiles([]);
                                        setDrawerCrear(true);
                                    }}
                                    size="large"
                                >
                                    Nuevo Ticket
                                </Button>
                            )}

                            <Button
                                icon={<ReloadOutlined />}
                                onClick={() => {
                                    void loadTickets();

                                    if (!isCliente) {
                                        void loadSla();
                                    }
                                }}
                            />

                            {/* Configuración solo para internos */}
                            {!isCliente && (
                                <Dropdown menu={{ items: configMenuItems }} trigger={["click"]}>
                                    <Button icon={<SettingOutlined />} title="Configuración" />
                                </Dropdown>
                            )}
                        </Space>
                    </div>

                    {/* Resumen de SLA con tarjetas o etiquetas según la preferencia del usuario, mostrando el total de tickets, abiertos, cerrados, urgentes y el cumplimiento de los SLA de primera respuesta y resolución. Se utilizan colores e íconos para facilitar la visualización del estado de los tickets y el rendimiento del equipo. */}
                    {!isCliente && showResumen && (
                        <Row gutter={[16, 16]} className="mb-6">
                            <Col span={6}>
                                <Card size="small" className="border-l-4 border-l-blue-500">
                                    <div className="flex justify-between items-center">
                                        <div>
                                            <div className="text-gray-500">Total</div>
                                            <div className="text-2xl font-bold">
                                                {Object.values(statusCounts).reduce((a, b) => a + b, 0)}
                                            </div>
                                        </div>
                                        <MessageOutlined className="text-blue-500 text-xl" />
                                    </div>
                                </Card>
                            </Col>

                            <Col span={6}>
                                <Card size="small" className="border-l-4 border-l-orange-500">
                                    <div className="flex justify-between items-center">
                                        <div>
                                            <div className="text-gray-500">Abiertos</div>
                                            <div className="text-2xl font-bold">{getTicketCount("OPEN")}</div>
                                        </div>
                                        <ClockCircleOutlined className="text-orange-500 text-xl" />
                                    </div>
                                </Card>
                            </Col>

                            <Col span={6}>
                                <Card size="small" className="border-l-4 border-l-green-500">
                                    <div className="flex justify-between items-center">
                                        <div>
                                            <div className="text-gray-500">Cerrados</div>
                                            <div className="text-2xl font-bold">{getTicketCount("CLOSED")}</div>
                                        </div>
                                        <CheckCircleOutlined className="text-green-500 text-xl" />
                                    </div>
                                </Card>
                            </Col>

                            <Col span={6}>
                                <Card size="small" className="border-l-4 border-l-red-500">
                                    <div className="flex justify-between items-center">
                                        <div>
                                            <div className="text-gray-500">Urgentes</div>
                                            <div className="text-2xl font-bold">
                                                {tickets.filter((t) => t.priority === "URGENT" || t.priority === "HIGH").length}
                                            </div>
                                        </div>
                                        <ExclamationCircleOutlined className="text-red-500 text-xl" />
                                    </div>
                                </Card>
                            </Col>

                            <Col span={6}>
                                <SlaCard
                                    title="SLA global 1ra respuesta"
                                    icon={<ClockCircleOutlined className="text-xl" />}
                                    compliance={slaSummary?.firstResponse?.compliance ?? 0}
                                    breached={slaSummary?.firstResponse?.breached ?? 0}
                                    pending={slaSummary?.firstResponse?.pending ?? 0}
                                    total={slaSummary?.firstResponse?.total ?? 0}
                                    avgMinutes={slaSummary?.firstResponse?.avgMinutes}
                                    color="#06b6d4"
                                    loading={loadingSla}
                                />
                            </Col>

                            <Col span={6}>
                                <SlaCard
                                    title="SLA global cierre"
                                    icon={<CheckCircleOutlined className="text-xl" />}
                                    compliance={slaSummary?.resolution?.compliance ?? 0}
                                    breached={slaSummary?.resolution?.breached ?? 0}
                                    pending={slaSummary?.resolution?.pending ?? 0}
                                    total={slaSummary?.resolution?.total ?? 0}
                                    avgMinutes={slaSummary?.resolution?.avgMinutes}
                                    color="#10b981"
                                    loading={loadingSla}
                                />
                            </Col>
                        </Row>
                    )} {!isCliente && !showResumen && (
                        <div className="mb-4 flex flex-wrap gap-2">
                            <Tag color="blue">Total: {Object.values(statusCounts).reduce((a, b) => a + b, 0)}</Tag>
                            <Tag color="orange">Abiertos: {getTicketCount("OPEN")}</Tag>
                            <Tag color="green">Cerrados: {getTicketCount("CLOSED")}</Tag>
                            <Tag color="red">
                                Urgentes: {tickets.filter((t) => t.priority === "URGENT" || t.priority === "HIGH").length}
                            </Tag>
                            <Tag color={getSlaStatus(slaSummary?.firstResponse?.compliance ?? 0).color}>
                                SLA global 1ra resp: {slaSummary?.firstResponse?.compliance ?? 0}%
                            </Tag>
                            <Tag color={getSlaStatus(slaSummary?.resolution?.compliance ?? 0).color}>
                                SLA global cierre: {slaSummary?.resolution?.compliance ?? 0}%
                            </Tag>
                        </div>
                    )}
                </div>

                {/* Filtros de búsqueda y segmentación de tickets por estado, prioridad, asignado y área, además de botones para filtrar por rangos de fecha predefinidos como hoy, últimos 7 días y este mes. También se incluye un campo de búsqueda para buscar por texto en el asunto, empresa, solicitante, email o ID del ticket. */}
                <Card className="mb-4 rounded-3xl border-0 shadow-sm">
                    <div className="flex flex-col gap-3">
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                            <div className="flex-1">
                                <Input
                                    placeholder="Buscar por asunto, empresa, solicitante o ID..."
                                    prefix={<SearchOutlined />}
                                    value={searchText}
                                    onChange={(e) => setSearchText(e.target.value)}
                                    onPressEnter={() => {
                                        setPage(1);
                                        setDebouncedSearchText(searchText.trim());
                                    }}
                                    size="large"
                                    className="rounded-xl"
                                />
                            </div>

                            <Space wrap>
                                {/* Estado — visible para todos */}
                                <Select
                                    placeholder="Estado"
                                    allowClear
                                    style={{ width: 140 }}
                                    value={statusFilter}
                                    onChange={(value) => {
                                        setPage(1);

                                        if (!value) {
                                            setActiveTab("ALL");
                                            setStatusFilter(undefined);
                                            return;
                                        }

                                        setActiveTab(value);
                                        setStatusFilter(value);
                                    }}
                                    options={[
                                        { value: "NEW", label: "Nuevo" },
                                        { value: "OPEN", label: "Abierto" },
                                        { value: "PENDING", label: "Pendiente" },
                                        { value: "CLOSED", label: "Cerrado" },
                                    ]}
                                />

                                {/* Filtros solo para roles internos */}
                                {!isCliente && (
                                    <>
                                        <Select
                                            placeholder="Empresa"
                                            allowClear
                                            showSearch
                                            optionFilterProp="label"
                                            style={{ width: 220 }}
                                            value={empresaFilter}
                                            onChange={(value) => {
                                                setPage(1);
                                                setEmpresaFilter(value);
                                            }}
                                            options={empresas.map((e) => ({
                                                value: e.id_empresa,
                                                label: e.nombre,
                                            }))}
                                        />
                                        <Select
                                            placeholder="Prioridad"
                                            allowClear
                                            style={{ width: 140 }}
                                            value={priorityFilter}
                                            onChange={(value) => {
                                                setPage(1);
                                                setPriorityFilter(value);
                                            }}
                                            options={[
                                                { value: "LOW", label: "Baja" },
                                                { value: "NORMAL", label: "Media" },
                                                { value: "HIGH", label: "Alta" },
                                                { value: "URGENT", label: "Urgente" },
                                            ]}
                                        />
                                        <Select
                                            placeholder="Asignado a"
                                            allowClear
                                            style={{ width: 180 }}
                                            value={assigneeFilter}
                                            onChange={(value) => {
                                                setPage(1);
                                                setAssigneeFilter(value);
                                            }}
                                            options={tecnicos.map((t) => ({
                                                value: t.id_tecnico,
                                                label: t.nombre,
                                            }))}
                                        />
                                        <Select
                                            style={{ width: 170 }}
                                            value={areaFilter}
                                            onChange={(value) => {
                                                setPage(1);
                                                setAreaFilter(value);
                                            }}
                                            options={AREA_OPTIONS}
                                        />
                                        <Select
                                            style={{ width: 190 }}
                                            value={sortOrder}
                                            onChange={setSortOrder}
                                            options={[
                                                { value: "recent_first", label: "Más recientes primero" },
                                                { value: "old_first", label: "Más antiguos primero" },
                                            ]}
                                        />
                                    </>
                                )}
                            </Space>
                        </div>

                        {/* Rangos de fecha — visibles para todos */}
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm text-slate-500">Última actividad:</span>
                            <DatePicker.RangePicker
                                value={valorRango}
                                onChange={(valores) =>
                                    cambiarRango(valores?.[0] ?? null, valores?.[1] ?? null)
                                }
                                presets={presetsRango}
                                format="DD-MM-YYYY"
                                allowClear
                                placeholder={["Desde", "Hasta"]}
                            />
                        </div>
                    </div>
                </Card>

                <div className="mt-5 mb-4 flex flex-wrap items-center gap-5">
                    <Badge count={getTicketCount("all")}>
                        <Button
                            type={activeTab === "ALL" ? "primary" : "default"}
                            onClick={() => changeTab("ALL")}
                        >
                            Todos
                        </Button>
                    </Badge>

                    <Badge count={getTicketCount("NEW")}>
                        <Button
                            type={activeTab === "NEW" ? "primary" : "default"}
                            onClick={() => changeTab("NEW")}
                        >
                            Nuevos
                        </Button>
                    </Badge>

                    <Badge count={getTicketCount("OPEN")}>
                        <Button
                            type={activeTab === "OPEN" ? "primary" : "default"}
                            onClick={() => changeTab("OPEN")}
                        >
                            Abiertos
                        </Button>
                    </Badge>

                    {/*  Agregar esto */}
                    <Badge count={getTicketCount("PENDING")}>
                        <Button
                            type={activeTab === "PENDING" ? "primary" : "default"}
                            onClick={() => changeTab("PENDING")}
                        >
                            Pendientes
                        </Button>
                    </Badge>

                    <Badge count={getTicketCount("CLOSED")}>
                        <Button
                            type={activeTab === "CLOSED" ? "primary" : "default"}
                            onClick={() => changeTab("CLOSED")}
                        >
                            Cerrados
                        </Button>
                    </Badge>

                    {newTicketsCount > 0 && (
                        <Button
                            type="primary"
                            shape="round"
                            icon={<BellOutlined />}
                            onClick={() => {
                                setNewTicketsCount(0);

                                void loadTickets();

                                if (!isCliente && showResumen) {
                                    void loadSla();
                                }
                            }}
                        >
                            {newTicketsCount} nuevo{newTicketsCount > 1 ? "s" : ""} ticket{newTicketsCount > 1 ? "s" : ""}
                        </Button>
                    )}
                </div>

                {!isCliente && selectedTickets.length > 0 && (
                    <Card className="mb-4 rounded-3xl border-0 shadow-sm">
                        <div className="flex justify-between items-center gap-4 flex-wrap">
                            <div className="font-medium">
                                {selectedTickets.length} ticket(s) seleccionados
                            </div>

                            <Space wrap>
                                <Button onClick={bulkAssign}>Asignar</Button>

                                <Button onClick={bulkPending}>
                                    Marcar pendiente
                                </Button>

                                <Button onClick={bulkMerge}>Fusionar</Button>

                                <Button danger onClick={bulkClose}>
                                    Cerrar
                                </Button>
                            </Space>
                        </div>
                    </Card>
                )}

                <Card>
                    {/* Checkbox selección múltiple — solo internos */}
                    {!isCliente && (
                        <div className="mb-4 flex items-center gap-3">
                            <input
                                type="checkbox"
                                checked={
                                    filteredTickets.length > 0 &&
                                    filteredTickets.every((t) => selectedTickets.includes(t.id))
                                }
                                onChange={(e) => toggleSelectAllVisible(e.target.checked)}
                            />
                            <span className="text-sm text-gray-500">Seleccionar visibles</span>
                        </div>
                    )}

                    {loading ? (
                        <div className="py-16 flex justify-center">
                            <Spin size="large" />
                        </div>
                    ) : filteredTickets.length === 0 ? (
                        <div className="py-16 text-center text-gray-500">
                            No se encontraron tickets
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {filteredTickets.map((ticket) => {
                                const activityMeta = getTicketActivityMeta(ticket);
                                const activityText = getTicketActivityText(ticket);

                                const firstResponseStatus = getLiveSlaStatus(
                                    ticket.sla?.firstResponse,
                                    now
                                );

                                const resolutionStatus = getLiveSlaStatus(
                                    ticket.sla?.resolution,
                                    now
                                );

                                const firstResponseRemaining = getLiveRemainingMinutes(
                                    ticket.sla?.firstResponse,
                                    now
                                );

                                const resolutionRemaining = getLiveRemainingMinutes(
                                    ticket.sla?.resolution,
                                    now
                                );

                                const menuItems: MenuProps["items"] = isCliente ? [] : [
                                    {
                                        key: "pending",
                                        label: <span className="text-amber-600">Marcar como pendiente</span>,
                                        icon: <ClockCircleOutlined style={{ color: "#d97706" }} />,
                                        disabled: ticket.status === "PENDING",
                                        onClick: ({ domEvent }) => {
                                            domEvent.stopPropagation();
                                            handlePendingTicket(ticket.id);
                                        },
                                    },
                                    {
                                        key: "close",
                                        label: <span className="text-orange-500">Cerrar ticket</span>,
                                        icon: <CheckCircleOutlined style={{ color: "#f97316" }} />,
                                        disabled: ticket.status === "CLOSED",
                                        onClick: ({ domEvent }) => {
                                            domEvent.stopPropagation();
                                            handleCloseTicket(ticket.id);
                                        },
                                    },
                                    { type: "divider" },
                                    {
                                        key: "delete",

                                        disabled:
                                            !isAdminLike,

                                        icon:
                                            isAdminLike
                                                ? (
                                                    <DeleteOutlined
                                                        style={{
                                                            color:
                                                                "#ef4444",
                                                        }}
                                                    />
                                                )
                                                : (
                                                    <LockOutlined />
                                                ),

                                        label: (
                                            <span
                                                className={
                                                    isAdminLike
                                                        ? "text-red-500"
                                                        : "text-slate-400"
                                                }
                                                title={
                                                    isAdminLike
                                                        ? "Eliminar ticket"
                                                        : "Esta acción requiere permisos de administrador"
                                                }
                                            >
                                                {isAdminLike
                                                    ? "Eliminar"
                                                    : "Eliminar · Sin permisos"}
                                            </span>
                                        ),

                                        onClick: ({ domEvent }) => {
                                            domEvent.stopPropagation();

                                            if (!isAdminLike) {
                                                return;
                                            }

                                            handleDelete(
                                                ticket.id
                                            );
                                        },
                                    },
                                ];

                                // Renderizamos cada ticket como una tarjeta con información relevante como el estado, prioridad, asunto, empresa, solicitante, asignado y actividad reciente. También incluimos un menú de acciones para eliminar el ticket y la posibilidad de seleccionar múltiples tickets para acciones masivas. Al hacer clic en la tarjeta, se navega a la vista detallada del ticket.
                                return (
                                    <div
                                        key={ticket.id}
                                        className="rounded-2xl border border-gray-200 bg-white px-5 py-5 hover:shadow-sm transition"
                                    >
                                        <div className="flex items-start gap-3">
                                            {!isCliente && (
                                                <input
                                                    type="checkbox"
                                                    checked={selectedTickets.includes(ticket.id)}
                                                    onChange={(e) =>
                                                        toggleSelectTicket(ticket.id, e.target.checked)
                                                    }
                                                    onClick={(e) => e.stopPropagation()}
                                                />
                                            )}

                                            <div className="flex-1 min-w-0">
                                                <div
                                                    className="cursor-pointer"
                                                    onClick={() => navigate(`/helpdesk/tickets/${ticket.id}?${searchParams.toString()}`)}
                                                >
                                                    <div className="flex items-start justify-between gap-4">
                                                        <div className="min-w-0">
                                                            <div className="flex items-center gap-2 flex-wrap mb-2">
                                                                <Tag color="blue" className="m-0">
                                                                    {TICKET_STATUS_LABEL[ticket.status] ?? ticket.status}
                                                                </Tag>

                                                                <span className="text-[15px] font-semibold text-slate-900 leading-snug">
                                                                    {PRIORITY_ICONS[
                                                                        ticket.priority as keyof typeof PRIORITY_ICONS
                                                                    ]}{" "}
                                                                    {ticket.subject}
                                                                </span>

                                                                <span className="text-sm text-gray-500">
                                                                    #{ticket.id}
                                                                </span>
                                                            </div>

                                                            <div className="text-sm text-slate-500 flex items-center gap-2 flex-wrap mt-1">
                                                                <span>{ticket.empresa?.nombre ?? "SIN CLASIFICAR"}</span>
                                                                <span>·</span>
                                                                <span>{ticket.requester?.nombre ?? ticket.fromEmail ?? "Sin solicitante"}</span>
                                                            </div>

                                                            <div className="flex items-center gap-2 flex-wrap mt-2">
                                                                <Tag icon={activityMeta.icon} color={activityMeta.color} className="m-0">
                                                                    {activityMeta.label}
                                                                </Tag>

                                                                {!isCliente && ticket.aiSummary && (
                                                                    <Tooltip
                                                                        title={<ResumenIaTooltip resumen={ticket.aiSummary} detalle={ticket.aiSummaryDetalle} />}
                                                                        placement="bottomLeft"
                                                                        overlayStyle={{ maxWidth: 420 }}
                                                                    >
                                                                        <Tag color="blue" icon={<RobotOutlined />} className="m-0 cursor-help">
                                                                            Resumen del Ticket
                                                                        </Tag>
                                                                    </Tooltip>
                                                                )}

                                                                {!isCliente && ticket.aiNoTicket && ticket.status !== "CLOSED" && (
                                                                    <Tag
                                                                        color="orange"
                                                                        className="m-0"
                                                                        title={ticket.aiNoTicketMotivo ?? "La IA cree que este correo no necesita atención de soporte."}
                                                                    >
                                                                        Posible no-ticket
                                                                        {ticket.aiNoTicketTipo
                                                                            ? ` · ${TIPO_NO_TICKET_LABEL[ticket.aiNoTicketTipo] ?? ticket.aiNoTicketTipo}`
                                                                            : ""}
                                                                    </Tag>
                                                                )}

                                                                {activityText && (
                                                                    <span className="text-[13px] text-gray-500 flex items-center gap-1">
                                                                        {activityText.icon}
                                                                        {activityText.text}
                                                                    </span>
                                                                )}

                                                                {ticket.sla?.waitingAssignment ? (
                                                                    <Tag color="default" className="m-0">
                                                                        SLA pausado: sin asignar
                                                                    </Tag>
                                                                ) : (
                                                                    <>
                                                                        {ticket.sla?.paused && (
                                                                            <Tag color="purple" className="m-0">
                                                                                SLA pausado: pendiente
                                                                            </Tag>
                                                                        )}

                                                                        {ticket.sla?.firstResponse && (
                                                                            <Tag
                                                                                color={slaColor(firstResponseStatus)}
                                                                                className="m-0"
                                                                            >
                                                                                1ra resp: {slaLabel(firstResponseStatus)}
                                                                                {!ticket.sla.firstResponse.at &&
                                                                                    (ticket.sla.paused
                                                                                        ? " · pausado"
                                                                                        : formatRemainingSla(firstResponseRemaining))}
                                                                            </Tag>
                                                                        )}

                                                                        {ticket.sla?.resolution && (
                                                                            <Tag
                                                                                color={slaColor(resolutionStatus)}
                                                                                className="m-0"
                                                                            >
                                                                                Cierre: {slaLabel(resolutionStatus)}
                                                                                {!ticket.sla.resolution.at &&
                                                                                    (ticket.sla.paused
                                                                                        ? " · pausado"
                                                                                        : formatRemainingSla(resolutionRemaining))}
                                                                            </Tag>
                                                                        )}
                                                                    </>
                                                                )}
                                                            </div>
                                                        </div>

                                                        <div className="flex items-center gap-2 shrink-0">

                                                            {!isCliente ? (
                                                                <Select
                                                                    size="small"
                                                                    allowClear
                                                                    placeholder="Sin asignar"
                                                                    value={ticket.assignee?.id_tecnico}
                                                                    style={{ width: 170 }}
                                                                    options={tecnicos.map((t) => ({
                                                                        value: t.id_tecnico,
                                                                        label: t.nombre,
                                                                    }))}
                                                                    onClick={(e) => e.stopPropagation()}
                                                                    onChange={(value) => assignTicketInline(ticket.id, value)}
                                                                />
                                                            ) : (
                                                                // Cliente solo ve el nombre del asignado como texto
                                                                ticket.assignee && (
                                                                    <span className="text-sm text-slate-500 px-2">
                                                                        {ticket.assignee.nombre}
                                                                    </span>
                                                                )
                                                            )}

                                                            {!isCliente && (
                                                                <Dropdown menu={{ items: menuItems }} trigger={["click"]}>
                                                                    <Button
                                                                        type="text"
                                                                        icon={<MoreOutlined />}
                                                                        onClick={(e) => e.stopPropagation()}
                                                                    />
                                                                </Dropdown>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    <div className="mt-4 flex justify-end">
                        <Pagination
                            current={page}
                            pageSize={pageSize}
                            total={totalTickets}
                            showSizeChanger
                            onChange={(newPage, newPageSize) => {
                                setPage(newPage);
                                setPageSize(newPageSize);
                            }}
                        />
                    </div>
                </Card>

                {/* ===== MODALES ===== */}
                <DeleteTicketModal
                    open={deleteModalOpen}
                    loading={deletingTicket}
                    onConfirm={confirmDelete}
                    onCancel={() => { setDeleteModalOpen(false); setTicketToDelete(null); }}
                />

                <BulkAssignModal
                    open={bulkAssignModalOpen}
                    ticketCount={selectedTickets.length}
                    tecnicos={tecnicos}
                    selectedTechnicianId={selectedTechnicianId}
                    onChange={setSelectedTechnicianId}
                    onConfirm={handleBulkAssignConfirm}
                    onCancel={() => { setBulkAssignModalOpen(false); setSelectedTechnicianId(null); }}
                />

                <BulkMergeModal
                    open={bulkMergeModalOpen}
                    selectedTickets={selectedTickets}
                    tickets={tickets}
                    selectedMainTicketId={selectedMainTicketId}
                    onChange={setSelectedMainTicketId}
                    onConfirm={handleBulkMergeConfirm}
                    onCancel={() => { setBulkMergeModalOpen(false); setSelectedMainTicketId(null); }}
                />

                {/* ===== DRAWERS ===== */}
                <CrearTicketDrawer
                    open={drawerCrear}
                    form={form}
                    empresas={empresas}
                    solicitantes={solicitantes}
                    tecnicos={tecnicos}
                    creating={creatingTicket}
                    files={createFiles}
                    onFilesChange={setCreateFiles}
                    onClose={() => {
                        if (creatingTicket) return;
                        setCreateFiles([]);
                        setDrawerCrear(false);
                    }}
                    onSubmit={crearTicket}
                    onFormChange={setForm}
                    onEmpresaChange={loadSolicitantes}
                />
            </div>
        </div>
    );
}