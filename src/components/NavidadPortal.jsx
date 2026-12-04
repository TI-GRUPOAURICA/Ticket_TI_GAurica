const ACTIVO_EN_DICIEMBRE = new Date().getMonth() === 11;
const COPOS = Array.from({ length: 34 }, (_, indice) => ({
  left: `${(indice * 37 + 11) % 100}%`,
  delay: `-${(indice * 7) % 18}s`,
  duration: `${12 + (indice % 10)}s`,
  size: `${9 + (indice % 8)}px`,
  opacity: 0.25 + (indice % 5) * 0.1,
}));

const estilos = `
.portal-navidad-nieve{position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:40}
.portal-navidad-copo{position:absolute;top:-22px;color:#9fc5ee;text-shadow:0 1px 3px #fff;animation:portal-navidad-caida linear infinite;will-change:transform}
@keyframes portal-navidad-caida{from{transform:translate3d(0,-20px,0) rotate(0)}to{transform:translate3d(24px,110vh,0) rotate(360deg)}}
.portal-navidad-logo{position:relative;display:inline-flex;flex:0 0 auto;width:max-content;max-width:100%;align-items:center}
.portal-navidad-gorro{position:absolute;width:30px;height:26px;top:-8px;left:70%;right:auto;z-index:2;transform:rotate(12deg);filter:drop-shadow(0 1px 1px #64748b66)}
.portal-navidad-esquina{position:absolute;top:-18px;right:20px;width:38px;height:32px;z-index:4;transform:rotate(15deg);pointer-events:none;filter:drop-shadow(0 1px 1px #64748b66)}
.portal-navidad-esquina svg{width:100%;height:100%}
@media(prefers-reduced-motion:reduce){.portal-navidad-copo{animation:none;top:12%;will-change:auto}}
`;

export function NieveNavidena() {
  if (!ACTIVO_EN_DICIEMBRE) return null;
  return (
    <div className="portal-navidad-nieve" aria-hidden="true">
      <style>{estilos}</style>
      {COPOS.map((copo, indice) => (
        <span
          className="portal-navidad-copo"
          key={indice}
          style={{
            left: copo.left,
            animationDelay: copo.delay,
            animationDuration: copo.duration,
            fontSize: copo.size,
            opacity: copo.opacity,
          }}
        >
          ❄
        </span>
      ))}
    </div>
  );
}

export function GorroNavideno({ children, ubicacion = "logo" }) {
  if (!ACTIVO_EN_DICIEMBRE && ubicacion === "esquina") return null;
  if (ubicacion === "esquina") {
    return (
      <span className="portal-navidad-esquina" aria-hidden="true">
        <svg viewBox="0 0 32 27">
          <path d="M4 19C7 9 13 4 23 2c0 7 2 12 6 17H4Z" fill="#dc2626" />
          <path d="M4 18h25v5H4z" fill="#f8fafc" stroke="#cbd5e1" />
          <circle cx="24" cy="3" r="3.5" fill="#fff" stroke="#e2e8f0" />
        </svg>
      </span>
    );
  }
  return (
    <span className="portal-navidad-logo">
      {children}
      {ACTIVO_EN_DICIEMBRE && (
        <svg className="portal-navidad-gorro" viewBox="0 0 32 27" aria-hidden="true">
          <path d="M4 19C7 9 13 4 23 2c0 7 2 12 6 17H4Z" fill="#dc2626" />
          <path d="M4 18h25v5H4z" fill="#f8fafc" stroke="#cbd5e1" />
          <circle cx="24" cy="3" r="3.5" fill="#fff" stroke="#e2e8f0" />
        </svg>
      )}
    </span>
  );
}
