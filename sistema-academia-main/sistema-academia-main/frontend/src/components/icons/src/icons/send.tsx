import { createIcon } from "../create-icon"

/** Send */
export const SendIcon = createIcon("SendIcon", () => (
  <>
    <path d="M21 3 10 14" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-body, currentColor)", strokeOpacity: "var(--acqua-duo-body-opacity, 0.4)" }} />
    <path d="m21 3-7 18-4-7-7-4z" stroke="none" style={{ fill: "var(--acqua-duo-detail, currentColor)", fillOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
  </>
))

export default SendIcon
