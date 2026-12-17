import { createIcon } from "../create-icon"

/** Waves */
export const WavesIcon = createIcon("WavesIcon", () => (
  <>
    <path d="M3 6h18c0 2.4-1.8 4-4 4-2.5 0-3-1.8-5-1.8S9.5 10 7 10c-2.2 0-4-1.6-4-4z" stroke="none" style={{ fill: "var(--acqua-duo-body, currentColor)", fillOpacity: "var(--acqua-duo-body-opacity, 0.4)" }} />
    <path d="M3 11.5h18c0 2.4-1.8 4-4 4-2.5 0-3-1.8-5-1.8S9.5 15.5 7 15.5c-2.2 0-4-1.6-4-4z" stroke="none" style={{ fill: "var(--acqua-duo-detail, currentColor)", fillOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
    <path d="M3 17h18c0 2.1-1.8 3.5-4 3.5-2.5 0-3-1.5-5-1.5s-2.5 1.5-5 1.5c-2.2 0-4-1.4-4-3.5z" stroke="none" style={{ fill: "var(--acqua-duo-body, currentColor)", fillOpacity: "var(--acqua-duo-body-opacity, 0.4)" }} />
  </>
))

export default WavesIcon
