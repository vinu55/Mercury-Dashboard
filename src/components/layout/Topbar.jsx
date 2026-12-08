
import { Menu, ShieldCheck, X } from "lucide-react";

export default function Topbar({ role, mobileNavOpen, setMobileNavOpen }) {
  return (
    <header className="topbar">
      <div className="topbar-brand">
        <button className="mobile-nav-toggle" type="button" aria-label={mobileNavOpen ? "Close navigation" : "Open navigation"} aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen((open) => !open)}>{mobileNavOpen ? <X size={19}/> : <Menu size={19}/>}</button>
        <img src="/mercury-logo.png" alt="Mercury Energy Solutions" />
        <span>Enquiry Dashboard</span>
      </div>

      <div className="topbar-right">
        <span className="connection-label">
          <i /> Connected
        </span>

        <span className="role-label">
          <ShieldCheck size={15} />
          {role}
        </span>

      </div>
    </header>
  );
}
