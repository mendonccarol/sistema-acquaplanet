import { createIcon } from "../create-icon"

/** Arrow down right */
export const ArrowDownRightIcon = createIcon("ArrowDownRightIcon", () => (
  <>
    <path d="M6 6 18 18" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-body, currentColor)", strokeOpacity: "var(--acqua-duo-body-opacity, 0.4)" }} />
    <path d="M18 8v10H8" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-detail, currentColor)", strokeOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
  </>
))

export default ArrowDownRightIcon
