import { createIcon } from "../create-icon"

/** Alert octagon */
export const AlertOctagonIcon = createIcon("AlertOctagonIcon", () => (
  <>
    <path d="M8 3.5h8l4.5 4.5v8L16 20.5H8L3.5 16V8z" stroke="none" style={{ fill: "var(--acqua-duo-body, currentColor)", fillOpacity: "var(--acqua-duo-body-opacity, 0.4)" }} />
    <path d="M12 7v6" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-detail, currentColor)", strokeOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
    <path d="M12 16.5v.2" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-detail, currentColor)", strokeOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
  </>
))

export default AlertOctagonIcon
