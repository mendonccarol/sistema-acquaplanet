import { createIcon } from "../create-icon"

/** Home */
export const HomeIcon = createIcon("HomeIcon", () => (
  <>
    <path d="M4 10.5 12 4l8 6.5V19a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" stroke="none" style={{ fill: "var(--acqua-duo-body, currentColor)", fillOpacity: "var(--acqua-duo-body-opacity, 0.4)" }} />
    <path d="m3 10 7.8-6.3a2 2 0 0 1 2.4 0L21 10l-1.8 2L12 6.5 4.8 12z" stroke="none" style={{ fill: "var(--acqua-duo-detail, currentColor)", fillOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
    <rect x="10" y="14" width="4" height="7" rx="1.2" stroke="none" style={{ fill: "var(--acqua-duo-detail, currentColor)", fillOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
  </>
))

export default HomeIcon
