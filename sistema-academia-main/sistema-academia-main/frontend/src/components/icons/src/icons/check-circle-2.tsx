import { createIcon } from "../create-icon"

/** Approved */
export const CheckCircle2Icon = createIcon("CheckCircle2Icon", () => (
  <>
    <circle cx="12" cy="12" r="9" stroke="none" style={{ fill: "var(--acqua-duo-body, currentColor)", fillOpacity: "var(--acqua-duo-body-opacity, 0.4)" }} />
    <path d="M7 12.5 10.5 16 18 8.5" fill="none" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-detail, currentColor)", strokeOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
  </>
))

export default CheckCircle2Icon
