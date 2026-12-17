import { createIcon } from "../create-icon"

/** Clock */
export const ClockIcon = createIcon("ClockIcon", () => (
  <>
    <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-body, currentColor)", strokeOpacity: "var(--acqua-duo-body-opacity, 0.4)" }} />
    <path d="M12 7v5l3.5 2" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-detail, currentColor)", strokeOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
  </>
))

export default ClockIcon
