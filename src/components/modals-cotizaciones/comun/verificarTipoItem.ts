// src/components/modals-cotizaciones/comun/verificarTipoItem.ts
// Revisión producto ↔ servicio antes de guardar (la usan NewProducto y ServicioFormModal).
// El backend decide (GET /productos-gestioo/verificar-tipo y /servicios-gestioo/verificar-tipo):
// - bloqueo: categoría de la otra tabla o mismo nombre que un ítem activo de la otra tabla.
// - sospecha: el nombre parece de la otra tabla → se pide confirmar y se envía confirmarTipo: true.
//
// El diálogo usa Modal.useModal (no Modal.confirm estático): con React 19 y antd 5 sin el
// parche de compatibilidad, los métodos estáticos (Modal.confirm, message.*) no se muestran.
// Cada formulario debe renderizar el contextHolder que devuelve useConfirmarTipoItem.
import { Modal } from "antd";
import { http } from "../../../service/http";

export type TipoItem = "producto" | "servicio";

export interface RevisionTipoItem {
    bloqueo: { code: string; mensaje: string; item?: { id: number; nombre: string } } | null;
    sospecha: { code: string; tipoProbable: TipoItem; pistas: string[]; mensaje: string } | null;
}

/**
 * Pregunta al backend. Si la verificación falla (red, backend antiguo) devuelve null
 * y se sigue con el guardado: el backend vuelve a validar al crear o editar.
 */
export async function verificarTipoItem(
    tipo: TipoItem,
    nombre: string,
    categoria: string,
    id?: number
): Promise<RevisionTipoItem | null> {
    try {
        const ruta = tipo === "producto" ? "/productos-gestioo" : "/servicios-gestioo";
        const res = await http.get(`${ruta}/verificar-tipo`, {
            params: { nombre, categoria, ...(id ? { id } : {}) },
        });
        return (res.data?.data as RevisionTipoItem) ?? null;
    } catch {
        return null;
    }
}

/**
 * Diálogo «¿Seguro que es un producto/servicio?».
 * confirmar(...) resuelve true si el usuario confirma; contextHolder va dentro del JSX del formulario.
 */
export function useConfirmarTipoItem() {
    const [modal, contextHolder] = Modal.useModal();

    const confirmar = (tipo: TipoItem, mensaje: string): Promise<boolean> =>
        new Promise((resolve) => {
            modal.confirm({
                title: tipo === "producto" ? "¿Es un producto o un servicio?" : "¿Es un servicio o un producto?",
                content: mensaje,
                okText: tipo === "producto" ? "Sí, es un producto" : "Sí, es un servicio",
                cancelText: "Volver y corregir",
                centered: true,
                zIndex: 2000,
                onOk: () => resolve(true),
                onCancel: () => resolve(false),
            });
        });

    return { confirmar, contextHolder };
}