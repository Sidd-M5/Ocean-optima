// 🌊 Ocean Optima - Admin Ports Management Page
import React, { useEffect, useState } from "react";
import axios from "axios";
import { motion, AnimatePresence } from "framer-motion";
import "./Dashboard.css"; // reuse global theme
import "../index.css";

const API_BASE = "http://localhost:5001";
const ADMIN_KEY = "oceanoptima2026";

export default function AdminPortsManager() {
  const [ports, setPorts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingPort, setEditingPort] = useState(null);
  const [form, setForm] = useState({ name: "", lat: "", lon: "" });
  const [toast, setToast] = useState(null);

  // ✅ Fetch all ports
  const fetchPorts = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API_BASE}/admin/ports`, {
        headers: { "X-Admin-Key": ADMIN_KEY },
      });
      setPorts(res.data.ports || []);
    } catch (err) {
      console.error("Failed to fetch ports:", err);
      showToast("❌ Failed to load ports", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPorts();
  }, []);

  // ✅ Handle Add or Update
  const handleSubmit = async (e) => {
    e.preventDefault();
    const { name, lat, lon } = form;
    if (!name || !lat || !lon) return showToast("⚠️ All fields are required");

    try {
      if (editingPort) {
        await axios.put(`${API_BASE}/admin/ports/${editingPort}`, form, {
          headers: { "X-Admin-Key": ADMIN_KEY },
        });
        showToast("✅ Port updated successfully");
      } else {
        await axios.post(`${API_BASE}/admin/ports`, form, {
          headers: { "X-Admin-Key": ADMIN_KEY },
        });
        showToast("✅ Port added successfully");
      }
      setShowModal(false);
      setEditingPort(null);
      setForm({ name: "", lat: "", lon: "" });
      fetchPorts();
    } catch (err) {
      console.error("Port save error:", err);
      showToast("❌ Failed to save port", "error");
    }
  };

  // ✅ Delete port
  const handleDelete = async (name) => {
    if (!window.confirm(`Delete port "${name}"?`)) return;
    try {
      await axios.delete(`${API_BASE}/admin/ports/${name}`, {
        headers: { "X-Admin-Key": ADMIN_KEY },
      });
      showToast("🗑️ Port deleted");
      fetchPorts();
    } catch (err) {
      console.error("Delete error:", err);
      showToast("❌ Failed to delete", "error");
    }
  };

  // Toast helper
  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 2500);
  };

  // Modal open/close
  const openAddModal = () => {
    setForm({ name: "", lat: "", lon: "" });
    setEditingPort(null);
    setShowModal(true);
  };

  const openEditModal = (p) => {
    setForm({ name: p.name, lat: p.lat, lon: p.lon });
    setEditingPort(p.name);
    setShowModal(true);
  };

  return (
    <div className="oo-root" style={{ background: "#001f3f", color: "white", minHeight: "100vh" }}>
      <div style={{ textAlign: "center", padding: "20px" }}>
        <h2>⚓ Admin Ports Manager</h2>
        <p style={{ opacity: 0.8 }}>Manage port data for Ocean Optima backend</p>
        <button className="oo-btn primary" onClick={openAddModal}>
          ➕ Add Port
        </button>
      </div>

      {/* Ports Table */}
      <div style={{ width: "90%", margin: "20px auto" }}>
        {loading ? (
          <p>Loading ports...</p>
        ) : ports.length === 0 ? (
          <p>No ports found.</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "#003366" }}>
                <th style={thStyle}>Name</th>
                <th style={thStyle}>Latitude</th>
                <th style={thStyle}>Longitude</th>
                <th style={thStyle}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {ports.map((p, i) => (
                <tr key={i} style={{ background: i % 2 ? "#002244" : "#003366" }}>
                  <td style={tdStyle}>{p.name}</td>
                  <td style={tdStyle}>{p.lat.toFixed(4)}</td>
                  <td style={tdStyle}>{p.lon.toFixed(4)}</td>
                  <td style={tdStyle}>
                    <button className="oo-btn" onClick={() => openEditModal(p)}>
                      ✏️ Edit
                    </button>{" "}
                    <button className="oo-btn danger" onClick={() => handleDelete(p.name)}>
                      🗑️ Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal for Add/Edit */}
      <AnimatePresence>
        {showModal && (
          <motion.div
            className="oo-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowModal(false)}
          >
            <motion.div
              className="oo-modal"
              onClick={(e) => e.stopPropagation()}
              initial={{ y: 50, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 50, opacity: 0 }}
            >
              <h3>{editingPort ? "Edit Port" : "Add New Port"}</h3>
              <form onSubmit={handleSubmit}>
                <input
                  className="oo-input"
                  type="text"
                  placeholder="Port Name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  disabled={!!editingPort}
                />
                <input
                  className="oo-input"
                  type="number"
                  placeholder="Latitude"
                  value={form.lat}
                  onChange={(e) => setForm({ ...form, lat: e.target.value })}
                />
                <input
                  className="oo-input"
                  type="number"
                  placeholder="Longitude"
                  value={form.lon}
                  onChange={(e) => setForm({ ...form, lon: e.target.value })}
                />
                <div style={{ textAlign: "right", marginTop: "10px" }}>
                  <button className="oo-btn primary" type="submit">
                    💾 Save
                  </button>
                  <button
                    className="oo-btn"
                    type="button"
                    onClick={() => setShowModal(false)}
                    style={{ marginLeft: "8px" }}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast Message */}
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

const thStyle = {
  padding: "10px",
  textAlign: "left",
  borderBottom: "2px solid #005599",
};

const tdStyle = {
  padding: "10px",
  borderBottom: "1px solid #004477",
};