// src/components/modals-mailer/mailer.types.ts

export type SolicitanteMailer = {
    id_solicitante: number;
    nombre: string;
    email?: string | null;

    empresa?: {
        id_empresa: number;
        nombre: string;
    } | null;

    isActive?: boolean | null;
};

export type EmpresaMailer = {
    id_empresa: number;
    nombre: string;
};

export type TecnicoMailer = {
    id_tecnico: number;
    nombre: string;
    email?: string | null;
};

export type MailerAttachment = {
    name: string;
    contentType: string;
    contentBytes: string;
    size: number;
};

export type MailerTarget = {
    id?: number;
    nombre?: string;
    email?: string;
};

export type TipoPlantillaCorreo =
    | "HTML"
    | "IMAGEN";

export type PlantillaCorreo = {
    id: number;

    nombre: string;

    descripcion:
    string |
    null;

    tipo:
    TipoPlantillaCorreo;

    nombreArchivo:
    string |
    null;

    mimeType:
    string |
    null;

    bytes:
    number |
    null;

    storagePath?:
    string |
    null;

    previewUrl:
    string |
    null;

    createdAt:
    string;

    updatedAt:
    string;

    uso:
    UsoPlantillaCorreo;
};

export type PlantillaCorreoDetalle =
    PlantillaCorreo & {
        htmlProcesado:
        string |
        null;

        activo:
        boolean;

        creadoPorId?:
        number |
        null;
    };

export type CrearPlantillaInput = {
    nombre: string;
    descripcion?: string;
    file: File;
    uso:
    UsoPlantillaCorreo;
};

export type ActualizarPlantillaInput = {
    nombre?: string;
    descripcion?: string | null;
    activo?: boolean;
    uso?:
    UsoPlantillaCorreo;
};

export type EnviarMasivoPayload = {
    targets:
    MailerTarget[];

    subject:
    string;

    bodyHtml?:
    string;

    plantillaId?:
    number;

    attachments?:
    MailerAttachment[];

    /** false = sin la firma de Soporte RIDS */
    incluirFirma?:
    boolean;
};

export type EnviarMasivoResponse = {
    ok: boolean;
    queued?: boolean;
    jobId?: string;
    requested?: number;
    queuedCount?: number;
    sent?: number;
    message?: string;

    failures?: Array<{
        to?: string;
        error: string;
    }>;
};

export type MailerContentMode =
    | "EDITOR"
    | "PLANTILLA";

export type SendMode =
    | "html"
    | "plain";

export type MailerJobFailure = {
    to?: string;
    error: string;
};

export type MailerJobStatus =
    | "queued"
    | "processing"
    | "done";

export type MailerJob = {
    id: string;

    createdAt: number;

    ratePerMin: number;

    total: number;

    successes: string[];

    failures:
    MailerJobFailure[];

    completed: number;

    status:
    MailerJobStatus;
};

export type UsoPlantillaCorreo =
    | "CONTENIDO"
    | "FIRMA";

export type FirmaRemitenteTecnicoMailer = {
    id:
    number;

    nombre:
    string |
    null;

    email:
    string |
    null;

    cargo:
    string |
    null;

    area:
    string |
    null;

    firmaPath:
    string |
    null;
};


export type FirmaRemitenteMailer = {
    tecnico:
    FirmaRemitenteTecnicoMailer |
    null;

    html:
    string;
};

// =====================================================
// ENVÍOS PROGRAMADOS
// =====================================================

export type EstadoCorreoProgramado =
    | "PROGRAMADO"
    | "ENVIANDO"
    | "ENVIADO"
    | "CANCELADO"
    | "ERROR";

/** Estado del editor guardado para poder editar un envío programado. */
export type EditorCorreoProgramado = {
    contentMode: MailerContentMode;
    content?: string;
    sendMode?: SendMode;
    /** false = sin la firma de Soporte RIDS */
    incluirFirma?: boolean;
};

export type CorreoProgramadoPayload = {
    asunto: string;
    bodyHtml?: string;
    plantillaId?: number;
    adjuntos: MailerAttachment[];
    editor: EditorCorreoProgramado;
    empresaIds: number[];
    excluidosIds: number[];
    solicitanteIds: number[];
    tecnicoIds: number[];
    /** ISO 8601 (instante exacto) */
    programadoPara: string;
};

export type CorreoProgramado = {
    id: number;
    asunto: string;
    plantillaId: number | null;
    empresaIds: number[];
    excluidosIds: number[];
    solicitanteIds: number[];
    tecnicoIds: number[];
    programadoPara: string;
    estado: EstadoCorreoProgramado;
    creadoPorId: number | null;
    creadoPorNombre: string | null;
    actualizadoPorNombre: string | null;
    jobId: string | null;
    destinatariosTotal: number | null;
    enviados: number | null;
    fallidos: number | null;
    error: string | null;
    iniciadoAt: string | null;
    finalizadoAt: string | null;
    canceladoAt: string | null;
    createdAt: string;
    updatedAt: string;
    adjuntos: Array<{ name: string; size: number | null }>;
};

export type CorreoProgramadoDetalle =
    Omit<CorreoProgramado, "adjuntos"> & {
        bodyHtml: string | null;
        adjuntos: MailerAttachment[] | null;
        editor: EditorCorreoProgramado | null;
    };