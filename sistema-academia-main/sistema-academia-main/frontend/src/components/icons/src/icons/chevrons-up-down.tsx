import { createIcon } from "../create-icon"

/** Sort */
export const ChevronsUpDownIcon = createIcon("ChevronsUpDownIcon", () => (
  <>
    <path d="m7 9 5-5 5 5" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-body, currentColor)", strokeOpacity: "var(--acqua-duo-body-opacity, 0.4)" }} />
    <path d="m7 15 5 5 5-5" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-detail, currentColor)", strokeOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
  </>
))

export default ChevronsUpDownIcon
