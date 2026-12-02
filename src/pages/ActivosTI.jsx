import { useCallback, useEffect, useMemo, useState } from "react";
import { useMsal } from "@azure/msal-react";
import { loginRequest } from "../Config/authConfig";
import { supabase } from "../lib/supabase";
import {
  ArrowLeftRight, BriefcaseBusiness, Building2, Check, CircleAlert, Clock3,
  LoaderCircle, Package, Plus, RotateCcw, Search, UserRound, Wrench, X,
} from "lucide-react";

const EMPRESAS = ["AURICA", "METALAB", "MINERALAB", "GIANLU", "TERRIMETAL", "ALENCORSRL", "MAPAJOYA"];
const CATEGORIAS = ["Mouse", "Teclado", "Mousepad", "Monitor", "Hub / Dock", "Cargador", "Audífonos", "Adaptador", "Accesorio", "Otro"];
const CONDICIONES = ["Nuevo", "Bueno", "Regular", "Malo"];
const ESTADOS = ["disponible", "mantenimiento", "baja"];
const vacio = { empresa: "AURICA", categoria: "Mouse", nombre: "", marca: "", modelo: "", codigo_activo: "", numero_serie: "", condicion: "Bueno", ubicacion: "", observaciones: "" };
const estadoLabel = { disponible: "Disponible", mantenimiento: "Mantenimiento", baja: "Baja" };

const styles = `
.ati{--blue:#345d9d;--ink:#172b4d;--muted:#637895;--line:#dbe5f2;--bg:#f3f6fb;color:var(--ink);padding:24px;background:var(--bg);min-height:100%;font-family:inherit}
.ati *{box-sizing:border-box}.ati-head{display:flex;justify-content:space-between;align-items:center;gap:16px;margin-bottom:20px}.ati h1{font-size:26px;margin:0 0 5px}.ati p{margin:0;color:var(--muted)}
.ati-btn{border:1px solid var(--line);background:white;color:var(--ink);border-radius:10px;padding:10px 14px;display:inline-flex;align-items:center;gap:8px;cursor:pointer;font:inherit}.ati-btn.primary{background:var(--blue);color:#fff;border-color:var(--blue)}.ati-btn:disabled{opacity:.55;cursor:wait}
.ati-stats{display:grid;grid-template-columns:repeat(4,minmax(150px,1fr));gap:12px;margin-bottom:18px}.ati-stat,.ati-panel,.ati-person,.ati-asset{background:#fff;border:1px solid var(--line);border-radius:14px}.ati-stat{padding:16px}.ati-stat small{color:var(--muted);display:flex;gap:7px;align-items:center}.ati-stat strong{display:block;font-size:25px;margin-top:9px}
.ati-toolbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px;margin-bottom:18px}.ati-search{display:flex;align-items:center;gap:8px;border:1px solid var(--line);border-radius:9px;padding:0 10px;flex:1;min-width:220px}.ati-search input{border:0;outline:0;padding:10px 0;width:100%;font:inherit}.ati select,.ati input,.ati textarea{font:inherit}.ati-toolbar select,.ati-field input,.ati-field select,.ati-field textarea{border:1px solid var(--line);border-radius:9px;padding:10px;background:white;color:var(--ink)}
.ati-section{margin:22px 0}.ati-section-title{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}.ati-section-title h2{font-size:18px;margin:0}.ati-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:12px}.ati-person{padding:16px}.ati-person-head{display:flex;gap:10px;align-items:center;margin-bottom:14px}.ati-avatar{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:#eaf1fb;color:var(--blue)}.ati-person-head strong,.ati-person-head small{display:block}.ati-person-head small{color:var(--muted);margin-top:3px}.ati-chip{font-size:12px;border-radius:999px;padding:4px 9px;background:#eff6ff;color:var(--blue);display:inline-flex;gap:5px;align-items:center}.ati-assignment{border-top:1px solid #edf1f7;padding:10px 0;display:flex;justify-content:space-between;gap:8px;align-items:center}.ati-assignment b,.ati-assignment small{display:block}.ati-assignment small{color:var(--muted);margin-top:4px}.ati-empty{padding:20px;text-align:center;color:var(--muted);border:1px dashed var(--line);border-radius:12px;background:white}
.ati-assets{display:grid;grid-template-columns:repeat(auto-fill,minmax(255px,1fr));gap:12px}.ati-asset{padding:15px}.ati-asset-top{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}.ati-asset h3{font-size:16px;margin:0 0 5px}.ati-asset p{font-size:13px}.ati-asset-meta{display:flex;gap:6px;flex-wrap:wrap;margin:12px 0}.ati-asset-actions{display:flex;gap:8px;align-items:center}.ati-asset-actions select{min-width:0;flex:1;border:1px solid var(--line);border-radius:8px;padding:8px;background:white}
.ati-comments{border-top:1px solid #edf1f7;margin-top:12px;padding-top:12px}.ati-comments-title{font-size:13px;font-weight:700;margin-bottom:8px}.ati-comment{background:#f8fafc;border-radius:8px;padding:9px;margin:6px 0;font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere}.ati-comment small{display:block;color:var(--muted);margin-top:5px}.ati-comment-input{width:100%;border:1px solid var(--line);border-radius:8px;padding:9px;resize:vertical;min-height:64px}.ati-comment-actions{display:flex;justify-content:flex-end;margin-top:7px}
.ati-modal-back{position:fixed;inset:0;background:#0f172a88;z-index:1000;display:grid;place-items:center;padding:16px}.ati-modal{width:min(620px,100%);max-height:90vh;overflow:auto;background:#fff;border-radius:16px;padding:20px}.ati-modal-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:16px}.ati-modal-head h2{margin:0}.ati-fields{display:grid;grid-template-columns:1fr 1fr;gap:12px}.ati-field{display:flex;flex-direction:column;gap:6px}.ati-field.full{grid-column:1/-1}.ati-field label{font-size:13px;color:var(--muted)}.ati-field textarea{min-height:75px;resize:vertical}.ati-modal-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:18px}.ati-notice{padding:12px;border-radius:10px;margin-bottom:14px;background:#fff7ed;color:#9a3412}.ati-error{background:#fef2f2;color:#b91c1c}.ati-history{margin-top:22px}.ati-history-row{display:grid;grid-template-columns:1.4fr 1fr 1fr 1fr;gap:10px;padding:10px 14px;border-bottom:1px solid #edf1f7;font-size:13px}.ati-history-row.head{font-weight:700;color:var(--muted)}
@media(max-width:760px){.ati{padding:15px}.ati-head{align-items:flex-start;flex-direction:column}.ati-stats{grid-template-columns:repeat(2,1fr)}.ati-fields{grid-template-columns:1fr}.ati-field.full{grid-column:auto}.ati-history-row{grid-template-columns:1fr 1fr}.ati-history-row.head{display:none}}
`;

export default function ActivosTI({ empresaUsuario = "", esAdminGlobal = false }) {
  const { instance, accounts } = useMsal();
  const [data, setData] = useState({ activos: [], asignaciones: [], colaboradores: [], comentarios: [] });
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [empresa, setEmpresa] = useState(empresaUsuario || "");
  const [modal, setModal] = useState("");
  const [form, setForm] = useState(vacio);
  const [asignacion, setAsignacion] = useState({ activoId: "", colaboradorId: "" });
  const [comentariosDraft, setComentariosDraft] = useState({});

  const pedir = useCallback(async (action, payload = {}) => {
    const account = accounts[0];
    if (!account) throw new Error("No se encontró una sesión de Microsoft activa.");
    const token = await instance.acquireTokenSilent({ ...loginRequest, account });
    const { data: body, error } = await supabase.functions.invoke("activos-ti", {
      body: { action, ...payload },
      headers: { Authorization: `Bearer ${token.accessToken}` },
    });
    if (error) {
      throw new Error(error.message || "Error al procesar la solicitud.");
    }
    if (body?.error) throw new Error(body.error);
    return body;
  }, [accounts, instance]);

  const cargar = useCallback(async () => {
    setCargando(true); setError("");
    try { setData(await pedir("listar")); }
    catch (e) { setError(e.message || "No se pudo cargar el inventario."); }
    finally { setCargando(false); }
  }, [pedir]);

  useEffect(() => { cargar(); }, [cargar]);

  const activos = useMemo(() => data.activos.filter(a => !empresa || a.empresa === empresa)
    .filter(a => `${a.nombre} ${a.marca || ""} ${a.modelo || ""} ${a.codigo_activo || ""} ${a.numero_serie || ""}`.toLowerCase().includes(busqueda.toLowerCase())), [data.activos, empresa, busqueda]);
  const colaboradores = useMemo(() => data.colaboradores.filter(p => !empresa || p.empresa === empresa)
    .filter(p => `${p.colaborador || ""} ${p.correo || ""}`.toLowerCase().includes(busqueda.toLowerCase())), [data.colaboradores, empresa, busqueda]);
  const activas = data.asignaciones.filter(a => !a.fecha_devolucion && (!empresa || a.empresa === empresa));
  const disponibles = activos.filter(a => a.estado === "disponible" && !activas.some(x => x.activo_id === a.id));
  const empresasPresentes = [...new Set(data.activos.map(a => a.empresa).concat(data.colaboradores.map(p => p.empresa)).filter(Boolean))].sort();

  const ejecutar = async (action, payload, ok) => {
    setGuardando(true); setError(""); setMensaje("");
    try { await pedir(action, payload); setMensaje(ok); setModal(""); await cargar(); }
    catch (e) { setError(e.message || "No se pudo completar la operación."); }
    finally { setGuardando(false); }
  };

  const guardarActivo = async (e) => { e.preventDefault(); await ejecutar("crear-activo", { ...form, empresa: empresa || form.empresa }, "Activo agregado al catálogo."); setForm(vacio); };
  const asignarActivo = async (e) => { e.preventDefault(); await ejecutar("asignar", asignacion, "Activo asignado correctamente."); setAsignacion({ activoId: "", colaboradorId: "" }); };
  const devolver = async (id) => { if (window.confirm("¿Registrar la devolución de este activo?")) await ejecutar("devolver", { asignacionId: id }, "Devolución registrada."); };
  const cambiarEstado = async (activoId, estado) => await ejecutar("estado", { activoId, estado }, "Estado actualizado.");
  const guardarComentario = async (persona) => {
    const comentario = String(comentariosDraft[persona.id] || "").trim();
    if (!comentario) return;
    setGuardando(true); setError(""); setMensaje("");
    try {
      await pedir("agregar-comentario", { colaboradorId: String(persona.id), comentario });
      setComentariosDraft(actual => ({ ...actual, [persona.id]: "" }));
      setMensaje(`Comentario agregado a ${persona.colaborador}.`);
      await cargar();
    } catch (e) { setError(e.message || "No se pudo guardar el comentario."); }
    finally { setGuardando(false); }
  };

  return <main className="ati"><style>{styles}</style>
    <div className="ati-head"><div><h1>Activos físicos de TI</h1><p>Control de periféricos y accesorios asignados a cada colaborador.</p></div><div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      <button className="ati-btn" onClick={cargar} disabled={cargando}><RotateCcw size={16} /> Actualizar</button>
      <button className="ati-btn primary" onClick={() => { setForm({ ...vacio, empresa: empresa || empresaUsuario || "AURICA" }); setModal("nuevo"); }}><Plus size={16} /> Nuevo activo</button>
      <button className="ati-btn primary" onClick={() => { setAsignacion({ activoId: disponibles[0]?.id || "", colaboradorId: "" }); setModal("asignar"); }} disabled={!disponibles.length}><ArrowLeftRight size={16} /> Asignar activo</button>
    </div></div>
    {error && <div className="ati-notice ati-error"><CircleAlert size={16} style={{ verticalAlign: "middle", marginRight: 6 }} />{error}</div>}
    {mensaje && <div className="ati-notice" style={{ background: "#ecfdf5", color: "#047857" }}><Check size={16} style={{ verticalAlign: "middle", marginRight: 6 }} />{mensaje}</div>}
    <section className="ati-stats">
      <div className="ati-stat"><small><Package size={15}/> Activos registrados</small><strong>{activos.length}</strong></div>
      <div className="ati-stat"><small><UserRound size={15}/> Asignaciones vigentes</small><strong>{activas.length}</strong></div>
      <div className="ati-stat"><small><Check size={15}/> Disponibles</small><strong>{disponibles.length}</strong></div>
      <div className="ati-stat"><small><Wrench size={15}/> En mantenimiento / baja</small><strong>{activos.filter(a => a.estado !== "disponible").length}</strong></div>
    </section>
    <div className="ati-toolbar"><div className="ati-search"><Search size={17} color="#7185a2"/><input value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="Buscar activo o colaborador" /></div>
      <select value={empresa} onChange={e => setEmpresa(e.target.value)} disabled={!esAdminGlobal && Boolean(empresaUsuario)}><option value="">Todas las empresas</option>{(esAdminGlobal ? (empresasPresentes.length ? empresasPresentes : EMPRESAS) : [empresaUsuario]).filter(Boolean).map(e => <option key={e}>{e}</option>)}</select>
      <span style={{ color: "var(--muted)", fontSize: 13 }}>{colaboradores.length} colaboradores · {activos.length} activos</span>
    </div>

    <section className="ati-section"><div className="ati-section-title"><h2><BriefcaseBusiness size={18} style={{ verticalAlign: "-3px", marginRight: 7 }}/>Colaboradores</h2><span style={{ color: "var(--muted)", fontSize: 13 }}>Base: tabla colaboradores</span></div>
      {cargando ? <div className="ati-empty"><LoaderCircle size={19} className="ati-spin"/> Cargando…</div> : colaboradores.length === 0 ? <div className="ati-empty">No se encontraron colaboradores con esos filtros.</div> : <div className="ati-grid">{colaboradores.map(persona => {
        const items = activas.filter(a => a.colaborador_id === String(persona.id));
        const activosDePersona = disponibles.filter(a => a.empresa === persona.empresa);
        const comentarios = data.comentarios.filter(c => c.colaborador_id === String(persona.id) && c.empresa === persona.empresa);
        return <article className="ati-person" key={persona.id}><div className="ati-person-head"><div className="ati-avatar"><UserRound size={19}/></div><div style={{ flex: 1 }}><strong>{persona.colaborador || "Colaborador"}</strong><small>{persona.cargo || persona.correo || "Sin correo registrado"}</small></div><span className="ati-chip"><Building2 size={13}/>{persona.empresa}</span></div>
          {items.map(asig => { const item = data.activos.find(a => a.id === asig.activo_id); return <div className="ati-assignment" key={asig.id}><div><b>{item?.nombre || "Activo"}</b><small>{[item?.marca, item?.modelo, item?.codigo_activo].filter(Boolean).join(" · ") || item?.categoria}</small><small>Asignado {new Date(`${asig.fecha_asignacion}T12:00:00`).toLocaleDateString("es-PE")}</small></div><button className="ati-btn" title="Registrar devolución" onClick={() => devolver(asig.id)} disabled={guardando}><RotateCcw size={15}/></button></div>; })}
          {!items.length && <p style={{ fontSize: 13, padding: "5px 0" }}>Aún no tiene activos asignados.</p>}
          <button className="ati-btn" style={{ width: "100%", justifyContent: "center", marginTop: 8 }} disabled={!activosDePersona.length} onClick={() => { setAsignacion({ activoId: activosDePersona[0]?.id || "", colaboradorId: String(persona.id) }); setModal("asignar"); }}><ArrowLeftRight size={15}/> Asignar activo</button>
          <div className="ati-comments"><div className="ati-comments-title">Comentarios</div>
            {comentarios.length ? comentarios.map(c => <div className="ati-comment" key={c.id}>{c.comentario}<small>{c.creado_por} · {new Date(c.created_at).toLocaleString("es-PE")}</small></div>) : <p style={{ fontSize: 12, marginBottom: 8 }}>Sin comentarios todavía.</p>}
            <textarea className="ati-comment-input" maxLength={2000} value={comentariosDraft[persona.id] || ""} onChange={e => setComentariosDraft(actual => ({ ...actual, [persona.id]: e.target.value }))} placeholder="Agregar una nota sobre sus activos…"/>
            <div className="ati-comment-actions"><button className="ati-btn primary" disabled={guardando || !String(comentariosDraft[persona.id] || "").trim()} onClick={() => guardarComentario(persona)}>Guardar comentario</button></div>
          </div>
        </article>;
      })}</div>}
    </section>

    <section className="ati-section"><div className="ati-section-title"><h2><Package size={18} style={{ verticalAlign: "-3px", marginRight: 7 }}/>Catálogo de activos</h2><span style={{ color: "var(--muted)", fontSize: 13 }}>{activos.length} registros</span></div>
      {cargando ? <div className="ati-empty">Cargando catálogo…</div> : activos.length === 0 ? <div className="ati-empty">No hay activos físicos registrados. Agrega el primero con “Nuevo activo”.</div> : <div className="ati-assets">{activos.map(item => { const asignada = activas.find(a => a.activo_id === item.id); return <article className="ati-asset" key={item.id}><div className="ati-asset-top"><div><h3>{item.nombre}</h3><p>{item.marca || "Sin marca"}{item.modelo ? ` · ${item.modelo}` : ""}</p></div><span className="ati-chip">{item.categoria}</span></div><div className="ati-asset-meta"><span className="ati-chip">{estadoLabel[item.estado] || item.estado}</span><span className="ati-chip">{item.condicion}</span>{item.empresa && <span className="ati-chip">{item.empresa}</span>}{item.codigo_activo && <span className="ati-chip">Código {item.codigo_activo}</span>}</div>
        {asignada ? <p style={{ marginBottom: 12 }}>Asignado a <b>{asignada.colaborador_nombre}</b></p> : <p style={{ marginBottom: 12 }}>{item.codigo_activo || item.numero_serie || item.ubicacion || "Sin código ni ubicación"}</p>}
        <div className="ati-asset-actions"><select aria-label="Estado del activo" value={item.estado} disabled={Boolean(asignada) || guardando} onChange={e => cambiarEstado(item.id, e.target.value)}>{ESTADOS.map(s => <option key={s} value={s}>{estadoLabel[s]}</option>)}</select>{asignada && <button className="ati-btn" onClick={() => devolver(asignada.id)} disabled={guardando}>Devolver</button>}</div>
      </article>; })}</div>}
    </section>
    <section className="ati-section ati-history"><div className="ati-section-title"><h2><Clock3 size={18} style={{ verticalAlign: "-3px", marginRight: 7 }}/>Historial reciente</h2></div>
      {data.asignaciones.filter(a => !empresa || a.empresa === empresa).slice(0, 12).length ? <div className="ati-panel"> <div className="ati-history-row head"><span>Activo</span><span>Colaborador</span><span>Asignación</span><span>Devolución</span></div>{data.asignaciones.filter(a => !empresa || a.empresa === empresa).slice(0, 12).map(a => <div className="ati-history-row" key={a.id}><span>{data.activos.find(x => x.id === a.activo_id)?.nombre || "Activo"}</span><span>{a.colaborador_nombre}</span><span>{new Date(`${a.fecha_asignacion}T12:00:00`).toLocaleDateString("es-PE")}</span><span>{a.fecha_devolucion ? new Date(`${a.fecha_devolucion}T12:00:00`).toLocaleDateString("es-PE") : <span className="ati-chip">En uso</span>}</span></div>)}</div> : <div className="ati-empty">El historial aparecerá aquí cuando se registren asignaciones.</div>}
    </section>

    {modal === "nuevo" && <div className="ati-modal-back" onMouseDown={e => e.target === e.currentTarget && setModal("")}><form className="ati-modal" onSubmit={guardarActivo}><div className="ati-modal-head"><h2>Registrar activo físico</h2><button type="button" className="ati-btn" onClick={() => setModal("")}><X size={17}/></button></div><div className="ati-fields">
      <div className="ati-field"><label>Empresa</label><select value={form.empresa} disabled={!esAdminGlobal && Boolean(empresaUsuario)} onChange={e => setForm({ ...form, empresa: e.target.value })}>{(esAdminGlobal ? EMPRESAS : [empresaUsuario || form.empresa]).filter(Boolean).map(x => <option key={x}>{x}</option>)}</select></div>
      <div className="ati-field"><label>Categoría</label><select value={form.categoria} onChange={e => setForm({ ...form, categoria: e.target.value })}>{CATEGORIAS.map(x => <option key={x}>{x}</option>)}</select></div>
      <div className="ati-field"><label>Nombre del activo *</label><input required maxLength="120" value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })} placeholder="Ej. Mouse inalámbrico"/></div>
      <div className="ati-field"><label>Condición</label><select value={form.condicion} onChange={e => setForm({ ...form, condicion: e.target.value })}>{CONDICIONES.map(x => <option key={x}>{x}</option>)}</select></div>
      <div className="ati-field"><label>Marca</label><input value={form.marca} onChange={e => setForm({ ...form, marca: e.target.value })}/></div><div className="ati-field"><label>Modelo</label><input value={form.modelo} onChange={e => setForm({ ...form, modelo: e.target.value })}/></div>
      <div className="ati-field full"><div className="ati-notice" style={{ margin: 0, background: "#eff6ff", color: "#345d9d" }}>El código interno se generará automáticamente al guardar el activo.</div></div><div className="ati-field"><label>Número de serie</label><input value={form.numero_serie} onChange={e => setForm({ ...form, numero_serie: e.target.value })}/></div>
      <div className="ati-field"><label>Ubicación</label><input value={form.ubicacion} onChange={e => setForm({ ...form, ubicacion: e.target.value })}/></div><div className="ati-field"><label>Observaciones</label><input value={form.observaciones} onChange={e => setForm({ ...form, observaciones: e.target.value })}/></div>
    </div><div className="ati-modal-actions"><button type="button" className="ati-btn" onClick={() => setModal("")}>Cancelar</button><button className="ati-btn primary" disabled={guardando}>{guardando ? "Guardando…" : "Guardar activo"}</button></div></form></div>}

    {modal === "asignar" && <div className="ati-modal-back" onMouseDown={e => e.target === e.currentTarget && setModal("")}><form className="ati-modal" onSubmit={asignarActivo}><div className="ati-modal-head"><h2>Asignar activo a colaborador</h2><button type="button" className="ati-btn" onClick={() => setModal("")}><X size={17}/></button></div><div className="ati-fields"><div className="ati-field full"><label>Activo disponible *</label><select required value={asignacion.activoId} onChange={e => setAsignacion({ ...asignacion, activoId: e.target.value })}><option value="">Selecciona un activo</option>{disponibles.map(a => <option key={a.id} value={a.id}>{a.empresa} · {a.nombre} · {a.categoria}{a.codigo_activo ? ` · ${a.codigo_activo}` : ""}</option>)}</select></div><div className="ati-field full"><label>Colaborador *</label><select required value={asignacion.colaboradorId} onChange={e => setAsignacion({ ...asignacion, colaboradorId: e.target.value })}><option value="">Selecciona un colaborador</option>{colaboradores.map(p => <option key={p.id} value={p.id}>{p.empresa} · {p.colaborador}{p.correo ? ` · ${p.correo}` : ""}</option>)}</select></div></div><div className="ati-modal-actions"><button type="button" className="ati-btn" onClick={() => setModal("")}>Cancelar</button><button className="ati-btn primary" disabled={guardando}>{guardando ? "Asignando…" : "Confirmar asignación"}</button></div></form></div>}
  </main>;
}
