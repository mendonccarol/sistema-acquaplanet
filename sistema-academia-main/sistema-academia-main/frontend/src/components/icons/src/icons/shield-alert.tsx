import { createIcon } from "../create-icon"

/** Shield alert */
export const ShieldAlertIcon = createIcon("ShieldAlertIcon", () => (
  <>
    <path d="M12 3 20 6v5.5c0 4.4-3 7.5-8 9.5-5-2-8-5.1-8-9.5V6z" stroke="none" style={{ fill: "var(--acqua-duo-body, currentColor)", fillOpacity: "var(--acqua-duo-body-opacity, 0.4)" }} />
    <path d="M12 7v5" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-detail, currentColor)", strokeOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
    <path d="M12 15.5v.2" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-detail, currentColor)", strokeOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
  </>
))

export default ShieldAlertIcon
