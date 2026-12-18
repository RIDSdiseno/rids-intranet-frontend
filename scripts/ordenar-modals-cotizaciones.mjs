#!/usr/bin/env node
// scripts/ordenar-modals-cotizaciones.mjs
// Reorganiza src/components/modals-cotizaciones en carpetas por tema y corrige TODAS las rutas
// de importación del proyecto (dentro y fuera de la carpeta, incluidos los import() de App.tsx).
//
// Uso (desde la raíz del frontend, con el árbol de git limpio):
//   node scripts/ordenar-modals-cotizaciones.mjs            → simulación: muestra qué haría, no toca nada
//   node scripts/ordenar-modals-cotizaciones.mjs --aplicar  → mueve (git mv) y reescribe los imports
//
// Al final revisa que cada import relativo de src apunte a un archivo que existe.
// Para deshacer: git restore --staged . && git checkout -- . (o volver al commit anterior).

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const APLICAR = process.argv.includes("--aplicar");
const RAIZ = process.cwd();
const SRC = path.join(RAIZ, "src");
const BASE = path.join(SRC, "components", "modals-cotizaciones");

/* ------------------------------------------------------------------
   PLAN: ruta actual (relativa a BASE) → ruta nueva (relativa a BASE)
------------------------------------------------------------------- */
const PLAN = {
    // Cotización (crear / editar / ver)
    "CreateCotizacion.tsx": "cotizacion/CreateCotizacion.tsx",
    "EditCotizacion.tsx": "cotizacion/EditCotizacion.tsx",
    "ViewCotizacion.tsx": "cotizacion/ViewCotizacion.tsx",
    "GenerarPDFModal.tsx": "cotizacion/GenerarPDFModal.tsx",
    "ArmarCotizacionIaModal.tsx": "cotizacion/ArmarCotizacionIaModal.tsx",
    // Piezas compartidas por Crear y Editar
    "MarcoModalCotizacion.tsx": "cotizacion/partes/MarcoModalCotizacion.tsx",
    "BloquesCotizacion.tsx": "cotizacion/partes/BloquesCotizacion.tsx",
    "SeccionesCotizacionPanel.tsx": "cotizacion/partes/SeccionesCotizacionPanel.tsx",
    "TablaItemsCotizacion.tsx": "cotizacion/partes/TablaItemsCotizacion.tsx",
    "ResumenCotizacion.tsx": "cotizacion/partes/ResumenCotizacion.tsx",
    "useEditarServicioCotizacion.tsx": "cotizacion/partes/useEditarServicioCotizacion.tsx",
    // Productos
    "NewProducto.tsx": "productos/NewProducto.tsx",
    "EditProducto.tsx": "productos/EditProducto.tsx",
    "SelectProducto.tsx": "productos/SelectProducto.tsx",
    // Servicios
    "ServicioFormModal.tsx": "servicios/ServicioFormModal.tsx",
    "NewServicio.tsx": "servicios/NewServicio.tsx",
    "EditServicio.tsx": "servicios/EditServicio.tsx",
    "SelectServicio.tsx": "servicios/SelectServicio.tsx",
    // Entidades (clientes)
    "NewEntidad.tsx": "entidades/NewEntidad.tsx",
    "EditEntidad.tsx": "entidades/EditEntidad.tsx",
    "NewEmpresa.tsx": "entidades/NewEmpresa.tsx",
    // Equipos
    "SelectEquipo.tsx": "equipos/SelectEquipo.tsx",
    // Común (lo usan varios temas). types y useApi no tienen JSX → .ts
    "types.tsx": "comun/types.ts",
    "utils.tsx": "comun/utils.tsx",
    "UseApi.tsx": "comun/useApi.ts",
    "InputDecimal.tsx": "comun/InputDecimal.tsx",
    "MonedaPrecios.tsx": "comun/MonedaPrecios.tsx",
    "DolarDelDia.tsx": "comun/DolarDelDia.tsx",
    "verificarTipoItem.ts": "comun/verificarTipoItem.ts",
    // Punto de entrada (sin JSX)
    "index.tsx": "index.ts",
};
// Carpetas que se renombran completas
const CARPETAS = {
    "coizaciones-enviadas": "enviadas",
    "cotizaciones-masivas": "masivas",
};

/* ------------------------------------------------------------------
   UTILIDADES
------------------------------------------------------------------- */
const EXT = [".ts", ".tsx", ".js", ".jsx", ".mjs"];
const posix = (p) => p.split(path.sep).join("/");
const rel = (p) => posix(path.relative(RAIZ, p));

function listar(dir) {
    const out = [];
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (e.name === "node_modules" || e.name.startsWith(".")) continue;
        const p = path.join(dir, e.name);
        if (e.isDirectory()) out.push(...listar(p));
        else out.push(p);
    }
    return out;
}

function salir(msg) {
    console.error(`\n✖ ${msg}\n`);
    process.exit(1);
}

/* ------------------------------------------------------------------
   1) VALIDAR Y ARMAR EL MAPA DE ARCHIVOS
------------------------------------------------------------------- */
if (!fs.existsSync(BASE)) salir(`No encuentro ${rel(BASE)}. Corre el script desde la raíz del frontend.`);

let usaGit = true;
try {
    execSync("git rev-parse --is-inside-work-tree", { stdio: "ignore" });
    const sucio = execSync("git status --porcelain", { encoding: "utf8" }).trim();
    if (sucio && APLICAR) {
        salir("Hay cambios sin commitear. Haz commit (o stash) antes de aplicar, para poder volver atrás.");
    }
} catch {
    usaGit = false;
    console.warn("⚠ No es un repositorio git: se moverá con fs.rename (sin historial).");
}

const todos = listar(SRC);
const existe = new Set(todos.map((p) => path.resolve(p)));

/** viejo (absoluto) → nuevo (absoluto) */
const mover = new Map();
for (const [de, a] of Object.entries(PLAN)) {
    const viejo = path.join(BASE, de);
    if (!existe.has(viejo)) {
        console.warn(`⚠ No existe ${rel(viejo)} (se omite).`);
        continue;
    }
    mover.set(viejo, path.join(BASE, a));
}
for (const [de, a] of Object.entries(CARPETAS)) {
    const dirViejo = path.join(BASE, de);
    if (!fs.existsSync(dirViejo)) {
        console.warn(`⚠ No existe la carpeta ${rel(dirViejo)} (se omite).`);
        continue;
    }
    for (const f of listar(dirViejo)) mover.set(path.resolve(f), path.join(BASE, a, path.relative(dirViejo, f)));
}

// No pisar archivos existentes
for (const nuevo of mover.values()) {
    if (existe.has(nuevo) && ![...mover.keys()].includes(nuevo)) salir(`Ya existe ${rel(nuevo)}.`);
}

const nuevaRuta = (viejo) => mover.get(viejo) ?? viejo;

/* ------------------------------------------------------------------
   2) RESOLVER IMPORTS RELATIVOS (con la estructura ANTIGUA)
------------------------------------------------------------------- */
function resolver(dirImportador, spec) {
    const base = path.resolve(dirImportador, spec);
    if (existe.has(base)) return { archivo: base, esCarpeta: false, conExt: true };
    for (const e of EXT) if (existe.has(base + e)) return { archivo: base + e, esCarpeta: false, conExt: false };
    for (const e of EXT) {
        const idx = path.join(base, "index" + e);
        if (existe.has(idx)) return { archivo: idx, esCarpeta: true, conExt: false };
    }
    return null;
}

function nuevoSpec(dirImportadorNuevo, destinoNuevo, original) {
    let objetivo;
    if (original.esCarpeta) objetivo = path.dirname(destinoNuevo); // sigue importando la carpeta (index)
    else if (original.conExt) objetivo = destinoNuevo;
    else objetivo = destinoNuevo.replace(/\.(tsx?|jsx?|mjs)$/, "");
    let r = posix(path.relative(dirImportadorNuevo, objetivo));
    if (!r.startsWith(".")) r = "./" + r;
    return r;
}

// import x from "…" | export … from "…" | import "…" | import("…")
const PATRON = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(["'])(\.{1,2}\/[^"']*)\2/g;

const cambios = []; // { viejo, nuevo, contenido, n }
let totalImports = 0;

for (const archivo of todos) {
    if (!/\.(tsx?|jsx?|mjs)$/.test(archivo)) continue;
    const abs = path.resolve(archivo);
    const dirViejo = path.dirname(abs);
    const destino = nuevaRuta(abs);
    const dirNuevo = path.dirname(destino);
    const seMueve = destino !== abs;

    let n = 0;
    let texto = fs.readFileSync(abs, "utf8");
    texto = texto.replace(PATRON, (todo, pre, q, spec) => {
        const r = resolver(dirViejo, spec);
        if (!r) return todo; // no es un archivo de src (o ya estaba roto): no se toca
        const destinoImport = nuevaRuta(r.archivo);
        if (!seMueve && destinoImport === r.archivo) return todo;
        const s = nuevoSpec(dirNuevo, destinoImport, r);
        if (s === spec) return todo;
        n++;
        return `${pre}${q}${s}${q}`;
    });

    // Comentario de la primera línea con la ruta del archivo
    if (seMueve) {
        const rutaNueva = posix(path.relative(RAIZ, destino));
        texto = texto.replace(/^(\uFEFF?\/\/\s*)src\/[^\r\n]*/, `$1${rutaNueva}`);
    }

    if (n > 0 || seMueve) cambios.push({ viejo: abs, nuevo: destino, contenido: texto, n });
    totalImports += n;
}

/* ------------------------------------------------------------------
   3) MOSTRAR EL PLAN
------------------------------------------------------------------- */
console.log(`\n${APLICAR ? "APLICANDO" : "SIMULACIÓN (no se cambia nada; usa --aplicar)"}\n`);
console.log(`Archivos a mover: ${mover.size}`);
for (const [v, n] of mover) console.log(`  ${rel(v)}  →  ${rel(n)}`);
const fuera = cambios.filter((c) => c.n > 0 && c.viejo === c.nuevo);
console.log(`\nImports corregidos: ${totalImports} en ${cambios.filter((c) => c.n > 0).length} archivos`);
console.log(`  (fuera de la carpeta: ${fuera.length} archivos)`);
for (const c of fuera) console.log(`    ${rel(c.viejo)}  (${c.n})`);

if (!APLICAR) {
    console.log("\nTodo listo para aplicar. Corre de nuevo con --aplicar.\n");
    process.exit(0);
}

/* ------------------------------------------------------------------
   4) MOVER Y ESCRIBIR
------------------------------------------------------------------- */
for (const [viejo, nuevo] of mover) {
    fs.mkdirSync(path.dirname(nuevo), { recursive: true });
    if (usaGit) execSync(`git mv "${viejo}" "${nuevo}"`, { stdio: "inherit" });
    else fs.renameSync(viejo, nuevo);
}
for (const c of cambios) fs.writeFileSync(c.nuevo, c.contenido, "utf8");

// Borrar carpetas que quedaron vacías
for (const de of Object.keys(CARPETAS)) {
    const d = path.join(BASE, de);
    if (fs.existsSync(d) && listar(d).length === 0) fs.rmSync(d, { recursive: true });
}

/* ------------------------------------------------------------------
   5) VERIFICAR: cada import relativo debe apuntar a un archivo existente
------------------------------------------------------------------- */
const despues = listar(SRC);
const existeDespues = new Set(despues.map((p) => path.resolve(p)));
const rotos = [];
for (const archivo of despues) {
    if (!/\.(tsx?|jsx?|mjs)$/.test(archivo)) continue;
    const texto = fs.readFileSync(archivo, "utf8");
    for (const m of texto.matchAll(PATRON)) {
        const spec = m[3];
        const base = path.resolve(path.dirname(archivo), spec);
        const ok =
            existeDespues.has(base) ||
            EXT.some((e) => existeDespues.has(base + e)) ||
            EXT.some((e) => existeDespues.has(path.join(base, "index" + e)));
        if (!ok && !/\.(css|scss|svg|png|jpe?g|gif|json)$/.test(spec)) rotos.push(`${rel(archivo)}: ${spec}`);
    }
}

if (rotos.length) {
    console.log(`\n⚠ Imports que no encuentran su archivo (${rotos.length}):`);
    for (const r of rotos) console.log("  " + r);
    console.log("\nRevísalos (pueden ser imports que ya estaban rotos antes).\n");
} else {
    console.log("\n✔ Todos los imports relativos de src apuntan a un archivo existente.");
}
console.log("\nSiguiente: npx tsc --noEmit (o npm run build) y probar las pantallas. Luego git commit.\n");