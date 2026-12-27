import type { PdfFormat } from '../lib/pdf'

export function PedigreePreview({ format, gender }: { format: PdfFormat; gender: string }) {
  const buck = '#72cfd7'
  const doe = '#f8a7c9'
  const subject = gender === 'Buck' ? buck : gender === 'Doe' ? doe : '#d4d4d4'
  return (
    <svg
      viewBox="0 0 88 68"
      aria-hidden="true"
      className="w-14 shrink-0 rounded-sm bg-white shadow-sm ring-1 ring-neutral-200 sm:w-16"
    >
      {format === 'Horizontal tree' ? (
        <>
          <path d="M5 6h8 M32 6h24" stroke="#525252" strokeWidth="2" />
          <path
            d="M36 3h16 M32 9h24 M5 48h16 M5 51h12 M5 54h5 M5 60h12 M5 63h16"
            stroke="#a3a3a3"
          />
          {[1, 2, 4, 8].map((count, column) =>
            Array.from({ length: count }, (_, i) => (
              <rect
                key={column + '-' + i}
                x={5 + 20 * column}
                y={11 + (27 * (2 * i + 1)) / count - 2.75}
                rx="1"
                width="18"
                height="5.5"
                fill={column === 0 ? subject : i % 2 === 0 ? buck : doe}
              />
            )),
          )}
        </>
      ) : (
        <g fill="none" stroke="#a3a3a3">
          <path d="M25 7h38" stroke="#525252" strokeWidth="3" />
          <path d="M12 13h64 M6 18h76 M6 21h76" />
          <path d="M6 25h76v22H6z M34 25v22 M46 25v22 M56 25v22 M67 25v22" />
          <path d="M6 29h76 M6 33h76 M6 37h76 M6 41h76 M6 45h76" stroke="#d4d4d4" />
          <path d="M6 52h25 M6 56h25 M6 60h25 M36 52h13v8H36z M54 52h28 M54 56h28 M54 60h28" />
        </g>
      )}
    </svg>
  )
}
