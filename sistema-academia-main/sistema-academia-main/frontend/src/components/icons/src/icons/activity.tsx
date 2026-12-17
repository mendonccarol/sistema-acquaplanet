import { createIcon } from "../create-icon"

/** Activity */
export const ActivityIcon = createIcon("ActivityIcon", () => (
  <>
    <path d="M3 12h4l2.2-5.5L13 18l2.2-6H21" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-detail, currentColor)", strokeOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
  </>
))

export default ActivityIcon
