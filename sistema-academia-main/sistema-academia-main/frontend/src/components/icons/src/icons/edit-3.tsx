import { createIcon } from "../create-icon"

/** Edit note */
export const Edit3Icon = createIcon("Edit3Icon", () => (
  <>
    <path d="M4 4.5h8" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-body, currentColor)", strokeOpacity: "var(--acqua-duo-body-opacity, 0.4)" }} />
    <path d="M4 8.5h5" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-detail, currentColor)", strokeOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
    <path d="M4 12.5h4" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-detail, currentColor)", strokeOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
    <path d="m9 20 2.5-5.5L17 9a2 2 0 0 1 3 3l-5.5 5.5z" stroke="none" style={{ fill: "var(--acqua-duo-detail, currentColor)", fillOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
  </>
))

export default Edit3Icon
