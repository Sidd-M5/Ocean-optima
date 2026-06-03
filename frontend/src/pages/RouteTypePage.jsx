import React from "react";
import { motion } from "framer-motion";
import { useNavigate, useLocation } from "react-router-dom";
import "./RouteTypePage.css";

const ROUTE_TYPES = [
  {
    key: "balanced",
    icon: "🧭",
    title: "AI Optimised",
    badge: "RECOMMENDED",
    desc: "Best balance of speed, safety, and fuel efficiency. Powered by A* with ML weighting.",
    color: "#9c27b0",
    glow: "rgba(156,39,176,0.3)",
  },
  {
    key: "time",
    icon: "⚡",
    title: "Fastest Route",
    badge: "SPEED",
    desc: "Minimises travel time. Prioritises direct paths over hazard avoidance.",
    color: "#ff9800",
    glow: "rgba(255,152,0,0.3)",
  },
  {
    key: "safety",
    icon: "🛡️",
    title: "Safest Route",
    badge: "SAFETY",
    desc: "Avoids high-risk zones — piracy hotspots, storm corridors, and rough seas.",
    color: "#4caf50",
    glow: "rgba(76,175,80,0.3)",
  },
];

export default function RouteTypePage() {
  const navigate = useNavigate();
  const location = useLocation();

  // Receive ports from SelectPorts
  const { startPort, endPort } = location.state || {};

  const handleSelect = (routeKey) => {
    // Pass all selection data to Dashboard via state
    navigate("/dashboard", {
      state: {
        startPort,
        endPort,
        priority: routeKey,
      },
    });
  };

  return (
    <div className="rt-container">
      {/* Background */}
      <div className="rt-bg">
        <div className="rt-wave rt-wave1" />
        <div className="rt-wave rt-wave2" />
        <div className="rt-wave rt-wave3" />
      </div>

      <div className="rt-content">
        {/* Header */}
        <motion.div
          className="rt-header"
          initial={{ opacity: 0, y: -24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <span className="rt-anchor">⚓</span>
          <h1 className="rt-title">Choose Route Type</h1>
          <p className="rt-sub">How should we plot your voyage?</p>
        </motion.div>

        {/* Port summary strip */}
        {startPort && endPort && (
          <motion.div
            className="rt-route-strip"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
          >
            <span className="rt-strip-port rt-strip-start">🏭 {startPort.name}</span>
            <span className="rt-strip-arrow">──────────────→</span>
            <span className="rt-strip-port rt-strip-end">🏭 {endPort.name}</span>
          </motion.div>
        )}

        {/* Cards */}
        <div className="rt-grid">
          {ROUTE_TYPES.map((r, i) => (
            <motion.button
              key={r.key}
              className="rt-card"
              style={{ "--card-color": r.color, "--card-glow": r.glow }}
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.25 + i * 0.1, duration: 0.5 }}
              whileHover={{ y: -6, scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => handleSelect(r.key)}
            >
              <div className="rt-card-badge">{r.badge}</div>
              <div className="rt-card-icon">{r.icon}</div>
              <h3 className="rt-card-title">{r.title}</h3>
              <p className="rt-card-desc">{r.desc}</p>
              <div className="rt-card-cta">Select →</div>
            </motion.button>
          ))}
        </div>

        {/* Back link */}
        <motion.button
          className="rt-back"
          onClick={() => navigate("/select-ports")}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.6 }}
        >
          ← Back to port selection
        </motion.button>
      </div>
    </div>
  );
}