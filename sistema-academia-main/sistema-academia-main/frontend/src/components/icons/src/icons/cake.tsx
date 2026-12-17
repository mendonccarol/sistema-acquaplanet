import { createIcon } from "../create-icon"

/** Birthday cake */
export const CakeIcon = createIcon("CakeIcon", () => (
  <>
    <path d="M4 12h16v8H4z" stroke="none" style={{ fill: "var(--acqua-duo-body, currentColor)", fillOpacity: "var(--acqua-duo-body-opacity, 0.4)" }} />
    <path d="M4 12c1.2-2 2.8-2.5 4-1.4 1.2-1.1 2.8-.6 4 1.4 1.2-2 2.8-2.5 4-1.4 1.2-1.1 2.8-.6 4 1.4v2H4z" stroke="none" style={{ fill: "var(--acqua-duo-detail, currentColor)", fillOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
    <rect x="7" y="6" width="2" height="4" rx="1" stroke="none" style={{ fill: "var(--acqua-duo-detail, currentColor)", fillOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
    <rect x="11" y="4" width="2" height="6" rx="1" stroke="none" style={{ fill: "var(--acqua-duo-detail, currentColor)", fillOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
    <rect x="15" y="6" width="2" height="4" rx="1" stroke="none" style={{ fill: "var(--acqua-duo-detail, currentColor)", fillOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
  </>
))

export default CakeIcon
