// src/components/portal-cliente/consentimientos/consentimientosCliente.api.ts
// Portal cliente: consentimientos de las personas de la empresa (solo lectura).
// Backend: /proteccion-datos/cliente/* (solo rol CLIENTE; la empresa sale del token).

import { api } from "../../../api/api";

import type {
    ConfiguracionConsentimiento,
    DestinatarioConsentimiento,
    EstadoCampaniaProteccionDatos,
    HistorialConsentimientoResponse,
    OrigenCampaniaProteccionDatos,
} from "../../modals-proteccion-datos/proteccion-datos.types";

/* =========================================================
   TIPOS
   ========================================================= */

export type ConteoConsentimientosCliente = {
    total: number;
    aceptados: number;
    rechazados: number;
    revocados: number;
    pendientes: number;
    expirados: number;
};

export type CampaniaCliente = {
    id: number;
    nombre: string;
    descripcion: string | null;
    tituloDocumento: string;
    versionDocumento: string;
    estado: EstadoCampaniaProteccionDatos;
    origen: OrigenCampaniaProteccionDatos;
    fechaInicio: string | null;
    fechaFin: string | null;
    fechaEnvioInicial: string | null;
    createdAt: string;
    conteo: ConteoConsentimientosCliente;
};

export type CampaniasClienteResponse = {
    resumen: ConteoConsentimientosCliente;
    campanias: CampaniaCliente[];
};

/** Igual que en la vista interna, sin la ruta del archivo (el portal cliente no muestra IP). */
export type DestinatarioCliente = Omit<DestinatarioConsentimiento, "evidenciaPath"> & {
    tieneComprobante: boolean;
};

export type CampaniaClienteDetalle = {
    campania: Omit<CampaniaCliente, "conteo" | "createdAt"> & {
        configuracionConsentimiento: ConfiguracionConsentimiento | null;
    };
    conteo: ConteoConsentimientosCliente;
    total: number;
    destinatarios: DestinatarioCliente[];
};

export type DocumentoFirmadoCliente = {
    id: number;
    tituloDocumento: string;
    versionDocumento: string;
    documentoHash: string;
    html: string;
};

/* =========================================================
   LLAMADAS
   ========================================================= */

const BASE = "/proteccion-datos/cliente/campanias";

export async function listarCampaniasCliente(): Promise<CampaniasClienteResponse> {
    const response = await api.get(BASE);
    return response.data.data;
}

export async function obtenerCampaniaCliente(campaniaId: number): Promise<CampaniaClienteDetalle> {
    const response = await api.get(`${BASE}/${campaniaId}`);
    return response.data.data;
}

export async function listarEventosConsentimientoCliente(
    campaniaId: number,
    consentimientoId: number,
): Promise<HistorialConsentimientoResponse> {
    const response = await api.get(`${BASE}/${campaniaId}/consentimientos/${consentimientoId}/eventos`);
    return response.data.data;
}

export async function obtenerDocumentoFirmadoCliente(
    campaniaId: number,
    consentimientoId: number,
): Promise<DocumentoFirmadoCliente> {
    const response = await api.get(`${BASE}/${campaniaId}/consentimientos/${consentimientoId}/documento`);
    return response.data.data;
}

/** Descarga el comprobante PDF que recibió la persona al firmar. */
export async function descargarComprobanteCliente(
    campaniaId: number,
    consentimientoId: number,
    nombreArchivo: string,
): Promise<void> {
    const response = await api.get<Blob>(
        `${BASE}/${campaniaId}/consentimientos/${consentimientoId}/comprobante`,
        { responseType: "blob" },
    );

    const url = URL.createObjectURL(response.data);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = nombreArchivo;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}