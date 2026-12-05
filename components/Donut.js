export default function Donut({ a, b, labelA, labelB, onSelect }) {
  const total = a + b || 1
  const C = 2 * Math.PI * 40
  const da = (a / total) * C
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
      <svg viewBox="0 0 100 100" width="120" height="120" role={onSelect ? 'group' : 'img'} aria-label={`${labelA} ${a}, ${labelB} ${b}`}>
        <circle cx="50" cy="50" r="40" fill="none" stroke="var(--b)" strokeWidth="14" />
        {onSelect && b > 0 && <circle cx="50" cy="50" r="40" fill="none" stroke="var(--m)" strokeWidth="14"
          strokeDasharray={`${C - da} ${da}`} strokeDashoffset={`-${da}`} transform="rotate(-90 50 50)"
          role="button" tabIndex="0" aria-label={`Lihat ${labelB}: ${b}`} style={{ cursor: 'pointer' }}
          onClick={() => onSelect(labelB, b)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(labelB, b) } }} />}
        {onSelect && a > 0 ? <circle cx="50" cy="50" r="40" fill="none" stroke="var(--a)" strokeWidth="14"
          strokeDasharray={`${da} ${C - da}`} transform="rotate(-90 50 50)"
          role="button" tabIndex="0" aria-label={`Lihat ${labelA}: ${a}`} style={{ cursor: 'pointer' }}
          onClick={() => onSelect(labelA, a)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(labelA, a) } }} />
          : <circle cx="50" cy="50" r="40" fill="none" stroke="var(--a)" strokeWidth="14"
            strokeDasharray={`${da} ${C - da}`} transform="rotate(-90 50 50)" /> }
        <text x="50" y="55" textAnchor="middle" fontSize="18" fontWeight="700" fill="currentColor">{Math.round((a / total) * 100)}%</text>
      </svg>
      <div className="donut-legend" style={{ fontSize: 13 }}>
        {onSelect ? (
          <>
            <button type="button" onClick={() => onSelect(labelA, a)}><span style={{ color: 'var(--a)' }}>●</span> {labelA}: <b>{a.toLocaleString('id-ID')}</b></button>
            <button type="button" onClick={() => onSelect(labelB, b)}><span style={{ color: 'var(--m)' }}>●</span> {labelB}: <b>{b.toLocaleString('id-ID')}</b></button>
          </>
        ) : (
          <><div><span style={{ color: 'var(--a)' }}>●</span> {labelA}: <b>{a}</b></div><div><span style={{ color: 'var(--b)' }}>●</span> {labelB}: <b>{b}</b></div></>
        )}
      </div>
    </div>
  )
}
