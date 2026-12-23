// src/host/ServiciosPage.tsx
// Catálogo de servicios (ServicioGestioo): listado con búsqueda y filtros,
// crear/editar (categoría obligatoria), desactivar/reactivar y eliminar
// (solo si el servicio no está en órdenes de taller).
// Diseño: kit ECONNET (components/econnet-ui), mismo estilo que Cotizaciones.
import { useCallback, useEffect, useMemo, useState } from "react";
import {
    Wrench,
    Plus,
    Search,
    Pencil,
    Power,
    RotateCcw,
    Trash2,
} from "lucide-react";

import { http } from "../service/http";
import NewServicioModal from "../components/modals-cotizaciones/servicios/NewServicio";
import EditServicioModal from "../components/modals-cotizaciones/servicios/EditServicio";
import {
    EconnetPagina,
    EconnetEncabezado,
    EconnetContador,
    EconnetBuscador,
    EconnetFiltros,
    EconnetFiltro,
    EconnetListado,
    EconnetVacio,
    EconnetPaginacion,
    ECONNET_OPCIONES_FILAS,
    econnetClases,
} from "../components/econnet-ui/EconnetUI";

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
    const [porPagina, setPorPagina] = useState(ECONNET_OPCIONES_FILAS[0]);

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

    const totalPaginas = Math.max(1, Math.ceil(filtrados.length / porPagina));
    const paginaActual = Math.min(pagina, totalPaginas);
    const visibles = filtrados.slice(
        (paginaActual - 1) * porPagina,
        paginaActual * porPagina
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

    const accionesFila = (s: Servicio) => (
        <div className="flex items-center gap-0.5">
            <button
                onClick={() => setServicioAEditar(s)}
                disabled={isSaving}
                className={`${econnetClases.botonIcono} text-cyan-600 hover:bg-cyan-50 hover:text-cyan-700`}
                title="Editar"
            >
                <Pencil size={16} />
            </button>
            <button
                onClick={() => handleToggleActivo(s)}
                disabled={isSaving}
                className={`${econnetClases.botonIcono} ${s.activo === false ? "text-green-600 hover:bg-green-50 hover:text-green-700" : "text-amber-600 hover:bg-amber-50 hover:text-amber-700"}`}
                title={s.activo === false ? "Reactivar" : "Desactivar"}
            >
                {s.activo === false ? <RotateCcw size={16} /> : <Power size={16} />}
            </button>
            <button
                onClick={() => void handleDelete(s)}
                disabled={isSaving}
                className={`${econnetClases.botonIcono} text-red-600 hover:bg-red-50 hover:text-red-700`}
                title="Eliminar"
            >
                <Trash2 size={16} />
            </button>
        </div>
    );

    const nombreConEstado = (s: Servicio) => (
        <div className="text-sm font-semibold text-slate-900 break-words">
            {s.nombre}
            {s.activo === false && (
                <span className="ml-2 inline-block rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 align-middle text-xs font-medium text-slate-600">
                    Inactivo
                </span>
            )}
        </div>
    );

    const desde = filtrados.length === 0 ? 0 : (paginaActual - 1) * porPagina + 1;
    const hasta = Math.min(paginaActual * porPagina, filtrados.length);

    return (
        <EconnetPagina>
            <EconnetEncabezado
                icono={<Wrench size={20} />}
                titulo="Servicios"
                subtitulo="Catálogo de servicios para cotizaciones y taller."
                contadores={
                    <>
                        <EconnetContador valor={activos.length} texto="activos" tono="cyan" />
                        <EconnetContador valor={servicios.length - activos.length} texto="inactivos" />
                        <EconnetContador valor={categorias.length} texto="categorías" />
                    </>
                }
                acciones={
                    <button onClick={() => setShowNuevo(true)} className={econnetClases.botonPrimario}>
                        <Plus size={16} /> Nuevo servicio
                    </button>
                }
            >
                <EconnetBuscador
                    valor={query}
                    onCambiar={(texto) => {
                        setQuery(texto);
                        setPagina(1);
                    }}
                    placeholder="Buscar por nombre, descripción, categoría o código..."
                    icono={<Search size={16} />}
                    resultado={query ? `${filtrados.length} resultados` : undefined}
                />

                <EconnetFiltros>
                    <EconnetFiltro etiqueta="Filtrar por categoría">
                        <select
                            value={categoriaFiltro}
                            onChange={(e) => {
                                setCategoriaFiltro(e.target.value);
                                setPagina(1);
                            }}
                            className={econnetClases.input}
                        >
                            <option value="Todas">Todas las categorías</option>
                            {categorias.map((c) => (
                                <option key={c} value={c}>{c}</option>
                            ))}
                            {servicios.some((s) => !(s.categoria ?? "").trim()) && (
                                <option value={SIN_CATEGORIA}>{SIN_CATEGORIA}</option>
                            )}
                        </select>
                    </EconnetFiltro>

                    <EconnetFiltro etiqueta="Filtrar por estado">
                        <select
                            value={estadoFiltro}
                            onChange={(e) => {
                                setEstadoFiltro(e.target.value as EstadoFiltro);
                                setPagina(1);
                            }}
                            className={econnetClases.input}
                        >
                            <option value="activos">Activos</option>
                            <option value="inactivos">Inactivos</option>
                            <option value="todos">Todos</option>
                        </select>
                    </EconnetFiltro>
                </EconnetFiltros>
            </EconnetEncabezado>

            <EconnetListado
                pie={
                    <EconnetPaginacion
                        pagina={paginaActual}
                        totalPaginas={totalPaginas}
                        onCambiar={setPagina}
                        resumen={`Mostrando ${desde}-${hasta} de ${filtrados.length} servicios`}
                        porPagina={porPagina}
                        onPorPagina={(n) => {
                            setPorPagina(n);
                            setPagina(1);
                        }}
                    />
                }
            >
                {isLoading ? (
                    <EconnetVacio texto="Cargando servicios…" />
                ) : visibles.length === 0 ? (
                    <EconnetVacio texto="No hay servicios con estos filtros." />
                ) : (
                    <>
                        {/* MÓVIL */}
                        <div className="divide-y divide-cyan-100 md:hidden">
                            {visibles.map((s) => (
                                <div key={s.id} className={`px-4 py-4 ${s.activo === false ? "opacity-70" : ""}`}>
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            {nombreConEstado(s)}
                                            <div className="mt-0.5 font-mono text-xs text-slate-500">{codigoServicio(s.id)}</div>
                                        </div>
                                        <div className="shrink-0 text-sm font-bold text-slate-900">{formatoCLP(s.precio)}</div>
                                    </div>
                                    <div className="mt-2 flex items-center justify-between gap-3">
                                        <span className={econnetClases.insignia}>
                                            {(s.categoria ?? "").trim() || SIN_CATEGORIA}
                                        </span>
                                        {accionesFila(s)}
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* ESCRITORIO */}
                        <div className="hidden md:block">
                            <table className={econnetClases.tabla}>
                                <thead className={econnetClases.thead}>
                                    <tr>
                                        <th className={`${econnetClases.th} w-[10%]`}>Código</th>
                                        <th className={`${econnetClases.th} w-[42%]`}>Servicio</th>
                                        <th className={`${econnetClases.th} w-[20%]`}>Categoría</th>
                                        <th className={`${econnetClases.th} w-[14%] text-right`}>Precio</th>
                                        <th className={`${econnetClases.th} w-[14%] text-right`}>Duración</th>
                                        <th className={`${econnetClases.th} w-[120px]`}>Acciones</th>
                                    </tr>
                                </thead>
                                <tbody className={econnetClases.tbody}>
                                    {visibles.map((s) => (
                                        <tr key={s.id} className={`${econnetClases.fila} ${s.activo === false ? "opacity-70" : ""}`}>
                                            <td className={`${econnetClases.td} font-mono text-xs text-slate-600`}>
                                                {codigoServicio(s.id)}
                                            </td>
                                            <td className={econnetClases.td}>
                                                {nombreConEstado(s)}
                                                {s.descripcion && (
                                                    <div className="mt-0.5 line-clamp-2 text-xs text-slate-500">{s.descripcion}</div>
                                                )}
                                            </td>
                                            <td className={econnetClases.td}>
                                                <span className={econnetClases.insignia}>
                                                    {(s.categoria ?? "").trim() || SIN_CATEGORIA}
                                                </span>
                                            </td>
                                            <td className={`${econnetClases.td} whitespace-nowrap text-right font-bold text-slate-900`}>
                                                {formatoCLP(s.precio)}
                                            </td>
                                            <td className={`${econnetClases.td} whitespace-nowrap text-right text-slate-600`}>
                                                {s.duracionHoras ? `${s.duracionHoras} h` : "—"}
                                            </td>
                                            <td className={`${econnetClases.td} whitespace-nowrap`}>{accionesFila(s)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}
            </EconnetListado>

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
        </EconnetPagina>
    );
}