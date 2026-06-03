// 🌊 Ocean Optima - Admin Port Icons Manager
import React, { useEffect, useState } from "react";
import axios from "axios";
import { motion, AnimatePresence } from "framer-motion";
import "./Dashboard.css";
import "../index.css";

const API_BASE = "http://localhost:5001";
const ADMIN_KEY = "oceanoptima2026";

export default function AdminPortIcons() {
  const [icons, setIcons] = useState({});
  const [ports, setPorts] = useState([]);
  const [file, setFile] = useState(null);
  const [port, setPort] = useState("");
  const [toast, setToast] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchIcons();
    fetchPorts();
  }, []);

  const fetchIcons = async () => {
    try {
      const res = await axios.get(`${API_BASE}/admin/icons`, {
        headers: { "X-Admin-Key": ADMIN_KEY },
      });
      setIcons(res.data.icons || {});
    } catch (err) {
      console.error("Icon load error:", err);
    } finally {
      setLoading(false);
    }
  };

  const fetchPorts = async () => {
    try {
      const res = await axios.get(`${API_BASE}/admin/ports`, {
        headers: { "X-Admin-Key": ADMIN_KEY },
      });
      setPorts(res.data.ports || []);
    } catch (err) {
      console.error("Port load error:", err);
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file || !port) return showToast("Select port & file", "error");
    const formData = new FormData();
    formData.append("file", file);
    formData.append("port", port);

    try {
      await axios.post(`${API_BASE}/admin/icons`, formData, {
        headers: {
          "X-Admin-Key": ADMIN_KEY,
          "Content-Type": "multipart/form-data",
        },
      });
      showToast("✅ Icon uploaded");
      setFile(null);
      setPort("");
      fetchIcons();
    } catch (err) {
      console.error(err);
      showToast("❌ Upload failed", "error");
    }
  };

  const handleDelete = async (portName) => {
    if (!window.confirm(`Delete icon for ${portName}?`)) return;
    try {
      await axios.delete(`${API_BASE}/admin/icons/${portName}`, {
        headers: { "X-Admin-Key": ADMIN_KEY },
      });
      showToast("🗑️ Icon removed");
      fetchIcons();
    } catch (err) {
      console.error(err);
      showToast("❌ Delete failed", "error");
    }
  };

  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 2500);
  };

  return (
    <div
      className="oo-root"
      style={{
        background: "linear-gradient(to bottom, #001f3f, #003f7f)",
        minHeight: "100vh",
        color: "white",
        padding: "40px",
      }}
    >
      <h2>🗺️ Port Icon Manager</h2>
      <p style={{ opacity: 0.8 }}>Upload custom icons and assign them to ports.</p>

      <form onSubmit={handleUpload} style={{ marginTop: 20 }}>
        <select
          value={port}
          onChange={(e) => setPort(e.target.value)}
          className="oo-select"
        >
          <option value="">Select Port</option>
          {ports.map((p, i) => (
            <option key={i} value={p.name}>
              {p.name}
            </option>
          ))}
        </select>
        <input
          type="file"
          accept="image/*"
          onChange={(e) => setFile(e.target.files[0])}
          style={{ margin: "10px" }}
        />
        <button className="oo-btn primary" type="submit">
          Upload
        </button>
      </form>

      <div style={{ marginTop: "40px" }}>
        <h3>📦 Existing Port Icons</h3>
        {loading ? (
          <p>Loading...</p>
        ) : Object.keys(icons).length === 0 ? (
          <p>No icons uploaded yet.</p>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
              gap: "20px",
              marginTop: "20px",
            }}
          >
            {Object.entries(icons).map(([portName, filename]) => (
              <motion.div
                key={portName}
                whileHover={{ scale: 1.05 }}
                className="oo-card"
                style={{
                  background: "rgba(255,255,255,0.05)",
                  border: "1px solid #004d80",
                  borderRadius: "10px",
                  padding: "10px",
                }}
              >
                <img
                  src={`${API_BASE}/static/port_icons/${filename}`}
                  alt={portName}
                  style={{
                    width: "100%",
                    height: "100px",
                    objectFit: "contain",
                    borderRadius: "8px",
                  }}
                />
                <p style={{ marginTop: "8px" }}>{portName}</p>
                <button
                  className="oo-btn danger"
                  onClick={() => handleDelete(portName)}
                >
                  Delete
                </button>
              </motion.div>
            ))}
          </div>
        )}
      </div>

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