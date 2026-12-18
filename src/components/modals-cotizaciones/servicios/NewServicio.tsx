// src/components/modals-cotizaciones/servicios/NewServicio.tsx
// Modal para crear un servicio. El formulario está en ServicioFormModal (compartido con EditServicio).
import React from "react";
import ServicioFormModal from "./ServicioFormModal";

interface NewServicioModalProps {
    show: boolean;
    onClose: () => void;
    onSave: (servicioData: any) => void;
    apiLoading: boolean;
    // Categorías para el selector; si no se entregan, el modal las carga solo.
    categoriasDisponibles?: string[];
}

const NewServicioModal: React.FC<NewServicioModalProps> = ({
    show,
    onClose,
    onSave,
    apiLoading,
    categoriasDisponibles,
}) => (
    <ServicioFormModal
        show={show}
        modo="crear"
        onClose={onClose}
        onSave={onSave}
        apiLoading={apiLoading}
        {...(categoriasDisponibles ? { categoriasDisponibles } : {})}
    />
);

export default NewServicioModal;