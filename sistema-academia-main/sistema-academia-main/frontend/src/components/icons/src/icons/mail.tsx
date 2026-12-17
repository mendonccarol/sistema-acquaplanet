import { createIcon } from "../create-icon"

/** Mail */
export const MailIcon = createIcon("MailIcon", () => (
  <>
    <path d="M3.5 5.5h17v13h-17z" stroke="none" style={{ fill: "var(--acqua-duo-body, currentColor)", fillOpacity: "var(--acqua-duo-body-opacity, 0.4)" }} />
    <path d="m4 7 8 6 8-6" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-detail, currentColor)", strokeOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
  </>
))

export default MailIcon
