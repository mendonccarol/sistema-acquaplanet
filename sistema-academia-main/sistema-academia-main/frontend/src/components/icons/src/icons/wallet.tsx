import { createIcon } from "../create-icon"

/** Wallet */
export const WalletIcon = createIcon("WalletIcon", () => (
  <>
    <path d="M4 6h15v14H4z" stroke="none" style={{ fill: "var(--acqua-duo-body, currentColor)", fillOpacity: "var(--acqua-duo-body-opacity, 0.4)" }} />
    <path d="M4 6l2-2h12" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-detail, currentColor)", strokeOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
    <path d="M14 11h6v5h-6a2.5 2.5 0 0 1 0-5z" stroke="none" style={{ fill: "var(--acqua-duo-detail, currentColor)", fillOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
    <path d="M15 13.5h.1" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--acqua-duo-detail, currentColor)", strokeOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
  </>
))

export default WalletIcon
