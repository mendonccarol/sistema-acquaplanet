import { createIcon } from "../create-icon"

/** Trending up */
export const TrendingUpIcon = createIcon("TrendingUpIcon", () => (
  <>
    <path d="M3.5 17.5 9 12l4 3 7.5-8" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-body, currentColor)", strokeOpacity: "var(--acqua-duo-body-opacity, 0.4)" }} />
    <path d="M14.5 7H20v5.5" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-detail, currentColor)", strokeOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
  </>
))

export default TrendingUpIcon
