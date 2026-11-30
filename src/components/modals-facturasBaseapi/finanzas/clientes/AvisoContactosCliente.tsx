// src/components/modals-facturasBaseapi/finanzas/clientes/AvisoContactosCliente.tsx
// Al registrar un pago o conciliar: muestra si el cliente tiene receptores de Facturas y Cobranza activos,
// a quién le llegaría el «Pago recibido» y permite configurar los contactos (ficha del cliente).
// Fuente: GET /baseapi/finanzas/cxc/clientes/:rut/avisos

import React, { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { ConfigProvider } from "antd";

import { AlertTriangle, CheckCircle2, Mail, Settings2 } from "lucide-react";

import { api } from "../../../../api/api";

import type { EstadoModuloCliente } from "../cxc.types";

// Carga diferida: la ficha importa (indirectamente) los modales de pago que usan este componente.
const ClienteFichaModal = lazy(() => import("./ClienteFichaModal"));

type AvisosClienteCxc = {
    rut: string;
    facturacion: EstadoModuloCliente;
    cobranza: EstadoModuloCliente;
    destinatariosPagoRecibido: Array<{ email: string; nombre: string | null; principal: boolean }>;
};

type Props = {
    rut: string;
    /** Estado de la casilla «Avisar al cliente»: cambia el texto del destino. */
    avisar: boolean;
};

const Chip: React.FC<{ ok: boolean; texto: string; titulo: string }> = ({ ok, texto, titulo }) => (
    <span
        title={titulo}
        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${ok ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-slate-100 text-slate-500 ring-slate-200"}`}
    >
        {ok ? <CheckCircle2 size={11} /> : <AlertTriangle size={11} />}
        {texto}
    </span>
);

function textoModulo(nombre: string, m: EstadoModuloCliente) {
    if (!m.receptorId) return `${nombre}: sin configurar`;
    const contactos = `${m.contactos} ${m.contactos === 1 ? "contacto" : "contactos"}`;
    return `${nombre}: ${m.activo && m.recibe ? "activo" : "inactivo"} · ${contactos}`;
}

const AvisoContactosCliente: React.FC<Props> = ({ rut, avisar }) => {
    const [avisos, setAvisos] = useState<AvisosClienteCxc | null>(null);
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState(false);
    const [fichaAbierta, setFichaAbierta] = useState(false);

    const cargar = useCallback(async () => {
        setCargando(true);
        setError(false);
        try {
            const response = await api.get<{ ok: boolean; data: AvisosClienteCxc }>(`/baseapi/finanzas/cxc/clientes/${encodeURIComponent(rut)}/avisos`);
            setAvisos(response.data.data);
        } catch {
            setError(true);
        } finally {
            setCargando(false);
        }
    }, [rut]);

    useEffect(() => {
        void cargar();
    }, [cargar]);

    const destinatarios = avisos?.destinatariosPagoRecibido ?? [];
    const sinDestino = !cargando && !error && destinatarios.length === 0;

    return (
        <div className={`rounded-xl border px-3 py-2.5 text-xs ${sinDestino && avisar ? "border-amber-200 bg-amber-50" : "border-slate-200 bg-slate-50"}`}>
            {cargando ? (
                <span className="text-slate-400">Revisando contactos del cliente…</span>
            ) : error || !avisos ? (
                <span className="text-slate-500">No se pudieron consultar los contactos del cliente.</span>
            ) : (
                <div className="flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                        <Chip
                            ok={avisos.facturacion.activo && avisos.facturacion.recibe && avisos.facturacion.contactos > 0}
                            texto={textoModulo("Facturas", avisos.facturacion)}
                            titulo="Envío automático de facturas a los contactos marcados en «Facturas»."
                        />
                        <Chip
                            ok={avisos.cobranza.activo && avisos.cobranza.recibe && avisos.cobranza.contactos > 0}
                            texto={textoModulo("Cobranza", avisos.cobranza)}
                            titulo="Recordatorios de cobranza y «Pago recibido» a los contactos marcados en «Cobranza»."
                        />
                    </div>

                    {destinatarios.length > 0 ? (
                        <div className="flex items-start gap-1 text-slate-600">
                            <Mail size={12} className="mt-0.5 shrink-0 text-slate-400" />
                            <span>
                                {avisar ? "«Pago recibido» se enviará a: " : "«Pago recibido» iría a: "}
                                <strong className="font-semibold text-slate-800">{destinatarios.map((d) => d.email).join(", ")}</strong>
                            </span>
                        </div>
                    ) : (
                        <div className="flex items-start gap-1 font-semibold text-amber-800">
                            <AlertTriangle size={12} className="mt-0.5 shrink-0" />
                            <span>Sin contactos de Cobranza: el «Pago recibido» no se enviará.</span>
                        </div>
                    )}

                    <div>
                        <button
                            type="button"
                            onClick={() => setFichaAbierta(true)}
                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-200 bg-white px-2.5 py-1 text-xs font-bold text-cyan-700 hover:bg-cyan-50"
                        >
                            <Settings2 size={12} /> {destinatarios.length > 0 ? "Configurar contactos" : "Agregar contacto de Cobranza"}
                        </button>
                    </div>
                </div>
            )}

            {/*
              La ficha se abre sobre el modal de Pagos / Conciliar (z-[1100]).
              - Portal al body + capa z-[1200]: queda por encima de ese modal.
              - zIndexPopupBase 1250: los Tooltip/Dropdown de antd (que se dibujan en el body,
                por defecto en z 1070) quedan sobre la ficha y no detrás del modal de Pagos.
            */}
            {fichaAbierta &&
                createPortal(
                    <div className="relative z-[1200]">
                        <ConfigProvider theme={{ token: { zIndexPopupBase: 1250 } }}>
                            <Suspense fallback={null}>
                                <ClienteFichaModal
                                    rut={rut}
                                    tabInicial="contactos"
                                    onCambio={() => undefined}
                                    onClose={() => {
                                        setFichaAbierta(false);
                                        void cargar();
                                    }}
                                />
                            </Suspense>
                        </ConfigProvider>
                    </div>,
                    document.body,
                )}
        </div>
    );
};

export default AvisoContactosCliente;