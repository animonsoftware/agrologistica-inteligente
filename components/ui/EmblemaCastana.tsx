/**
 * Emblema botánico y cartográfico propio de la castaña amazónica (Bertholletia excelsa)
 * y la cuenca de Riberalta, Bolivia. SVG vectorial sin dependencias ni fotos externas.
 */
export function EmblemaCastana({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <circle cx="32" cy="32" r="30" fill="#132A1E" />
      <circle cx="32" cy="32" r="27" stroke="#C68B59" strokeOpacity="0.45" strokeWidth="1.5" />
      {/* Coco de castaña (cápsula leñosa) */}
      <circle cx="32" cy="34" r="15" fill="#7C3F1D" stroke="#C68B59" strokeWidth="1.5" />
      {/* Semillas triangulares de almendra amazónica */}
      <path d="M32 21L38 33H26L32 21Z" fill="#FAF7F2" />
      <path d="M22 36L31 35L27 45L22 36Z" fill="#E8D8C3" />
      <path d="M42 36L33 35L37 45L42 36Z" fill="#E8D8C3" />
      {/* Hoja amazónica superior */}
      <path
        d="M32 10C37 10 41 13 42 18C37 18 33 15 32 10Z"
        fill="#3A7D58"
      />
      <path
        d="M32 10C27 10 23 13 22 18C27 18 31 15 32 10Z"
        fill="#52A375"
      />
    </svg>
  );
}
