// src/components/econnet-ui/EconnetUI.tsx
// Diseño común del grupo ECONNET (Cotizaciones, Clientes, Productos, Servicios y los que se agreguen).
// Modelo visual: la página Cotizaciones.
//
//   <EconnetPagina>
//     <EconnetEncabezado icono={...} titulo="..." subtitulo="..." contadores={...} acciones={...}>
//       <EconnetBuscador ... />
//       <EconnetFiltros>
//         <EconnetFiltro etiqueta="Estado"><select className={econnetClases.input}>…</select></EconnetFiltro>
//       </EconnetFiltros>
//     </EconnetEncabezado>
//     <EconnetListado pie={<EconnetPaginacion ... />}>
//       <table className={econnetClases.tabla}>…</table>
//     </EconnetListado>
//   </EconnetPagina>
//
// Colores: cyan para bordes y fondos suaves; botón principal degradado esmeralda → cyan;
// todo redondeado completo (rounded-full) en botones, buscador y filtros, como Cotizaciones.
import type React from "react";
import type { ReactNode } from "react";

/* ======================================
   CLASES (para elementos que no son componentes)
====================================== */
export const econnetClases = {
    /** Select, input de texto, fecha o mes dentro de un filtro */
    input:
        "w-full rounded-full border border-cyan-100 bg-white px-3 py-2 text-sm text-slate-700 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400",
    /** Etiqueta sobre un filtro */
    etiqueta: "mb-1 block text-xs font-semibold text-slate-600",
    /** Botón principal (Crear, Nuevo…) */
    botonPrimario:
        "inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-emerald-600 to-cyan-600 px-6 py-2.5 text-sm font-semibold text-white shadow-[0_3px_10px_rgba(0,0,0,0.15)] transition-all duration-200 hover:from-emerald-700 hover:to-cyan-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto",
    /** Botón secundario (Recargar, Exportar…) */
    botonSecundario:
        "inline-flex w-full items-center justify-center gap-2 rounded-full border border-cyan-300 bg-white px-4 py-2 text-sm text-cyan-700 transition hover:bg-cyan-50 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto",
    /** Tabla de escritorio: ancho completo y columnas fijas (sin barra horizontal) */
    tabla: "w-full table-fixed divide-y divide-gray-200",
    thead: "bg-cyan-50",
    th: "px-4 py-3 text-left text-xs font-semibold text-slate-600",
    tbody: "divide-y divide-gray-200",
    fila: "transition hover:bg-cyan-50",
    td: "px-4 py-3 text-sm text-slate-700",
    /** Etiqueta pequeña dentro de una celda (categoría, tipo, origen) */
    insignia:
        "inline-block max-w-full rounded-full border border-cyan-100 bg-cyan-50 px-2.5 py-0.5 text-xs font-medium leading-tight text-cyan-800 break-words",
    /** Botón de ícono en la columna Acciones */
    botonIcono: "rounded-lg p-1.5 transition-colors disabled:opacity-40",
};

/* ======================================
   PÁGINA
====================================== */
export function EconnetPagina({ children }: { children: ReactNode }) {
    return (
        // Alto compensado por el zoom del contenido (--app-content-zoom en index.css): con
        // min-h-screen el degradado terminaba antes del final de la pantalla.
        <div className="relative min-h-[calc(100vh/var(--app-content-zoom,1))] bg-gradient-to-b from-white via-white to-cyan-50">
            <div className="mx-auto mt-4 w-full px-3 pb-10 pt-16 sm:mt-8 sm:px-6 sm:pt-6 lg:px-8">
                {children}
            </div>
        </div>
    );
}

/* ======================================
   ENCABEZADO (tarjeta con título, contadores, acciones, buscador y filtros)
====================================== */
interface EncabezadoProps {
    icono: ReactNode;
    titulo: string;
    subtitulo?: string;
    /** Contadores o pestañas bajo el título (usar <EconnetContador>) */
    contadores?: ReactNode;
    /** Botones a la derecha (usar econnetClases.botonPrimario / botonSecundario) */
    acciones?: ReactNode;
    /** Buscador y filtros */
    children?: ReactNode;
}

export function EconnetEncabezado({
    icono,
    titulo,
    subtitulo,
    contadores,
    acciones,
    children,
}: EncabezadoProps) {
    return (
        <section className="rounded-2xl border border-cyan-200 bg-white px-4 py-5 shadow-sm sm:px-6 sm:py-6">
            <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-200 bg-cyan-50 text-cyan-600">
                        {icono}
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900">{titulo}</h1>
                        {subtitulo && <p className="text-sm text-slate-500">{subtitulo}</p>}
                        {contadores && <div className="mt-3 flex flex-wrap items-center gap-2">{contadores}</div>}
                    </div>
                </div>

                {acciones && (
                    <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center sm:gap-3">
                        {acciones}
                    </div>
                )}
            </div>

            {children}
        </section>
    );
}

/* ======================================
   CONTADOR (pastilla bajo el título)
====================================== */
const TONOS_CONTADOR = {
    cyan: "bg-cyan-100 text-cyan-800",
    gris: "bg-white border border-slate-200 text-slate-700",
    verde: "bg-emerald-50 border border-emerald-200 text-emerald-700",
    azul: "bg-blue-50 border border-blue-200 text-blue-700",
} as const;

export function EconnetContador({
    valor,
    texto,
    tono = "gris",
}: {
    valor: number | string;
    texto: string;
    tono?: keyof typeof TONOS_CONTADOR;
}) {
    return (
        <span className={`rounded-full px-3 py-1 text-sm ${TONOS_CONTADOR[tono]}`}>
            <span className="font-semibold">{valor}</span> {texto}
        </span>
    );
}

/* ======================================
   BUSCADOR
====================================== */
export function EconnetBuscador({
    valor,
    onCambiar,
    placeholder,
    icono,
    resultado,
}: {
    /** Si se omite, el input queda no controlado (útil con debounce) */
    valor?: string;
    onCambiar: (texto: string) => void;
    placeholder: string;
    icono: ReactNode;
    /** Texto a la derecha, p. ej. «12 resultados» */
    resultado?: ReactNode;
}) {
    return (
        <div className="mt-2">
            <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">{icono}</span>
                <input
                    type="text"
                    {...(valor !== undefined ? { value: valor } : {})}
                    onChange={(e) => onCambiar(e.target.value)}
                    placeholder={placeholder}
                    className="w-full rounded-full border border-cyan-100 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-700 placeholder-slate-400 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                />
                {resultado && (
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-slate-500">
                        {resultado}
                    </span>
                )}
            </div>
        </div>
    );
}

/* ======================================
   FILTROS
====================================== */
export function EconnetFiltros({ children }: { children: ReactNode }) {
    return <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">{children}</div>;
}

export function EconnetFiltro({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
    return (
        <div>
            <label className={econnetClases.etiqueta}>{etiqueta}</label>
            {children}
        </div>
    );
}

/* ======================================
   LISTADO (tarjeta de la tabla) + estado vacío / cargando
====================================== */
export function EconnetListado({ children, pie }: { children: ReactNode; pie?: ReactNode }) {
    return (
        <section className="mt-6">
            <div className="overflow-hidden rounded-2xl border border-cyan-200 bg-white shadow-sm">
                {children}
                {pie}
            </div>
        </section>
    );
}

export function EconnetVacio({ texto }: { texto: string }) {
    return <div className="py-6 text-center text-sm text-gray-500">{texto}</div>;
}

/* ======================================
   PAGINACIÓN (pie del listado)
====================================== */
/** Opciones de «Filas por página», las mismas de Cotizaciones */
export const ECONNET_OPCIONES_FILAS = [15, 30, 50];

export function EconnetPaginacion({
    pagina,
    totalPaginas,
    onCambiar,
    resumen,
    porPagina,
    onPorPagina,
    opcionesFilas = ECONNET_OPCIONES_FILAS,
}: {
    pagina: number;
    totalPaginas: number;
    onCambiar: (pagina: number) => void;
    /** p. ej. «Mostrando 1-20 de 52 servicios» */
    resumen: ReactNode;
    /** Si vienen porPagina y onPorPagina, se muestra el selector «Filas por página» */
    porPagina?: number;
    onPorPagina?: (filas: number) => void;
    opcionesFilas?: number[];
}) {
    const paginas: (number | "...")[] = [];
    const inicio = Math.max(1, pagina - 1);
    const fin = Math.min(totalPaginas, pagina + 1);
    if (inicio > 1) {
        paginas.push(1);
        if (inicio > 2) paginas.push("...");
    }
    for (let i = inicio; i <= fin; i++) paginas.push(i);
    if (fin < totalPaginas) {
        if (fin < totalPaginas - 1) paginas.push("...");
        paginas.push(totalPaginas);
    }

    const botonPaso =
        "rounded-lg border border-cyan-200 px-3 py-1.5 text-sm text-cyan-700 transition hover:bg-cyan-50 disabled:cursor-not-allowed disabled:opacity-40";

    return (
        <div className="flex flex-col gap-3 border-t border-cyan-100 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
                <span className="whitespace-nowrap text-xs text-slate-500">{resumen}</span>
                {porPagina !== undefined && onPorPagina && (
                    <label className="flex items-center gap-2 text-xs text-slate-500">
                        Filas por página
                        <select
                            value={porPagina}
                            onChange={(e) => onPorPagina(Number(e.target.value))}
                            className="rounded-full border border-cyan-100 bg-white px-3 py-1 text-xs text-slate-700 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                        >
                            {opcionesFilas.map((n) => (
                                <option key={n} value={n}>
                                    {n}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
            </div>
            {totalPaginas > 1 && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 sm:justify-end">
                    <button onClick={() => onCambiar(pagina - 1)} disabled={pagina <= 1} className={botonPaso}>
                        ← Anterior
                    </button>
                    {paginas.map((p, i) =>
                        p === "..." ? (
                            <span key={`e-${i}`} className="px-1 text-sm text-slate-400">
                                …
                            </span>
                        ) : (
                            <button
                                key={p}
                                onClick={() => onCambiar(p)}
                                className={`h-8 w-8 rounded-lg text-sm font-medium transition ${pagina === p
                                    ? "bg-cyan-600 text-white shadow-sm"
                                    : "border border-cyan-200 text-cyan-700 hover:bg-cyan-50"
                                    }`}
                            >
                                {p}
                            </button>
                        )
                    )}
                    <button
                        onClick={() => onCambiar(pagina + 1)}
                        disabled={pagina >= totalPaginas}
                        className={botonPaso}
                    >
                        Siguiente →
                    </button>
                </div>
            )}
        </div>
    );
}

/* ======================================
   MODALES (crear / editar / ver) — estilo de «Nueva cotización»
====================================== */
export const econnetModalClases = {
    /** Input, select o textarea de formulario */
    campo:
        "w-full rounded-xl border border-cyan-200 bg-white px-3 py-2 text-sm text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-400 disabled:bg-slate-50 disabled:text-slate-500",
    /** Campo con error */
    campoError:
        "w-full rounded-xl border border-rose-300 bg-white px-3 py-2 text-sm text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-300",
    /** Etiqueta de campo */
    etiqueta: "mb-1 block text-xs font-medium text-slate-600",
    /** Texto de ayuda / error bajo un campo */
    ayuda: "mt-1 text-xs text-slate-500",
    error: "mt-1 text-xs text-rose-600",
    /** Botones del pie */
    botonCancelar:
        "rounded-xl bg-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-300 disabled:cursor-not-allowed disabled:opacity-50",
    botonGuardar:
        "inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50",
};

const TAMANOS_MODAL = {
    md: "max-w-lg",
    lg: "max-w-2xl",
    xl: "max-w-4xl",
    completo: "w-[96vw] max-w-[1600px] h-[92vh]",
} as const;

interface ModalProps {
    show: boolean;
    onClose: () => void;
    icono?: ReactNode;
    titulo: string;
    subtitulo?: ReactNode;
    /** md (formularios cortos), lg, xl, completo (como «Nueva cotización») */
    tamano?: keyof typeof TAMANOS_MODAL;
    /** Botones del pie (usar econnetModalClases.botonCancelar / botonGuardar) */
    pie?: ReactNode;
    /** Para usar el modal como <form>: el pie queda dentro del form */
    onSubmit?: (e: React.FormEvent) => void;
    /** Clase de capa; por defecto z-[200] para abrirse encima de «Nueva cotización» */
    capa?: string;
    children: ReactNode;
}

export function EconnetModal({
    show,
    onClose,
    icono,
    titulo,
    subtitulo,
    tamano = "md",
    pie,
    onSubmit,
    capa = "z-[200]",
    children,
}: ModalProps) {
    if (!show) return null;

    const contenido = (
        <>
            {/* Cabecera */}
            <div className="flex items-start justify-between gap-3 border-b border-cyan-100 px-5 py-4 sm:px-6">
                <div className="flex min-w-0 items-center gap-3">
                    {icono && (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-200 bg-cyan-50 text-cyan-600">
                            {icono}
                        </div>
                    )}
                    <div className="min-w-0">
                        <h2 className="truncate text-xl font-bold text-slate-800">{titulo}</h2>
                        {subtitulo && <p className="text-sm text-slate-500">{subtitulo}</p>}
                    </div>
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg p-1.5 text-xl leading-none text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                    title="Cerrar"
                >
                    ✕
                </button>
            </div>

            {/* Cuerpo */}
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>

            {/* Pie */}
            {pie && (
                <div className="flex flex-col-reverse gap-2 border-t border-cyan-100 bg-white px-5 py-4 sm:flex-row sm:justify-end sm:gap-3 sm:px-6">
                    {pie}
                </div>
            )}
        </>
    );

    const claseTarjeta = `relative flex w-full flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ${tamano === "completo" ? TAMANOS_MODAL.completo : `${TAMANOS_MODAL[tamano]} max-h-[92vh]`}`;

    return (
        <div className={`fixed inset-0 ${capa} flex items-center justify-center bg-black/40 p-3`}>
            {onSubmit ? (
                <form onSubmit={onSubmit} className={claseTarjeta}>
                    {contenido}
                </form>
            ) : (
                <div className={claseTarjeta}>{contenido}</div>
            )}
        </div>
    );
}

/** Bloque con borde dentro de un modal (como «Información del Cliente» en Nueva cotización) */
export function EconnetSeccion({
    titulo,
    icono,
    acciones,
    children,
}: {
    titulo?: string;
    icono?: ReactNode;
    acciones?: ReactNode;
    children: ReactNode;
}) {
    return (
        <div className="rounded-2xl border border-cyan-200 bg-white p-4 shadow-sm">
            {(titulo || acciones) && (
                <div className="mb-3 flex items-center justify-between gap-2">
                    {titulo && (
                        <h3 className="flex items-center gap-2 font-semibold text-slate-700">
                            {icono && <span className="text-cyan-600">{icono}</span>}
                            {titulo}
                        </h3>
                    )}
                    {acciones}
                </div>
            )}
            {children}
        </div>
    );
}

/** Campo de formulario: etiqueta + control + ayuda/error */
export function EconnetCampo({
    etiqueta,
    obligatorio,
    ayuda,
    error,
    children,
    className = "",
}: {
    etiqueta: string;
    obligatorio?: boolean;
    ayuda?: ReactNode;
    error?: ReactNode;
    children: ReactNode;
    className?: string;
}) {
    return (
        <div className={className}>
            <label className={econnetModalClases.etiqueta}>
                {etiqueta} {obligatorio && <span className="text-rose-500">*</span>}
            </label>
            {children}
            {error ? (
                <p className={econnetModalClases.error}>{error}</p>
            ) : ayuda ? (
                <p className={econnetModalClases.ayuda}>{ayuda}</p>
            ) : null}
        </div>
    );
}