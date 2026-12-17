import { createIcon } from "../create-icon"

/** Arrow right */
export const ArrowRightIcon = createIcon("ArrowRightIcon", () => (
  <>
    <path d="M4 12h15" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-body, currentColor)", strokeOpacity: "var(--acqua-duo-body-opacity, 0.4)" }} />
    <path d="m14 7 5 5-5 5" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-detail, currentColor)", strokeOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
  </>
))

export default ArrowRightIcon
