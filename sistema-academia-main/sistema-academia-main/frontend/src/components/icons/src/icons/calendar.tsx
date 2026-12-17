import { createIcon } from "../create-icon"

/** Calendar */
export const CalendarIcon = createIcon("CalendarIcon", () => (
  <>
    <rect x="3" y="5" width="18" height="16" rx="3" stroke="none" style={{ fill: "var(--acqua-duo-body, currentColor)", fillOpacity: "var(--acqua-duo-body-opacity, 0.4)" }} />
    <rect x="3" y="5" width="18" height="5" rx="3" stroke="none" style={{ fill: "var(--acqua-duo-detail, currentColor)", fillOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
    <rect x="7" y="3" width="2" height="5" rx="1" stroke="none" style={{ fill: "var(--acqua-duo-detail, currentColor)", fillOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
    <rect x="15" y="3" width="2" height="5" rx="1" stroke="none" style={{ fill: "var(--acqua-duo-detail, currentColor)", fillOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
    <rect x="7" y="13" width="4" height="4" rx="1" stroke="none" style={{ fill: "var(--acqua-duo-detail, currentColor)", fillOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
  </>
))

export default CalendarIcon
