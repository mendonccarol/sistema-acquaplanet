import { createIcon } from "../create-icon"

/** Chevron down */
export const ChevronDownIcon = createIcon("ChevronDownIcon", () => (
  <>
    <path d="m6 9 6 6 6-6" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-detail, currentColor)", strokeOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
  </>
))

export default ChevronDownIcon
