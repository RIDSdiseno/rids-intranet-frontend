// src/components/modals-mailer/VistaCorreoHtml.tsx
// Muestra el HTML de un correo dentro de un iframe aislado: el CSS de la app y el modo oscuro
// no lo tocan, así que se ve igual que en el correo enviado (fondo y textos originales).
// La altura se ajusta sola al contenido.

import { useEffect, useRef, useState } from "react";

type Props = {
    html: string;
    /** Clases del iframe (ancho, bordes…). */
    className?: string;
    /** Fondo del documento cuando el HTML no define uno. Por defecto transparente. */
    fondo?: string;
    /** Margen interno del documento (CSS). Por defecto 0. */
    padding?: string;
    title?: string;
};

/* Estilo base parecido al de la app (fuente y tamaño), para que el contenido sin estilos propios
   se vea como antes. No incluye nada del modo oscuro. */
function documento(html: string, fondo: string, padding: string): string {
    const base =
        `<style>html{color-scheme:light}body{margin:0;padding:${padding};background:${fondo};` +
        `font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;` +
        `font-size:14px;line-height:1.5;color:#0f172a;overflow:hidden}img{max-width:100%}</style>`;

    // Si ya es un documento completo, se agrega el estilo base al <head> (o al inicio)
    if (/<html[\s>]/i.test(html)) {
        return /<head[^>]*>/i.test(html)
            ? html.replace(/<head([^>]*)>/i, `<head$1>${base}`)
            : html.replace(/<html([^>]*)>/i, `<html$1><head>${base}</head>`);
    }

    return `<!doctype html><html><head><meta charset="utf-8">${base}</head><body>${html}</body></html>`;
}

export default function VistaCorreoHtml({ html, className = "", fondo = "transparent", padding = "0", title = "Vista previa del correo" }: Props) {
    const ref = useRef<HTMLIFrameElement>(null);
    const [alto, setAlto] = useState(120);

    useEffect(() => {
        const iframe = ref.current;
        if (!iframe) return;

        let observador: ResizeObserver | null = null;

        const medir = () => {
            const doc = iframe.contentDocument;
            if (!doc?.documentElement) return;
            setAlto(Math.max(40, Math.ceil(doc.documentElement.scrollHeight)));
        };

        const alCargar = () => {
            medir();
            const doc = iframe.contentDocument;
            if (doc?.body && typeof ResizeObserver !== "undefined") {
                observador?.disconnect();
                observador = new ResizeObserver(medir);
                observador.observe(doc.body);
            }
            // Las imágenes pueden cambiar la altura al terminar de cargar
            doc?.querySelectorAll("img").forEach((img) => img.addEventListener("load", medir));
        };

        iframe.addEventListener("load", alCargar);
        return () => {
            iframe.removeEventListener("load", alCargar);
            observador?.disconnect();
        };
    }, [html]);

    return (
        <iframe
            ref={ref}
            title={title}
            /* allow-same-origin solo para medir la altura; sin allow-scripts el HTML no ejecuta nada */
            sandbox="allow-same-origin"
            srcDoc={documento(html, fondo, padding)}
            style={{ height: alto, colorScheme: "light" }}
            className={`block w-full border-0 ${className}`}
        />
    );
}