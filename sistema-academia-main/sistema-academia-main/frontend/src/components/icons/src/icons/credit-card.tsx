import { createIcon } from "../create-icon"

/** Credit card */
export const CreditCardIcon = createIcon("CreditCardIcon", () => (
  <>
    <rect x="3" y="5" width="18" height="14" rx="3" stroke="none" style={{ fill: "var(--acqua-duo-body, currentColor)", fillOpacity: "var(--acqua-duo-body-opacity, 0.4)" }} />
    <rect x="3" y="8" width="18" height="3.5" rx="1" stroke="none" style={{ fill: "var(--acqua-duo-detail, currentColor)", fillOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
    <rect x="6" y="14.5" width="4.5" height="2" rx="1" stroke="none" style={{ fill: "var(--acqua-duo-detail, currentColor)", fillOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
  </>
))

export default CreditCardIcon
