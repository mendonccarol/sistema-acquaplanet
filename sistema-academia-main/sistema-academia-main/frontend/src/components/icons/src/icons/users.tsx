import { createIcon } from "../create-icon"

/** Users */
export const UsersIcon = createIcon("UsersIcon", () => (
  <>
    <circle cx="9" cy="7" r="4" stroke="none" style={{ fill: "var(--acqua-duo-body, currentColor)", fillOpacity: "var(--acqua-duo-body-opacity, 0.4)" }} />
    <path d="M2.5 20v-1a6.5 6.5 0 0 1 13 0v1z" stroke="none" style={{ fill: "var(--acqua-duo-body, currentColor)", fillOpacity: "var(--acqua-duo-body-opacity, 0.4)" }} />
    <circle cx="17" cy="8.5" r="3" stroke="none" style={{ fill: "var(--acqua-duo-detail, currentColor)", fillOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
    <path d="M16 14a5.5 5.5 0 0 1 5.5 5.5v.5H16z" stroke="none" style={{ fill: "var(--acqua-duo-detail, currentColor)", fillOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
  </>
))

export default UsersIcon
