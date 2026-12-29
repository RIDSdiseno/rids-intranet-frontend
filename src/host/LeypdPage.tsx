// src/host/LeypdPage.tsx

import {
    ReloadOutlined,
} from "@ant-design/icons";

import {
    Alert,
    Button,
    message,
} from "antd";

import {
    useCallback,
    useEffect,
    useState,
} from "react";

import LeypdStats from "../components/modals-leypd/LeypdStats";

import LeypdEmpresaTable from "../components/modals-leypd/LeypdEmpresaTable";

import LeypdEmpresaDrawer from "../components/modals-leypd/LeypdEmpresaDrawer";

import LeypdVincularSharepointModal from "../components/modals-leypd/LeypdVincularSharepointModal";

import LeypdActualizacionPanel from "../components/modals-leypd/LeypdActualizacionPanel";

import {
    useAuth,
} from "../components/hooks/useAuth";

import {
    getLeypd,
    sincronizarTodasLeypdSharepoint
} from "../components/modals-leypd/leypd.api";

import type {
    LeypdEmpresaListado,
    LeypdListadoResponse,
} from "../components/modals-leypd/leypd.types";

export default function LeypdPage() {

    /*
    * Vincular carpetas: solo ADMIN y ADMINISTRACION
    * (mismo criterio que el backend).
    */
    const {
        isAdminLike,
    } = useAuth();

    /** Sube cuando el drawer encola una actualización: recarga el panel. */
    const [
        versionActualizacion,
        setVersionActualizacion,
    ] = useState(0);

    const [
        empresaVincular,
        setEmpresaVincular,
    ] =
        useState<LeypdEmpresaListado | null>(
            null
        );

    const [
        data,
        setData,
    ] =
        useState<LeypdListadoResponse | null>(
            null
        );

    const [
        loading,
        setLoading,
    ] =
        useState(
            true
        );

    const [
        refreshing,
        setRefreshing,
    ] =
        useState(
            false
        );

    const [
        error,
        setError,
    ] =
        useState<
            string | null
        >(
            null
        );

    const [
        selectedEmpresa,
        setSelectedEmpresa,
    ] =
        useState<LeypdEmpresaListado | null>(
            null
        );

    /* =====================================================
       CARGAR DASHBOARD
    ===================================================== */

    const loadData =
        useCallback(
            async (
                silent =
                    false
            ) => {
                if (
                    silent
                ) {
                    setRefreshing(
                        true
                    );
                } else {
                    setLoading(
                        true
                    );
                }

                setError(
                    null
                );

                try {
                    const result =
                        await getLeypd();

                    setData(
                        result
                    );
                } catch (
                err
                ) {
                    console.error(
                        "[LEYPD FRONT] Error cargando dashboard:",
                        err
                    );

                    setError(
                        "No se pudo cargar la información del módulo Ley PD."
                    );

                    if (
                        silent
                    ) {
                        message.error(
                            "No se pudo actualizar la información."
                        );
                    }
                } finally {
                    setLoading(
                        false
                    );

                    setRefreshing(
                        false
                    );
                }
            },
            []
        );

    useEffect(
        () => {
            void loadData();
        },
        [
            loadData,
        ]
    );

    /* =====================================================
       EMPRESA
    ===================================================== */

    const handleOpenEmpresa =
        (
            empresa:
                LeypdEmpresaListado
        ) => {
            setSelectedEmpresa(
                empresa
            );
        };

    const handleCloseEmpresa =
        () => {
            setSelectedEmpresa(
                null
            );
        };

    const handleEmpresaChanged =
        async () => {
            await loadData(
                true
            );
        };

    /* =====================================================
       RENDER
    ===================================================== */

    return (
        <>
            <div
                className="
                    mx-auto
                    w-full
                                       max-w-[1600px]
                    space-y-5
                    px-3
                    pt-4
                    pb-8
                    sm:pt-6
                    sm:px-4
                    md:px-6
                    lg:px-8
                "
            >
                {/* =====================================================
                    HEADER
                ===================================================== */}

                <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-cyan-200 bg-white/80 backdrop-blur-xl shadow-sm">
                    <div className="absolute inset-0 opacity-60 bg-[conic-gradient(from_180deg_at_50%_50%,rgba(14,165,233,0.06),transparent_30%,rgba(99,102,241,0.06),transparent_60%,rgba(236,72,153,0.06),transparent_90%)]" />
                    <div className="relative p-4 sm:p-6 md:p-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div>
                            <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-slate-900">
                                Ley PD{" "}
                                <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-600 to-indigo-600">
                                    RIDS.CL
                                </span>
                            </h1>
                            <p className="mt-1 text-xs sm:text-sm text-slate-600">
                                Seguimiento de cumplimiento, ficha del cliente y documentación asociada.
                            </p>
                        </div>

                        <Button
                            icon={
                                <ReloadOutlined />
                            }
                            loading={
                                refreshing
                            }
                            onClick={() =>
                                void loadData(
                                    true
                                )
                            }
                        >
                            Actualizar
                        </Button>
                    </div>
                </div>

                {/* =====================================================
                    ERROR
                ===================================================== */}

                {error && (
                    <Alert
                        type="error"
                        showIcon
                        message="No fue posible cargar Ley PD"
                        description={
                            error
                        }
                        action={
                            <Button
                                size="small"
                                danger
                                onClick={() =>
                                    void loadData()
                                }
                            >
                                Reintentar
                            </Button>
                        }
                    />
                )}

                {/* =====================================================
                    DOCUMENTACIÓN AUTOMÁTICA (WORKER)
                ===================================================== */}

                {isAdminLike && (
                    <LeypdActualizacionPanel
                        puedeGestionar={
                            isAdminLike
                        }
                        version={
                            versionActualizacion
                        }
                        onCompletado={async () => {
                            /*
                             * El worker subió documentos nuevos:
                             * re-sincronizamos SharePoint en segundo plano
                             * y refrescamos el listado un poco después.
                             */
                            try {
                                await sincronizarTodasLeypdSharepoint();
                            } catch (err) {
                                console.error(
                                    "[LEYPD] Sincronización masiva:",
                                    err
                                );
                            }

                            window.setTimeout(
                                () => {
                                    void loadData(
                                        true
                                    );
                                },
                                60_000
                            );
                        }}
                    />
                )}

                {/* =====================================================
                    KPIS
                ===================================================== */}

                <LeypdStats
                    data={
                        data
                    }
                    loading={
                        loading
                    }
                />

                {/* =====================================================
                    TABLA
                ===================================================== */}

                <LeypdEmpresaTable
                    empresas={
                        data?.empresas ??
                        []
                    }
                    loading={
                        loading
                    }
                    puedeVincular={
                        isAdminLike
                    }
                    onOpenEmpresa={
                        handleOpenEmpresa
                    }
                    onVincularSharepoint={
                        setEmpresaVincular
                    }
                />
            </div>

            {/* =====================================================
                DRAWER EMPRESA
            ===================================================== */}

            <LeypdEmpresaDrawer
                open={
                    Boolean(
                        selectedEmpresa
                    )
                }
                empresaId={
                    selectedEmpresa
                        ?.empresaId ??
                    null
                }
                empresaNombre={
                    selectedEmpresa
                        ?.empresaNombre ??
                    null
                }
                onClose={
                    handleCloseEmpresa
                }
                onChanged={
                    handleEmpresaChanged
                }
                puedeActualizar={
                    isAdminLike
                }
                onActualizacionCreada={() =>
                    setVersionActualizacion(
                        (v) => v + 1
                    )
                }
            />

            {/* =====================================================
                VINCULAR SHAREPOINT DESDE LA TABLA
            ===================================================== */}

            <LeypdVincularSharepointModal
                open={
                    Boolean(
                        empresaVincular
                    )
                }
                empresaId={
                    empresaVincular
                        ?.empresaId ??
                    null
                }
                empresaNombre={
                    empresaVincular
                        ?.empresaNombre ??
                    null
                }
                onClose={() =>
                    setEmpresaVincular(
                        null
                    )
                }
                onVinculado={async () => {
                    await loadData(
                        true
                    );
                }}
            />
        </>
    );
}