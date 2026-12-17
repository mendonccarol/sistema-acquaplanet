import { createIcon } from "../create-icon"

/** Search */
export const SearchIcon = createIcon("SearchIcon", () => (
  <>
    <path d="M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14M10 6a4 4 0 1 1 0 8 4 4 0 0 1 0-8" stroke="none" fillRule="evenodd" clipRule="evenodd" style={{ fill: "var(--acqua-duo-body, currentColor)", fillOpacity: "var(--acqua-duo-body-opacity, 0.4)" }} />
    <path d="M14.5 14.5 20.5 20.5" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-detail, currentColor)", strokeOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
    <path d="M6.5 8a4.5 4.5 0 0 1 5.8-2.5" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-detail, currentColor)", strokeOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
  </>
))

export default SearchIcon
