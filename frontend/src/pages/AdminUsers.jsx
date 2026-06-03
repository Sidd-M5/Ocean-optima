// 🌊 Ocean Optima – Admin User Management
import React, { useState, useEffect } from "react";
import axios from "axios";
import { motion, AnimatePresence } from "framer-motion";
import "./Dashboard.css";
import "../index.css";

const API_BASE = "http://localhost:5001";
const ADMIN_KEY = "oceanoptima2026";

export default function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState({ name: "", email: "", role: "user" });
  const [toast, setToast] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    try {
      const res = await axios.get(`${API_BASE}/admin/users`, {
        headers: { "X-Admin-Key": ADMIN_KEY },
      });
      setUsers(res.data.users || []);
    } catch (err) {
      console.error("User load error:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name || !form.email) return showToast("Enter all fields", "error");
    try {
      await axios.post(`${API_BASE}/admin/users`, form, {
        headers: { "X-Admin-Key": ADMIN_KEY },
      });
      showToast("✅ User added");
      setForm({ name: "", email: "", role: "user" });
      fetchUsers();
    } catch (err) {
      console.error(err);
      showToast("❌ Failed to add", "error");
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this user?")) return;
    try {
      await axios.delete(`${API_BASE}/admin/users/${id}`, {
        headers: { "X-Admin-Key": ADMIN_KEY },
      });
      showToast("🗑️ Deleted");
      fetchUsers();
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
      style={{
        background: "linear-gradient(to bottom, #001f3f, #003f7f)",
        minHeight: "100vh",
        color: "white",
        padding: "40px",
      }}
    >
      <h2>👥 User Management</h2>
      <p style={{ opacity: 0.8 }}>Add and manage users with roles.</p>

      <form onSubmit={handleSubmit} style={{ marginTop: 30 }}>
        <input
          type="text"
          placeholder="Name"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className="oo-input"
          style={{ marginRight: 10 }}
        />
        <input
          type="email"
          placeholder="Email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          className="oo-input"
          style={{ marginRight: 10 }}
        />
        <select
          value={form.role}
          onChange={(e) => setForm({ ...form, role: e.target.value })}
          className="oo-select"
        >
          <option value="user">User</option>
          <option value="admin">Admin</option>
        </select>
        <button className="oo-btn primary" type="submit">
          ➕ Add
        </button>
      </form>

      <div style={{ marginTop: 40 }}>
        <h3>📋 Existing Users</h3>
        {loading ? (
          <p>Loading…</p>
        ) : users.length === 0 ? (
          <p>No users yet.</p>
        ) : (
          <table
            style={{
              width: "100%",
              marginTop: 20,
              borderCollapse: "collapse",
              background: "rgba(255,255,255,0.05)",
              borderRadius: 8,
            }}
          >
            <thead>
              <tr style={{ background: "rgba(255,255,255,0.1)" }}>
                <th style={{ padding: "10px" }}>ID</th>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td style={{ padding: "10px" }}>{u.id}</td>
                  <td>{u.name}</td>
                  <td>{u.email}</td>
                  <td>{u.role}</td>
                  <td>
                    <button
                      className="oo-btn danger"
                      onClick={() => handleDelete(u.id)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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