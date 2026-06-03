import React, { useState, useEffect } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import "./SelectPorts.css";

const API_BASE = "http://localhost:5001";

export default function SelectPorts() {
  const navigate = useNavigate();
  const [ports, setPorts] = useState([]);
  const [startPort, setStartPort] = useState(null);
  const [endPort, setEndPort] = useState(null);
  const [searchStart, setSearchStart] = useState("");
  const [searchEnd, setSearchEnd] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [focusStart, setFocusStart] = useState(false);
  const [focusEnd,   setFocusEnd]   = useState(false);

  useEffect(() => {
    axios.get(`${API_BASE}/ports`)
      .then(res => { setPorts(res.data.ports || []); setLoading(false); })
      .catch(() => { setError("Failed to load ports."); setLoading(false); });
  }, []);

  const filteredStart = ports.filter(p =>
    p.name.toLowerCase().includes(searchStart.toLowerCase()) && p.name !== endPort?.name
  );
  const filteredEnd = ports.filter(p =>
    p.name.toLowerCase().includes(searchEnd.toLowerCase()) && p.name !== startPort?.name
  );

  const handleNext = () => {
    if (!startPort || !endPort) { setError("Please select both ports."); return; }
    navigate("/route-type", { state: { startPort, endPort } });
  };

  const selectStart = (port) => { setStartPort(port); setSearchStart(port.name); };
  const selectEnd   = (port) => { setEndPort(port);   setSearchEnd(port.name);   };

  return (
    <div className="sp-container">
      {/* Animated background */}
      <div className="sp-bg">
        <div className="sp-wave sp-wave1" />
        <div className="sp-wave sp-wave2" />
        <div className="sp-wave sp-wave3" />
      </div>

      <motion.div
        className="sp-card"
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      >
        {/* Header */}
        <div className="sp-header">
          <span className="sp-logo">⚓</span>
          <div>
            <h1 className="sp-title">Select Ports</h1>
            <p className="sp-sub">Choose your departure and destination</p>
          </div>
        </div>

        {loading ? (
          <div className="sp-loading">
            <div className="sp-spinner" />
            <p>Loading ports...</p>
          </div>
        ) : (
          <div className="sp-body">
            {/* Start Port */}
            <div className="sp-field">
              <label className="sp-label">
                <span className="sp-label-dot sp-dot-start" />
                Departure Port
              </label>
              <div className="sp-search-wrap">
                <span className="sp-search-icon">🔍</span>
                <input
                  className="sp-input"
                  placeholder="Search or browse ports..."
                  value={searchStart}
                  onChange={e => { setSearchStart(e.target.value); setStartPort(null); }}
                  onFocus={() => setFocusStart(true)}
                  onBlur={() => setTimeout(() => setFocusStart(false), 150)}
                />
                {startPort && <span className="sp-check">✓</span>}
              </div>
              <AnimatePresence>
                {focusStart && !startPort && filteredStart.length > 0 && (
                  <motion.ul
                    className="sp-dropdown"
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                  >
                    {filteredStart.slice(0, 8).map((p, i) => (
                      <li key={i} className="sp-dropdown-item" onClick={() => selectStart(p)}>
                        <span className="sp-port-icon">🏭</span>
                        <span>{p.name}</span>
                        <span className="sp-coords">{p.lat.toFixed(1)}°, {p.lon.toFixed(1)}°</span>
                      </li>
                    ))}
                  </motion.ul>
                )}
              </AnimatePresence>
              {startPort && (
                <div className="sp-selected-badge">
                  📍 {startPort.name} &nbsp;·&nbsp; {startPort.lat.toFixed(2)}°N, {startPort.lon.toFixed(2)}°E
                </div>
              )}
            </div>

            {/* Arrow connector */}
            <div className="sp-connector">
              <div className="sp-connector-line" />
              <span className="sp-connector-icon">↓</span>
              <div className="sp-connector-line" />
            </div>

            {/* End Port */}
            <div className="sp-field">
              <label className="sp-label">
                <span className="sp-label-dot sp-dot-end" />
                Destination Port
              </label>
              <div className="sp-search-wrap">
                <span className="sp-search-icon">🔍</span>
                <input
                  className="sp-input"
                  placeholder="Search or browse ports..."
                  value={searchEnd}
                  onChange={e => { setSearchEnd(e.target.value); setEndPort(null); }}
                  onFocus={() => setFocusEnd(true)}
                  onBlur={() => setTimeout(() => setFocusEnd(false), 150)}
                />
                {endPort && <span className="sp-check">✓</span>}
              </div>
              <AnimatePresence>
                {focusEnd && !endPort && filteredEnd.length > 0 && (
                  <motion.ul
                    className="sp-dropdown"
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                  >
                    {filteredEnd.slice(0, 8).map((p, i) => (
                      <li key={i} className="sp-dropdown-item" onClick={() => selectEnd(p)}>
                        <span className="sp-port-icon">🏭</span>
                        <span>{p.name}</span>
                        <span className="sp-coords">{p.lat.toFixed(1)}°, {p.lon.toFixed(1)}°</span>
                      </li>
                    ))}
                  </motion.ul>
                )}
              </AnimatePresence>
              {endPort && (
                <div className="sp-selected-badge">
                  📍 {endPort.name} &nbsp;·&nbsp; {endPort.lat.toFixed(2)}°N, {endPort.lon.toFixed(2)}°E
                </div>
              )}
            </div>

            {error && (
              <motion.p className="sp-error" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                ⚠ {error}
              </motion.p>
            )}

            <button
              className={`sp-btn ${startPort && endPort ? "ready" : ""}`}
              onClick={handleNext}
              disabled={!startPort || !endPort}
            >
              Choose Route Type →
            </button>
          </div>
        )}
      </motion.div>
    </div>
  );
}