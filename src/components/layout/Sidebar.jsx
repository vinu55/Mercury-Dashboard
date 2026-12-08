
import {
  LayoutDashboard,
  CalendarDays,
  ClipboardList,
  FileText,
  Users,
  Bell,
  Settings,
  ShieldCheck,
  Sun,
  Moon,
  LogOut,
} from "lucide-react";

export default function Sidebar({
  activeDashboardSection,
  setActiveDashboardSection,
  setActiveTab,
  catalog,
  serviceIcon,
  greetingName,
  role,
  isAdmin,
  theme,
  changeTheme,
  settingsOpen,
  setSettingsOpen,
  handleLogout,
  mobileNavOpen,
  setMobileNavOpen,
}) {
  const goTo = (section, service = false) => {
    setActiveDashboardSection(section);
    if (service) setActiveTab("Services");
    setMobileNavOpen(false);
    setSettingsOpen(false);
  };
  const navigationItems = [
    {
      id: "execution-details",
      label: "Execution Details",
      icon: ClipboardList,
    },
    {
      id: "case-study",
      label: "Case Study",
      icon: FileText,
    },
    {
      id: "vendors",
      label: "Vendors",
      icon: Users,
    },
  ];

  return (
    <>
    {mobileNavOpen && <button type="button" className="sidebar-mobile-backdrop" aria-label="Close navigation" onClick={() => { setMobileNavOpen(false); setSettingsOpen(false); }}/>}
    <aside className={`side-nav ${mobileNavOpen ? "mobile-open" : ""}`} aria-label="Main navigation">
      <div className="nav-caption">WORKSPACE</div>

      <button
        className={`nav-item ${activeDashboardSection === "home" ? "active" : ""}`}
        aria-current={activeDashboardSection === "home" ? "page" : undefined}
        onClick={() => {
          goTo("home", true);
        }}
      >
        <LayoutDashboard size={17} />
        <span>Home</span>
      </button>

      <button
        className={`nav-item ${activeDashboardSection === "calendar" ? "active" : ""}`}
        aria-current={activeDashboardSection === "calendar" ? "page" : undefined}
        onClick={() => goTo("calendar")}
      >
        <CalendarDays size={17} />
        <span>Calendar</span>
      </button>

      {navigationItems.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          className={`nav-item ${activeDashboardSection === id ? "active" : ""}`}
          aria-current={activeDashboardSection === id ? "page" : undefined}
          onClick={() => goTo(id)}
        >
          <Icon size={17} />
          <span>{label}</span>
        </button>
      ))}

      <button
        className={`nav-item ${activeDashboardSection === "notifications" ? "active" : ""}`}
        aria-current={activeDashboardSection === "notifications" ? "page" : undefined}
        onClick={() => goTo("notifications")}
      >
        <Bell size={17} />
        <span>Notifications</span>
      </button>

      <div className="nav-caption nav-section-caption">
        ENERGY DIVISIONS
      </div>

      {Object.entries(catalog).map(([name, data]) => (
        <button
          key={name}
          className={`nav-item ${activeDashboardSection === name ? "active" : ""}`}
          aria-current={activeDashboardSection === name ? "page" : undefined}
          onClick={() => {
            goTo(name, true);
          }}
        >
          <span className="nav-icon" style={{ color: data.color }}>
            {serviceIcon(data.icon, 17)}
          </span>
          <span>{name}</span>
        </button>
      ))}

      <div className="nav-spacer" />

      <div className="sidebar-settings-wrap">
        <button
          className={`nav-item ${settingsOpen ? "active" : ""}`}
          onClick={() => setSettingsOpen((open) => !open)}
          aria-expanded={settingsOpen}
        >
          <Settings size={17} />
          <span>Settings</span>
        </button>
        {settingsOpen && <>
          <button className="settings-dismiss" aria-label="Close settings" onClick={() => setSettingsOpen(false)} />
          <div className="settings-menu sidebar-settings-menu">
            <div className="settings-heading">Workspace settings</div>
            <div className="settings-role"><span className="settings-role-icon"><ShieldCheck size={17}/></span><div><b>{role} account</b><small>{isAdmin ? "Full access" : "Read-only access"}</small></div></div>
            <div className="settings-divider"/><span className="settings-label">Appearance</span>
            <div className="theme-options"><button className={theme === "light" ? "active" : ""} onClick={() => changeTheme("light")}><Sun size={15}/>Light</button><button className={theme === "dark" ? "active" : ""} onClick={() => changeTheme("dark")}><Moon size={15}/>Dark</button></div>
            <div className="settings-divider"/><button className="logout-button" onClick={handleLogout}><LogOut size={16}/>Log out</button>
          </div>
        </>}
      </div>

      <div className="nav-user">
        <span className="user-avatar">
          {greetingName.slice(0, 1).toUpperCase()}
        </span>
        <span>
          <b>{greetingName}</b>
          <small>{role}</small>
        </span>
      </div>
    </aside>
    </>
  );
}
