import { useCallback, useEffect, useMemo, useState } from "react";
import { useMsal } from "@azure/msal-react";
import { CheckCircle2, CircleAlert, Clock3, Download, Laptop, RefreshCw, Search, ShieldCheck } from "lucide-react";
import { loginRequest } from "../Config/authConfig";
import { supabase } from "../lib/supabase";

const normalizarHost = (valor) => String(valor || "").trim().toUpperCase()
  .replace(/\.[A-Z0-9.-]+$/, "").replace(/[^A-Z0-9]/g, "");
const codigoEquipo = (valor) => {
  const coincidencia = normalizarHost(valor).match(/(PC|LAP)0*(\d+)/);
  return coincidencia ? coincidencia[1] + Number(coincidencia[2]) : "";
};
const esDispositivoComputo = (dispositivo) => {
  const sistema = normalizarHost(dispositivo?.operating_system);
  if (!sistema || /ANDROID|IOS|IPADOS|IPHONE|IPAD|MOBILE|TABLET|WATCH/.test(sistema)) return false;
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
  const [empresaFiltro, setEmpresaFiltro] = useState("TODAS");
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
        supabase.from("colaboradores").select("empresa, host, colaborador, tipo").not("host", "is", null),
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

  const filasUnificadas = useMemo(() => {
    const indiceHost = new Map();
    const indiceCodigo = new Map();
    const idColaborador = (persona) => [persona.empresa, persona.host, persona.colaborador]
      .map(normalizarHost).join(":");
    const agregarIndice = (indice, clave, persona) => {
      if (!clave) return;
      const lista = indice.get(clave) || [];
      if (!lista.some((existente) => idColaborador(existente) === idColaborador(persona))) lista.push(persona);
      indice.set(clave, lista);
    };
    for (const persona of inventario.filter((p) => p.host)) {
      agregarIndice(indiceHost, normalizarHost(persona.host), persona);
      agregarIndice(indiceCodigo, codigoEquipo(persona.host), persona);
    }
    const buscarPersonas = (aliases = []) => {
      const exactas = [...new Map(aliases.flatMap((alias) => indiceHost.get(normalizarHost(alias)) || [])
        .map((persona) => [idColaborador(persona), persona])).values()];
      if (exactas.length) return exactas;
      const codigos = [...new Set(aliases.map(codigoEquipo).filter(Boolean))];
      return [...new Map(codigos.flatMap((codigo) => indiceCodigo.get(codigo) || [])
        .map((persona) => [idColaborador(persona), persona])).values()];
    };
    const equipos = dispositivos.filter(esDispositivoComputo);
    const vinculados = new Set();
    const filasEset = equipos.map((equipo) => {
      const aliases = [equipo.hostname, equipo.display_name, ...(equipo.host_aliases || [])].filter(Boolean);
      const personas = buscarPersonas(aliases);
      personas.forEach((persona) => vinculados.add(idColaborador(persona)));
      return {
        id: "ESET:" + equipo.eset_uuid,
        host: equipo.hostname || equipo.display_name || equipo.eset_uuid,
        sistema: equipo.operating_system || "Sin dato",
        empresa: [...new Set(personas.map((p) => p.empresa).filter(Boolean))],
        colaboradores: [...new Set(personas.map((p) => p.colaborador).filter(Boolean))],
        personas,
        eset: equipo,
      };
    });
    const filasCrm = inventario.filter((persona) => persona.host && codigoEquipo(persona.host) && !vinculados.has(idColaborador(persona)))
      .map((persona) => ({
        id: "CRM:" + idColaborador(persona),
        host: persona.host,
        sistema: "Sin dato",
        empresa: persona.empresa ? [persona.empresa] : [],
        colaboradores: persona.colaborador ? [persona.colaborador] : [],
        personas: [persona],
        eset: null,
      }));
    return [...filasEset, ...filasCrm];
  }, [dispositivos, inventario]);

  const empresas = useMemo(() => [...new Set(inventario.map((p) => String(p.empresa || "").trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "es")), [inventario]);
  const filasTabla = useMemo(() => filasUnificadas.filter((fila) => {
    const coincideEmpresa = empresaFiltro === "TODAS" ||
      (empresaFiltro === "SIN_EMPRESA" ? !fila.empresa.length : fila.empresa.includes(empresaFiltro));
    const texto = [fila.host, fila.sistema, fila.empresa.join(" "), fila.colaboradores.join(" ")].join(" ").toLowerCase();
    return coincideEmpresa && (!busqueda || texto.includes(busqueda.toLowerCase()));
  }).sort((a, b) => String(a.host).localeCompare(String(b.host), "es")), [filasUnificadas, empresaFiltro, busqueda]);
  const encontrados = filasTabla.filter((fila) => fila.eset).length;
  const noEncontrados = filasTabla.length - encontrados;
  const sinColaborador = filasTabla.filter((fila) => fila.eset && !fila.colaboradores.length).length;

  function exportarReporte() {
    const columnas = ["Hostname", "Empresa", "Colaborador", "Estado ESET", "Licencias", "Módulos", "Funcionamiento", "Última conexión"];
    const escaparCSV = (valor) => `"${String(valor ?? "").replace(/"/g, '""')}"`;
    const filasCSV = filasTabla.map((fila) => [
      fila.host,
      fila.empresa.join(", ") || "Sin empresa asociada",
      fila.colaboradores.join(", ") || "Sin colaborador asociado",
      fila.eset ? "Administrado por ESET" : "No visto en ESET",
      productosConVencimiento(fila.eset).map((producto) => producto.nombre + (producto.vencimiento ? " (vigente hasta " + producto.vencimiento + ")" : "")).join(", "),
      componentesInstalados(fila.eset).join(", "),
      fila.eset ? estadoEset(fila.eset.functionality_status) : "",
      fila.eset ? formatearFecha(fila.eset.last_sync_time) : "",
    ]);
    const contenido = [columnas, ...filasCSV].map((fila) => fila.map(escaparCSV).join(";")).join("\r\n");
    const archivo = new Blob(["\uFEFF", contenido], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(archivo);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = "reporte-eset-" + new Date().toISOString().slice(0, 10) + ".csv";
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Protección ESET</h1>
          <p className="mt-1 text-sm text-slate-600">Vista unificada de PCs y laptops de ESET con sus colaboradores y empresas del CRM.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={exportarReporte} disabled={cargando || !filasTabla.length}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-50">
            <Download size={16} /> Descargar reporte CSV
          </button>
          <button type="button" onClick={sincronizar} disabled={sincronizando || cargando}
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            style={{ background: "#345D9D" }}>
            <RefreshCw size={16} className={sincronizando ? "animate-spin" : ""} />
            {sincronizando ? "Sincronizando…" : "Sincronizar ahora"}
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4"><div className="flex items-center gap-2 text-sm text-slate-500"><Laptop size={17} /> Equipos en esta vista</div><p className="mt-2 text-2xl font-bold text-slate-900">{filasTabla.length}</p></div>
        <div className="rounded-xl border border-green-200 bg-white p-4"><div className="flex items-center gap-2 text-sm text-slate-500"><CheckCircle2 size={17} className="text-green-600" /> Administrados por ESET</div><p className="mt-2 text-2xl font-bold text-green-700">{encontrados}</p></div>
        <div className="rounded-xl border border-amber-200 bg-white p-4"><div className="flex items-center gap-2 text-sm text-slate-500"><CircleAlert size={17} className="text-amber-600" /> En CRM, no vistos por ESET</div><p className="mt-2 text-2xl font-bold text-amber-700">{noEncontrados}</p></div>
        <div className="rounded-xl border border-blue-200 bg-white p-4"><div className="flex items-center gap-2 text-sm text-slate-500"><ShieldCheck size={17} className="text-blue-700" /> Sin colaborador asociado</div><p className="mt-2 text-2xl font-bold text-blue-800">{sinColaborador}</p></div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-sm text-slate-600"><Clock3 size={16} /> Última sincronización: {formatearFecha(ultimaSync)}</div>
          <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600">
            Empresa
            <select value={empresaFiltro} onChange={(e) => setEmpresaFiltro(e.target.value)} className="bg-transparent outline-none">
              <option value="TODAS">Todas las empresas</option>
              {empresas.map((empresa) => <option key={empresa} value={empresa}>{empresa}</option>)}
              <option value="SIN_EMPRESA">Sin empresa asociada</option>
            </select>
          </label>
        </div>
        <label className="flex min-w-[16rem] items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar hostname o colaborador" className="w-full bg-transparent text-sm outline-none" />
        </label>
      </div>

      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}
      {aviso && <div role="status" className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">{aviso}</div>}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr>
              <th className="px-4 py-3">Hostname ESET / CRM</th><th className="px-4 py-3">Empresa</th><th className="px-4 py-3">Colaborador</th><th className="px-4 py-3">Estado ESET</th><th className="px-4 py-3">Licencias y módulos</th><th className="px-4 py-3">Funcionamiento</th><th className="px-4 py-3">Última conexión</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {cargando ? <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">Cargando datos de ESET y colaboradores…</td></tr> :
                filasTabla.length ? filasTabla.map((fila) => {
                  const productos = productosConVencimiento(fila.eset);
                  const componentes = componentesInstalados(fila.eset);
                  return <tr key={fila.id} className="text-slate-700">
                    <td className="px-4 py-3 font-semibold text-slate-900">{fila.host}</td>
                    <td className="px-4 py-3">{fila.empresa.length ? fila.empresa.join(", ") : <span className="text-slate-400">Sin empresa</span>}</td>
                    <td className="px-4 py-3">{fila.colaboradores.length ? fila.colaboradores.join(", ") : <span className="text-amber-700">Sin colaborador vinculado</span>}</td>
                    <td className="px-4 py-3">{fila.eset ?
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-700"><CheckCircle2 size={14} /> Administrado por ESET</span> :
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700"><CircleAlert size={14} /> No visto en ESET</span>}</td>
                    <td className="px-4 py-3">{fila.eset ? (productos.length || componentes.length ? <div className="space-y-1">
                      {productos.length > 0 && <div><span className="font-medium">Licencias:</span> {productos.map((producto) => producto.nombre + (producto.vencimiento ? " (vigente hasta " + producto.vencimiento + ")" : "")).join(", ")}</div>}
                      {componentes.length > 0 && <div className="text-xs text-slate-500"><span className="font-medium">Módulos:</span> {componentes.join(", ")}</div>}
                    </div> : "Sin productos o módulos reportados") : "—"}</td>
                    <td className="px-4 py-3">{fila.eset ? estadoEset(fila.eset.functionality_status) : "—"}</td>
                    <td className="px-4 py-3">{fila.eset ? formatearFecha(fila.eset.last_sync_time) : "—"}</td>
                  </tr>;
                }) : <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">No hay equipos que coincidan con esos filtros.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
        <span className="font-semibold text-slate-800">Total en la lista: {filasTabla.length} equipos</span>
        <span>{encontrados} administrados por ESET · {noEncontrados} no vistos por ESET · {sinColaborador} sin colaborador asociado</span>
      </div>
      <p className="text-xs text-slate-500">Cada fila representa un equipo de escritorio, laptop o servidor visto por ESET o registrado en colaboradores. El hostname y la protección vienen de ESET cuando está administrado; la empresa y el colaborador se asocian desde la tabla colaboradores por hostname y código de equipo. Se excluyen celulares, tabletas y relojes.</p>
    </section>
  );
}
