// src/host/ServiciosPage.tsx
// Catálogo de servicios (ServicioGestioo): listado con búsqueda y filtros,
// crear/editar (categoría obligatoria), desactivar/reactivar y eliminar
// (solo si el servicio no está en órdenes de taller).
import { useCallback, useEffect, useMemo, useState } from "react";
import {
    Wrench,
    Plus,
    Search,
    Pencil,
    Power,
    RotateCcw,
    Trash2,
    ChevronLeft,
    ChevronRight,
} from "lucide-react";

import { http } from "../service/http";
import NewServicioModal from "../components/modals-cotizaciones/NewServicio";
import EditServicioModal from "../components/modals-cotizaciones/EditServicio";

interface Servicio {
    id: number;
    nombre: string;
    descripcion?: string | null;
    categoria?: string | null;
    precio?: number | null;
    duracionHoras?: number | null;
    activo?: boolean;
}

type EstadoFiltro = "activos" | "inactivos" | "todos";

const POR_PAGINA = 20;
const SIN_CATEGORIA = "Sin categoría";

function codigoServicio(id: number) {
    return `SERV-${String(id).padStart(4, "0")}`;
}

function formatoCLP(valor?: number | null) {
    return `$${Math.round(Number(valor ?? 0)).toLocaleString("es-CL")}`;
}

function normalizarTexto(texto: string) {
    return texto
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}

export default function ServiciosPage() {
    const [servicios, setServicios] = useState<Servicio[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);

    const [query, setQuery] = useState("");
    const [categoriaFiltro, setCategoriaFiltro] = useState("Todas");
    const [estadoFiltro, setEstadoFiltro] = useState<EstadoFiltro>("activos");
    const [pagina, setPagina] = useState(1);

    const [showNuevo, setShowNuevo] = useState(false);
    const [servicioAEditar, setServicioAEditar] = useState<Servicio | null>(null);

    const [notification, setNotification] = useState<{
        type: "success" | "error";
        message: string;
    } | null>(null);

    const showNotification = useCallback(
        (type: "success" | "error", message: string) => {
            setNotification({ type, message });
            setTimeout(() => setNotification(null), 3500);
        },
        []
    );

    const loadServicios = useCallback(async () => {
        setIsLoading(true);
        try {
            const res = await http.get("/servicios-gestioo");
            const lista: Servicio[] = res.data?.data ?? [];
            setServicios(lista.map((s) => ({ ...s, activo: s.activo !== false })));
        } catch (err) {
            console.error("❌ Error cargando servicios", err);
            showNotification("error", "No se pudieron cargar los servicios");
        } finally {
            setIsLoading(false);
        }
    }, [showNotification]);

    useEffect(() => {
        void loadServicios();
    }, [loadServicios]);

    const activos = useMemo(
        () => servicios.filter((s) => s.activo !== false),
        [servicios]
    );

    // Categorías reales (para el filtro y las sugerencias del formulario)
    const categorias = useMemo(() => {
        const set = new Set<string>();
        servicios.forEach((s) => {
            const c = (s.categoria ?? "").trim();
            if (c) set.add(c);
        });
        return [...set].sort((a, b) => a.localeCompare(b, "es"));
    }, [servicios]);

    const filtrados = useMemo(() => {
        let lista = servicios;

        if (estadoFiltro === "activos") {
            lista = lista.filter((s) => s.activo !== false);
        } else if (estadoFiltro === "inactivos") {
            lista = lista.filter((s) => s.activo === false);
        }

        if (categoriaFiltro !== "Todas") {
            lista = lista.filter(
                (s) => ((s.categoria ?? "").trim() || SIN_CATEGORIA) === categoriaFiltro
            );
        }

        const q = normalizarTexto(query.trim());
        if (q) {
            lista = lista.filter((s) =>
                normalizarTexto(
                    `${s.nombre} ${s.descripcion ?? ""} ${s.categoria ?? ""} ${codigoServicio(s.id)} ${s.id}`
                ).includes(q)
            );
        }

        return [...lista].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
    }, [servicios, estadoFiltro, categoriaFiltro, query]);

    const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
    const paginaActual = Math.min(pagina, totalPaginas);
    const visibles = filtrados.slice(
        (paginaActual - 1) * POR_PAGINA,
        paginaActual * POR_PAGINA
    );

    /* ================= ACCIONES ================= */

    const handleCrear = async (data: any) => {
        setIsSaving(true);
        try {
            await http.post("/servicios-gestioo", data);
            showNotification("success", "Servicio creado");
            setShowNuevo(false);
            await loadServicios();
        } catch (err: any) {
            console.error("❌ Error creando servicio", err);
            showNotification("error", err?.response?.data?.error || "No se pudo crear el servicio");
        } finally {
            setIsSaving(false);
        }
    };

    const handleEditar = async (data: any) => {
        if (!servicioAEditar) return;
        setIsSaving(true);
        try {
            await http.put(`/servicios-gestioo/${servicioAEditar.id}`, data);
            showNotification("success", "Servicio actualizado");
            setServicioAEditar(null);
            await loadServicios();
        } catch (err: any) {
            console.error("❌ Error editando servicio", err);
            showNotification("error", err?.response?.data?.error || "No se pudo actualizar el servicio");
        } finally {
            setIsSaving(false);
        }
    };

    const cambiarActivo = async (s: Servicio, activo: boolean) => {
        setIsSaving(true);
        try {
            await http.patch(`/servicios-gestioo/${s.id}/activo`, { activo });
            showNotification(
                "success",
                activo
                    ? "Servicio reactivado"
                    : "Servicio desactivado: ya no aparece en cotizaciones nuevas"
            );
            await loadServicios();
        } catch (err: any) {
            console.error("❌ Error cambiando estado del servicio", err);
            showNotification("error", err?.response?.data?.error || "No se pudo cambiar el estado");
        } finally {
            setIsSaving(false);
        }
    };

    const handleToggleActivo = (s: Servicio) => {
        const activar = s.activo === false;
        const mensaje = activar
            ? `¿Reactivar «${s.nombre}»? Volverá a aparecer en las cotizaciones.`
            : `¿Desactivar «${s.nombre}»? Deja de aparecer en cotizaciones nuevas; las existentes no cambian.`;

        if (!window.confirm(mensaje)) return;
        void cambiarActivo(s, activar);
    };

    const handleDelete = async (s: Servicio) => {
        if (
            !window.confirm(
                `¿Eliminar «${s.nombre}»?\n\nSolo se borra si no está en órdenes de taller; si lo está, se ofrecerá desactivarlo.`
            )
        )
            return;

        setIsSaving(true);
        try {
            await http.delete(`/servicios-gestioo/${s.id}`);
            showNotification("success", "Servicio eliminado");
            await loadServicios();
        } catch (err: any) {
            const data = err?.response?.data;

            if (err?.response?.status === 409 && data?.enUso) {
                setIsSaving(false);
                if (s.activo !== false && window.confirm(`${data.error}\n\n¿Desactivarlo en su lugar?`)) {
                    await cambiarActivo(s, false);
                } else if (s.activo === false) {
                    showNotification("error", data.error);
                }
                return;
            }

            console.error("❌ Error eliminando servicio", err);
            showNotification("error", data?.error || "No se pudo eliminar el servicio");
        } finally {
            setIsSaving(false);
        }
    };

    /* ================= RENDER ================= */

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-cyan-50/30 p-4 lg:p-8">
            <div className="max-w-7xl mx-auto space-y-6">
                {/* ENCABEZADO */}
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-3">
                            <div className="p-2.5 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 text-white">
                                <Wrench size={24} />
                            </div>
                            <div>
                                <h1 className="text-2xl font-bold text-slate-900">Servicios</h1>
                                <p className="text-sm text-slate-500">
                                    Catálogo de servicios para cotizaciones y taller
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap gap-2 mt-3">
                            <div className="px-3 py-1.5 bg-cyan-50 text-cyan-700 rounded-lg text-sm font-medium border border-cyan-200">
                                <span className="font-bold">{activos.length}</span> servicios activos
                            </div>
                            <div className="px-3 py-1.5 bg-slate-50 text-slate-600 rounded-lg text-sm font-medium border border-slate-200">
                                <span className="font-bold">{servicios.length - activos.length}</span> inactivos
                            </div>
                            <div className="px-3 py-1.5 bg-blue-50 text-blue-700 rounded-lg text-sm font-medium border border-blue-200">
                                <span className="font-bold">{categorias.length}</span> categorías
                            </div>
                        </div>
                    </div>

                    <button
                        onClick={() => setShowNuevo(true)}
                        className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 text-white font-semibold shadow-md hover:shadow-lg transition-all"
                    >
                        <Plus size={18} /> Nuevo servicio
                    </button>
                </div>

                {/* FILTROS */}
                <div className="flex flex-col md:flex-row gap-4">
                    <div className="max-w-xs w-full">
                        <label className="block text-sm font-medium text-slate-700 mb-1">Categoría</label>
                        <select
                            value={categoriaFiltro}
                            onChange={(e) => {
                                setCategoriaFiltro(e.target.value);
                                setPagina(1);
                            }}
                            className="w-full px-3 py-2.5 border border-slate-300 rounded-xl bg-white text-sm outline-none focus:ring-2 focus:ring-cyan-500"
                        >
                            <option value="Todas">Todas</option>
                            {categorias.map((c) => (
                                <option key={c} value={c}>{c}</option>
                            ))}
                            {servicios.some((s) => !(s.categoria ?? "").trim()) && (
                                <option value={SIN_CATEGORIA}>{SIN_CATEGORIA}</option>
                            )}
                        </select>
                    </div>

                    <div className="max-w-xs w-full">
                        <label className="block text-sm font-medium text-slate-700 mb-1">Estado</label>
                        <select
                            value={estadoFiltro}
                            onChange={(e) => {
                                setEstadoFiltro(e.target.value as EstadoFiltro);
                                setPagina(1);
                            }}
                            className="w-full px-3 py-2.5 border border-slate-300 rounded-xl bg-white text-sm outline-none focus:ring-2 focus:ring-cyan-500"
                        >
                            <option value="activos">Activos</option>
                            <option value="inactivos">Inactivos</option>
                            <option value="todos">Todos</option>
                        </select>
                    </div>

                    <div className="flex-1">
                        <label className="block text-sm font-medium text-slate-700 mb-1">Buscar</label>
                        <div className="relative">
                            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                value={query}
                                onChange={(e) => {
                                    setQuery(e.target.value);
                                    setPagina(1);
                                }}
                                placeholder="Nombre, descripción, categoría o código…"
                                className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-xl bg-white text-sm outline-none focus:ring-2 focus:ring-cyan-500"
                            />
                        </div>
                    </div>
                </div>

                {/* TABLA */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
                    <table className="w-full">
                        <thead className="bg-slate-50 border-b border-slate-200">
                            <tr>
                                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Código</th>
                                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Servicio</th>
                                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Categoría</th>
                                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-700 uppercase tracking-wider">Precio</th>
                                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-700 uppercase tracking-wider whitespace-nowrap">Duración</th>
                                <th className="px-3 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Acciones</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {isLoading ? (
                                <tr>
                                    <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                                        Cargando servicios…
                                    </td>
                                </tr>
                            ) : visibles.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                                        No hay servicios con estos filtros.
                                    </td>
                                </tr>
                            ) : (
                                visibles.map((s) => (
                                    <tr key={s.id} className={`hover:bg-slate-50 ${s.activo === false ? "opacity-70" : ""}`}>
                                        <td className="px-4 py-3 text-xs font-mono text-slate-600 whitespace-nowrap">
                                            {codigoServicio(s.id)}
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="text-sm font-semibold text-slate-900">
                                                {s.nombre}
                                                {s.activo === false && (
                                                    <span className="ml-2 inline-block px-2 py-0.5 text-xs font-medium rounded-md bg-slate-100 text-slate-600 border border-slate-200 align-middle">
                                                        Inactivo
                                                    </span>
                                                )}
                                            </div>
                                            {s.descripcion && (
                                                <div className="text-xs text-slate-500 mt-0.5 line-clamp-2">{s.descripcion}</div>
                                            )}
                                        </td>
                                        <td className="px-4 py-3">
                                            <span className="inline-block px-2.5 py-1 text-xs rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                                                {(s.categoria ?? "").trim() || SIN_CATEGORIA}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 text-right text-sm font-semibold text-slate-900 whitespace-nowrap">
                                            {formatoCLP(s.precio)}
                                        </td>
                                        <td className="px-4 py-3 text-right text-sm text-slate-600 whitespace-nowrap">
                                            {s.duracionHoras ? `${s.duracionHoras} h` : "—"}
                                        </td>
                                        <td className="px-3 py-3 whitespace-nowrap">
                                            <div className="flex items-center gap-1">
                                                <button
                                                    onClick={() => setServicioAEditar(s)}
                                                    disabled={isSaving}
                                                    className="p-2 rounded-lg text-cyan-600 hover:text-cyan-700 hover:bg-cyan-50 transition-colors"
                                                    title="Editar"
                                                >
                                                    <Pencil size={18} />
                                                </button>
                                                <button
                                                    onClick={() => handleToggleActivo(s)}
                                                    disabled={isSaving}
                                                    className={`p-2 rounded-lg transition-colors ${s.activo === false ? "text-green-600 hover:text-green-700 hover:bg-green-50" : "text-amber-600 hover:text-amber-700 hover:bg-amber-50"}`}
                                                    title={s.activo === false ? "Reactivar" : "Desactivar"}
                                                >
                                                    {s.activo === false ? <RotateCcw size={18} /> : <Power size={18} />}
                                                </button>
                                                <button
                                                    onClick={() => void handleDelete(s)}
                                                    disabled={isSaving}
                                                    className="p-2 rounded-lg text-red-600 hover:text-red-700 hover:bg-red-50 transition-colors"
                                                    title="Eliminar"
                                                >
                                                    <Trash2 size={18} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* PAGINACIÓN */}
                {filtrados.length > POR_PAGINA && (
                    <div className="flex items-center justify-between text-sm text-slate-600">
                        <span>
                            {filtrados.length} servicios · página {paginaActual} de {totalPaginas}
                        </span>
                        <div className="flex gap-2">
                            <button
                                onClick={() => setPagina(Math.max(1, paginaActual - 1))}
                                disabled={paginaActual <= 1}
                                className="p-2 rounded-lg border border-slate-300 bg-white disabled:opacity-40"
                                title="Anterior"
                            >
                                <ChevronLeft size={16} />
                            </button>
                            <button
                                onClick={() => setPagina(Math.min(totalPaginas, paginaActual + 1))}
                                disabled={paginaActual >= totalPaginas}
                                className="p-2 rounded-lg border border-slate-300 bg-white disabled:opacity-40"
                                title="Siguiente"
                            >
                                <ChevronRight size={16} />
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* MODALES */}
            <NewServicioModal
                show={showNuevo}
                onClose={() => setShowNuevo(false)}
                onSave={handleCrear}
                apiLoading={isSaving}
                categoriasDisponibles={categorias}
            />

            <EditServicioModal
                show={Boolean(servicioAEditar)}
                servicio={servicioAEditar}
                onClose={() => setServicioAEditar(null)}
                onSave={handleEditar}
                apiLoading={isSaving}
                categoriasDisponibles={categorias}
            />

            {/* NOTIFICACIÓN */}
            {notification && (
                <div
                    className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-[200] px-5 py-3 rounded-xl shadow-lg text-sm font-medium text-white ${notification.type === "success" ? "bg-emerald-600" : "bg-rose-600"}`}
                >
                    {notification.message}
                </div>
            )}
        </div>
    );
}