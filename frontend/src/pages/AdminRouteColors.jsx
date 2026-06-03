// 🌊 Ocean Optima – Admin Route Color Manager
import React, { useEffect, useState } from "react";
import axios from "axios";
import { motion, AnimatePresence } from "framer-motion";
import "./Dashboard.css";
import "../index.css";

const API_BASE = "http://localhost:5001";
const ADMIN_KEY = "oceanoptima2026";

export default function AdminRouteColors() {
  const [colors, setColors] = useState({
    optimal: "#9c27b0",
    shortest: "#ff9800",
    safest: "#4caf50",
  });
  const [toast, setToast] = useState(null);

  useEffect(() => {
    loadColors();
  }, []);

  const loadColors = async () => {
    try {
      const res = await axios.get(`${API_BASE}/admin/route-colors`, {
        headers: { "X-Admin-Key": ADMIN_KEY },
      });
      setColors(res.data);
    } catch (err) {
      console.error("Color load error:", err);
    }
  };

  const handleChange = (key, value) => {
    setColors({ ...colors, [key]: value });
  };

  const saveColors = async () => {
    try {
      await axios.post(`${API_BASE}/admin/route-colors`, colors, {
        headers: { "X-Admin-Key": ADMIN_KEY },
      });
      showToast("✅ Colors updated successfully");
    } catch (err) {
      console.error(err);
      showToast("❌ Save failed", "error");
    }
  };

  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 2500);
  };

  return (
    <div
      style={{
        background: "linear-gradient(to bottom, #001f3f, #003f7f)",
        minHeight: "100vh",
        color: "white",
        padding: "40px",
        textAlign: "center",
      }}
    >
      <h2>🎨 Route Color Manager</h2>
      <p style={{ opacity: 0.8 }}>Customize colors for different route types.</p>

      <div
        style={{
          display: "flex",
          justifyContent: "center",
          gap: "30px",
          marginTop: "40px",
          flexWrap: "wrap",
        }}
      >
        {Object.keys(colors).map((key) => (
          <motion.div
            key={key}
            whileHover={{ scale: 1.05 }}
            style={{
              background: "rgba(255,255,255,0.08)",
              padding: "25px",
              borderRadius: "12px",
              border: `2px solid ${colors[key]}`,
              width: "200px",
            }}
          >
            <h3 style={{ textTransform: "capitalize" }}>{key}</h3>
            <input
              type="color"
              value={colors[key]}
              onChange={(e) => handleChange(key, e.target.value)}
              style={{
                width: "80px",
                height: "40px",
                border: "none",
                cursor: "pointer",
                marginTop: "10px",
              }}
            />
            <p style={{ marginTop: "10px" }}>
              Current: <span style={{ color: colors[key] }}>{colors[key]}</span>
            </p>
          </motion.div>
        ))}
      </div>

      <button
        className="oo-btn primary"
        onClick={saveColors}
        style={{ marginTop: "40px" }}
      >
        💾 Save Colors
      </button>

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ y: 50, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 50, opacity: 0 }}
            className={`oo-toast ${toast.type}`}
          >
            {toast.msg}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}