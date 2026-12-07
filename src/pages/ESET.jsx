import { useCallback, useEffect, useMemo, useState } from "react";
import { useMsal } from "@azure/msal-react";
import { CheckCircle2, CircleAlert, Clock3, Laptop, RefreshCw, Search, ShieldCheck } from "lucide-react";
import { loginRequest } from "../Config/authConfig";
import { supabase } from "../lib/supabase";

const EMPRESA = "METALAB";
const normalizarHost = (valor) => String(valor || "").trim().toUpperCase()
  .replace(/\.[A-Z0-9.-]+$/, "").replace(/[^A-Z0-9]/g, "");
const codigoEquipo = (valor) => {
  const coincidencia = normalizarHost(valor).match(/(PC|LAP)0*(\d+)/);
  return coincidencia ? coincidencia[1] + Number(coincidencia[2]) : "";
};
const esPcOLaptop = (dispositivo) => {
  const sistema = normalizarHost(dispositivo?.operating_system);
  if (!sistema || /ANDROID|IOS|IPADOS|IPHONE|IPAD|MOBILE|TABLET|WATCH|SERVER/.test(sistema)) return false;
  return /WINDOWS|MACOS|MAC OS|LINUX|UBUNTU|DEBIAN|CHROME ?OS/.test(sistema);
};
const formatearFecha = (valor) => {
  if (!valor) return "Sin sincronización";
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime()) ? "Sin dato" : fecha.toLocaleString("es-PE", { timeZone: "America/Lima" });
};
const nombresDe = (lista = []) => [...new Set((Array.isArray(lista) ? lista : []).map((producto) => {
  if (typeof producto === "string") return producto.trim();
  if (!producto || typeof producto !== "object") return "";
  const nombre = producto.name || producto.displayName || producto.display_name || producto.productName ||
    producto.product_name || producto.licenseName || producto.license_name || producto.product;
  return typeof nombre === "string" ? nombre.trim() : "";
}).filter(Boolean))];
const productosConVencimiento = (equipo) => [...new Map((Array.isArray(equipo?.active_products) ? equipo.active_products : [])
  .map((producto) => {
    const nombre = typeof producto === "string" ? producto.trim() : (producto?.name || producto?.displayName || producto?.display_name || "");
    if (!nombre) return null;
    const fecha = producto?.validityDate;
    const vencimiento = fecha?.year && fecha?.month && fecha?.day
      ? new Date(Date.UTC(fecha.year, fecha.month - 1, fecha.day)).toLocaleDateString("es-PE", { timeZone: "UTC" })
      : "";
    const clave = nombre + ":" + (producto?.subscriptionUuid || producto?.unitPoolUuid || vencimiento);
    return [clave, { nombre, vencimiento }];
  }).filter(Boolean)).values()];
const componentesInstalados = (equipo) => nombresDe(equipo?.deployed_components);
const combinarDispositivos = (lista) => {
  const agrupados = new Map();
  for (const dispositivo of lista) {
    const host = dispositivo.hostname || dispositivo.display_name || dispositivo.eset_uuid;
    const codigo = codigoEquipo(dispositivo.hostname) || codigoEquipo(dispositivo.display_name);
    const clave = codigo || normalizarHost(host);
    if (!clave) continue;
    const anterior = agrupados.get(clave);
    if (!anterior) {
      agrupados.set(clave, { ...dispositivo, host_aliases: [dispositivo.hostname, dispositivo.display_name].filter(Boolean) });
      continue;
    }
    agrupados.set(clave, {
      ...anterior,
      hostname: anterior.hostname || dispositivo.hostname,
      display_name: anterior.display_name || dispositivo.display_name,
      operating_system: anterior.operating_system || dispositivo.operating_system,
      functionality_status: [anterior.functionality_status, dispositivo.functionality_status].includes("DEVICE_FUNCTIONALITY_STATUS_ATTENTION_REQUIRED")
        ? "DEVICE_FUNCTIONALITY_STATUS_ATTENTION_REQUIRED" : (anterior.functionality_status || dispositivo.functionality_status),
      last_sync_time: [anterior.last_sync_time, dispositivo.last_sync_time].filter(Boolean).sort().at(-1) || null,
      active_products: [...(anterior.active_products || []), ...(dispositivo.active_products || [])],
      deployed_components: [...(anterior.deployed_components || []), ...(dispositivo.deployed_components || [])],
      host_aliases: [...new Set([...(anterior.host_aliases || []), dispositivo.hostname, dispositivo.display_name].filter(Boolean))],
    });
  }
  return [...agrupados.values()].map((dispositivo) => ({
    ...dispositivo,
    deployed_components: nombresDe(dispositivo.deployed_components),
  }));
};
const estadoEset = (valor) => ({
  DEVICE_FUNCTIONALITY_STATUS_OK: "Correcto",
  DEVICE_FUNCTIONALITY_STATUS_ATTENTION_RECOMMENDED: "Atención recomendada",
  DEVICE_FUNCTIONALITY_STATUS_ATTENTION_REQUIRED: "Atención requerida",
}[valor] || "Sin dato");

export default function ESET() {
  const { instance, accounts } = useMsal();
  const [dispositivos, setDispositivos] = useState([]);
  const [inventario, setInventario] = useState([]);
  const [ultimaSync, setUltimaSync] = useState(null);
  const [busqueda, setBusqueda] = useState("");
  const [vista, setVista] = useState("inventario");
  const [cargando, setCargando] = useState(true);
  const [sincronizando, setSincronizando] = useState(false);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");

  const llamarFuncion = useCallback(async (action) => {
    if (!accounts[0]) throw new Error("Inicia sesión en el CRM para consultar ESET.");
    const token = await instance.acquireTokenSilent({ ...loginRequest, account: accounts[0] });
    const base = String(import.meta.env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
    const response = await fetch(base + "/functions/v1/eset-inventory", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        Authorization: "Bearer " + token.accessToken,
      },
      body: JSON.stringify({ action }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "No se pudo consultar la integración ESET.");
    return data;
  }, [accounts, instance]);

  const cargarDatos = useCallback(async () => {
    setCargando(true);
    setError("");
    try {
      const [respuestaEset, respuestaInventario] = await Promise.all([
        llamarFuncion("list"),
        supabase.from("colaboradores").select("empresa, host, colaborador, tipo").eq("empresa", EMPRESA),
      ]);
      if (respuestaInventario.error) throw respuestaInventario.error;
      setDispositivos(combinarDispositivos(respuestaEset.devices || []));
      setUltimaSync(respuestaEset.lastSync || null);
      setInventario(respuestaInventario.data || []);
    } catch (err) {
      setError(err.message || "No se pudo cargar el inventario ESET.");
    } finally {
      setCargando(false);
    }
  }, [llamarFuncion]);

  useEffect(() => { cargarDatos(); }, [cargarDatos]);

  async function sincronizar() {
    setSincronizando(true);
    setAviso("");
    setError("");
    try {
      const resultado = await llamarFuncion("sync");
      setAviso("Sincronización completada: " + Number(resultado.synced || 0) + " equipos leídos de ESET.");
      await cargarDatos();
    } catch (err) {
      setError(err.message || "No se pudo sincronizar con ESET.");
    } finally {
      setSincronizando(false);
    }
  }

  const indiceEset = useMemo(() => {
    const indice = new Map();
    for (const dispositivo of dispositivos) {
      const host = normalizarHost(dispositivo.hostname);
      const nombre = normalizarHost(dispositivo.display_name);
      if (host) indice.set(host, dispositivo);
      if (nombre && !indice.has(nombre)) indice.set(nombre, dispositivo);
      for (const alias of dispositivo.host_aliases || []) {
        const claveAlias = normalizarHost(alias);
        if (claveAlias && !indice.has(claveAlias)) indice.set(claveAlias, dispositivo);
      }
      const codigo = codigoEquipo(dispositivo.hostname) || codigoEquipo(dispositivo.display_name);
      if (codigo && !indice.has("CODIGO:" + codigo)) indice.set("CODIGO:" + codigo, dispositivo);
    }
    return indice;
  }, [dispositivos]);

  const hostsCrm = useMemo(() => new Set(inventario.map((e) => normalizarHost(e.host)).filter(Boolean)), [inventario]);
  const filas = useMemo(() => inventario.filter((e) => e.host).map((equipo) => ({
    ...equipo, eset: indiceEset.get(normalizarHost(equipo.host)) ||
      (codigoEquipo(equipo.host) ? indiceEset.get("CODIGO:" + codigoEquipo(equipo.host)) : null) || null,
  })).filter((equipo) => equipo.eset ? esPcOLaptop(equipo.eset) : Boolean(codigoEquipo(equipo.host))).filter((equipo) => {
    const texto = (busqueda + " " + equipo.host + " " + equipo.colaborador).toLowerCase();
    return !busqueda || texto.includes(busqueda.toLowerCase());
  }).sort((a, b) => String(a.host).localeCompare(String(b.host), "es")), [inventario, indiceEset, busqueda]);

  const encontrados = filas.filter((e) => e.eset).length;
  const noEncontrados = filas.length - encontrados;
  const equiposComputadora = useMemo(() => dispositivos.filter(esPcOLaptop), [dispositivos]);
  const dispositivosFueraInventario = equiposComputadora.filter((d) => {
    const host = normalizarHost(d.hostname);
    const nombre = normalizarHost(d.display_name);
    const codigo = codigoEquipo(d.hostname) || codigoEquipo(d.display_name);
    return !hostsCrm.has(host) && !hostsCrm.has(nombre) &&
      !(codigo && inventario.some((e) => codigoEquipo(e.host) === codigo));
  }).map((dispositivo) => ({
    ...dispositivo,
    host: dispositivo.hostname || dispositivo.display_name || dispositivo.eset_uuid,
    colaborador: "No registrado en el CRM",
    eset: dispositivo,
  })).filter((equipo) => {
    const texto = (busqueda + " " + equipo.host + " " + equipo.operating_system).toLowerCase();
    return !busqueda || texto.includes(busqueda.toLowerCase());
  }).sort((a, b) => String(a.host).localeCompare(String(b.host), "es"));
  const fueraInventario = dispositivosFueraInventario.length;
  const filasTabla = vista === "fuera" ? dispositivosFueraInventario : filas;

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Protección ESET</h1>
          <p className="mt-1 text-sm text-slate-600">Estado de los equipos de METALAB frente a ESET PROTECT.</p>
        </div>
        <button type="button" onClick={sincronizar} disabled={sincronizando || cargando}
          className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          style={{ background: "#345D9D" }}>
          <RefreshCw size={16} className={sincronizando ? "animate-spin" : ""} />
          {sincronizando ? "Sincronizando…" : "Sincronizar ahora"}
        </button>
      </header>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4"><div className="flex items-center gap-2 text-sm text-slate-500"><Laptop size={17} /> Equipos en inventario</div><p className="mt-2 text-2xl font-bold text-slate-900">{filas.length}</p></div>
        <div className="rounded-xl border border-green-200 bg-white p-4"><div className="flex items-center gap-2 text-sm text-slate-500"><CheckCircle2 size={17} className="text-green-600" /> Encontrados en ESET</div><p className="mt-2 text-2xl font-bold text-green-700">{encontrados}</p></div>
        <div className="rounded-xl border border-amber-200 bg-white p-4"><div className="flex items-center gap-2 text-sm text-slate-500"><CircleAlert size={17} className="text-amber-600" /> Sin coincidencia</div><p className="mt-2 text-2xl font-bold text-amber-700">{noEncontrados}</p></div>
        <div className="rounded-xl border border-blue-200 bg-white p-4"><div className="flex items-center gap-2 text-sm text-slate-500"><ShieldCheck size={17} className="text-blue-700" /> PCs y laptops fuera del CRM</div><p className="mt-2 text-2xl font-bold text-blue-800">{fueraInventario}</p></div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-2 text-sm text-slate-600"><Clock3 size={16} /> Última sincronización: {formatearFecha(ultimaSync)}</div>
        <label className="flex min-w-[16rem] items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar equipo o colaborador" className="w-full bg-transparent text-sm outline-none" />
        </label>
      </div>

      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}
      {aviso && <div role="status" className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">{aviso}</div>}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Vista de equipos ESET">
        <button type="button" role="tab" aria-selected={vista === "inventario"} onClick={() => setVista("inventario")}
          className={`rounded-lg border px-4 py-2 text-sm font-semibold ${vista === "inventario" ? "border-blue-700 bg-blue-50 text-blue-800" : "border-slate-200 bg-white text-slate-600"}`}>
          Inventario del CRM ({filas.length})
        </button>
        <button type="button" role="tab" aria-selected={vista === "fuera"} onClick={() => setVista("fuera")}
          className={`rounded-lg border px-4 py-2 text-sm font-semibold ${vista === "fuera" ? "border-blue-700 bg-blue-50 text-blue-800" : "border-slate-200 bg-white text-slate-600"}`}>
          Solo en ESET · PC/laptop ({fueraInventario})
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[950px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr>
              <th className="px-4 py-3">Equipo / hostname</th><th className="px-4 py-3">Colaborador</th><th className="px-4 py-3">Sistema operativo</th><th className="px-4 py-3">Estado ESET</th><th className="px-4 py-3">Productos y módulos reportados</th><th className="px-4 py-3">Funcionamiento</th><th className="px-4 py-3">Última conexión</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {cargando ? <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">Cargando datos de ESET…</td></tr> :
                filasTabla.length ? filasTabla.map((fila) => {
                  const productos = productosConVencimiento(fila.eset);
                  const componentes = componentesInstalados(fila.eset);
                  return <tr key={fila.empresa + ":" + fila.host} className="text-slate-700">
                    <td className="px-4 py-3 font-semibold text-slate-900">{fila.host}</td>
                    <td className="px-4 py-3">{fila.colaborador || "Sin asignar"}</td>
                    <td className="px-4 py-3">{fila.eset?.operating_system || "Sin dato"}</td>
                    <td className="px-4 py-3">{fila.eset ?
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-700"><CheckCircle2 size={14} /> Administrado por ESET</span> :
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700"><CircleAlert size={14} /> No encontrado</span>}</td>
                    <td className="px-4 py-3">{fila.eset ? (productos.length || componentes.length ? <div className="space-y-1">
                      {productos.length > 0 && <div><span className="font-medium">Licencias:</span> {productos.map((producto) => producto.nombre + (producto.vencimiento ? " (vigente hasta " + producto.vencimiento + ")" : "")).join(", ")}</div>}
                      {componentes.length > 0 && <div className="text-xs text-slate-500"><span className="font-medium">Módulos:</span> {componentes.join(", ")}</div>}
                    </div> : "ESET lo administra; la API no reportó productos ni módulos") : "—"}</td>
                    <td className="px-4 py-3">{fila.eset ? estadoEset(fila.eset.functionality_status) : "—"}</td>
                    <td className="px-4 py-3">{fila.eset ? formatearFecha(fila.eset.last_sync_time) : "—"}</td>
                  </tr>;
                }) : <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">{busqueda ? "No hay coincidencias con esa búsqueda." : (vista === "fuera" ? "No hay PCs o laptops fuera del inventario CRM." : "Aún no hay equipos con hostname en el inventario.")}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-xs text-slate-500">La vista “Solo en ESET” reúne PCs y laptops por hostname y código de equipo (por ejemplo, PC009 o LAP012), para reconocer aliases diferentes y consolidar sus productos/módulos sin repetirlos. Excluye celulares, tabletas, relojes y servidores. La lista de productos depende de los campos que ESET devuelva en su API.</p>
    </section>
  );
}
