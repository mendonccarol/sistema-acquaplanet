import { createIcon } from "../create-icon"

/** Chevron up */
export const ChevronUpIcon = createIcon("ChevronUpIcon", () => (
  <>
    <path d="m6 15 6-6 6 6" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-detail, currentColor)", strokeOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
  </>
))

export default ChevronUpIcon
