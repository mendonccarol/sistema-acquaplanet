import { createIcon } from "../create-icon"

/** Arrow up right */
export const ArrowUpRightIcon = createIcon("ArrowUpRightIcon", () => (
  <>
    <path d="M6 18 18 6" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-body, currentColor)", strokeOpacity: "var(--acqua-duo-body-opacity, 0.4)" }} />
    <path d="M8 6h10v10" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-detail, currentColor)", strokeOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
  </>
))

export default ArrowUpRightIcon
