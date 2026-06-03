import React, { useState, useEffect } from "react";
import axios from "axios";
import { motion, AnimatePresence } from "framer-motion";
import AdminPortsManager from "./AdminPortsManager";
import AdminRouteColors from "./AdminRouteColors";
import AdminUsers from "./AdminUsers";
import AdminPortIcons from "./AdminPortIcons";
import "./AdminDashboard.css";

const API_BASE = "http://localhost:5001";

const NAV_ITEMS = [
  { key: "ports",  label: "Ports",        icon: "⚓", desc: "Manage port data" },
  { key: "icons",  label: "Port Icons",   icon: "🗺️", desc: "Customize icons"  },
  { key: "colors", label: "Route Colors", icon: "🎨", desc: "Style routes"     },
  { key: "users",  label: "Users",        icon: "👥", desc: "Manage accounts"  },
];

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState("ports");
  const [user, setUser] = useState(null);
  const [unauthorized, setUnauthorized] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  useEffect(() => {
    const stored = JSON.parse(localStorage.getItem("user"));
    if (!stored) { setUnauthorized(true); return; }
    verifyRole(stored.email);
  }, []);

  const verifyRole = async (email) => {
    try {
      const res = await axios.post(`${API_BASE}/auth/me`, { email });
      if (res.data.user.role !== "admin") setUnauthorized(true);
      else setUser(res.data.user);
    } catch {
      setUnauthorized(true);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("user");
    window.location.href = "/login";
  };

  // ── Unauthorized screen ──────────────────────────────
  if (unauthorized) {
    return (
      <div className="admin-denied">
        <motion.div
          className="denied-card"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
        >
          <div className="denied-icon">🚫</div>
          <h2 className="denied-title">Access Denied</h2>
          <p className="denied-sub">Only admin users can access this section.</p>
          <button className="denied-btn" onClick={() => window.location.href = "/login"}>
            ← Return to Login
          </button>
        </motion.div>
      </div>
    );
  }

  const activeItem = NAV_ITEMS.find((i) => i.key === activeTab);

  // ── Main layout ──────────────────────────────────────
  return (
    <div className="admin-layout">

      {/* ── Sidebar ── */}
      <aside className={`admin-sidebar ${sidebarOpen ? "open" : "collapsed"}`}>
        {/* Brand */}
        <div className="sidebar-brand">
          <span className="sidebar-anchor">⚓</span>
          {sidebarOpen && (
            <div className="sidebar-brand-text">
              <span className="sidebar-brand-name">Ocean Optima</span>
              <span className="sidebar-brand-badge">Admin</span>
            </div>
          )}
          <button className="sidebar-toggle" onClick={() => setSidebarOpen(!sidebarOpen)}>
            {sidebarOpen ? "◀" : "▶"}
          </button>
        </div>

        <div className="sidebar-divider" />

        {/* Navigation */}
        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.key}
              className={`sidebar-item ${activeTab === item.key ? "active" : ""}`}
              onClick={() => setActiveTab(item.key)}
              title={!sidebarOpen ? item.label : undefined}
            >
              <span className="sidebar-item-icon">{item.icon}</span>
              {sidebarOpen && (
                <div className="sidebar-item-text">
                  <span className="sidebar-item-label">{item.label}</span>
                  <span className="sidebar-item-desc">{item.desc}</span>
                </div>
              )}
              {activeTab === item.key && <div className="sidebar-active-bar" />}
            </button>
          ))}
        </nav>

        {/* User footer */}
        <div className="sidebar-footer">
          <div className="sidebar-divider" />
          {user && (
            <div className="sidebar-user">
              <div className="sidebar-avatar">
                {user.name?.[0]?.toUpperCase() ?? "A"}
              </div>
              {sidebarOpen && (
                <div className="sidebar-user-info">
                  <span className="sidebar-user-name">{user.name}</span>
                  <span className="sidebar-user-role">Administrator</span>
                </div>
              )}
            </div>
          )}
          <button className="sidebar-logout" onClick={handleLogout} title="Logout">
            🚪{sidebarOpen && " Logout"}
          </button>
        </div>
      </aside>

      {/* ── Main Content ── */}
      <main className="admin-main">
        {/* Top bar */}
        <div className="admin-topbar">
          <div className="topbar-left">
            <span className="topbar-icon">{activeItem?.icon}</span>
            <div>
              <h1 className="topbar-title">{activeItem?.label}</h1>
              <p className="topbar-sub">{activeItem?.desc}</p>
            </div>
          </div>
          <div className="topbar-right">
            <span className="topbar-time">
              {new Date().toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}
            </span>
          </div>
        </div>

        {/* Tab content */}
        <div className="admin-content">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              transition={{ duration: 0.25 }}
              style={{ height: "100%" }}
            >
              {activeTab === "ports"  && <AdminPortsManager />}
              {activeTab === "icons"  && <AdminPortIcons />}
              {activeTab === "colors" && <AdminRouteColors />}
              {activeTab === "users"  && <AdminUsers />}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}