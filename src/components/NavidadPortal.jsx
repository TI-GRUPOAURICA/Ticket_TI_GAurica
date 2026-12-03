const ACTIVO_EN_DICIEMBRE = new Date().getMonth() === 11;
const COPOS = Array.from({ length: 34 }, (_, indice) => ({
  left: indice % 2 === 0
    ? `${0.5 + (Math.floor(indice / 2) % 5) * 0.35}%`
    : `${99.5 - (Math.floor(indice / 2) % 5) * 0.35}%`,
  delay: `-${(indice * 7) % 18}s`,
  duration: `${12 + (indice % 10)}s`,
  size: `${9 + (indice % 8)}px`,
  opacity: 0.25 + (indice % 5) * 0.1,
}));

const estilos = `
.portal-navidad-nieve{position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:40}
.portal-navidad-copo{position:absolute;top:-22px;color:#9fc5ee;text-shadow:0 1px 3px #fff;animation:portal-navidad-caida linear infinite;will-change:transform}
@keyframes portal-navidad-caida{from{transform:translate3d(0,-20px,0) rotate(0)}to{transform:translate3d(24px,110vh,0) rotate(360deg)}}
.portal-navidad-logo{position:relative;display:inline-block}
.portal-navidad-gorro{position:absolute;width:30px;height:26px;top:-12px;right:-7px;z-index:2;transform:rotate(12deg);filter:drop-shadow(0 1px 1px #64748b66)}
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

export function GorroNavideno({ children }) {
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
