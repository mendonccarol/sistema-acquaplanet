import { createIcon } from "../create-icon"

/** Double check */
export const CheckCheckIcon = createIcon("CheckCheckIcon", () => (
  <>
    <path d="m3.5 12 3 3 5.5-6" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-body, currentColor)", strokeOpacity: "var(--acqua-duo-body-opacity, 0.4)" }} />
    <path d="m8.5 12 3 3 9-9" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-detail, currentColor)", strokeOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
  </>
))

export default CheckCheckIcon
