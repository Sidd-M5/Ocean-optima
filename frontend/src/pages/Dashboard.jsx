// 🌊 Ocean Optima – Enhanced Dashboard
import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  MapContainer, TileLayer, Marker, Popup,
  Polyline, Rectangle, useMap, CircleMarker,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import axios from "axios";
import Papa from "papaparse";
import L from "leaflet";
import { motion, AnimatePresence } from "framer-motion";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis,
  Tooltip, Legend, CartesianGrid, RadarChart,
  PolarGrid, PolarAngleAxis, Radar,
} from "recharts";
import { useLocation, useNavigate } from "react-router-dom";
import "./Dashboard.css";
import FocusIndiaMask from "./components/FocusIndiaMask";

// ── Icons ──────────────────────────────────────────────────────────
const makeIcon = (color) => new L.DivIcon({
  className: "",
  html: `<div style="width:14px;height:14px;border-radius:50%;background:${color};border:3px solid white;box-shadow:0 0 10px ${color};"></div>`,
  iconSize: [14, 14], iconAnchor: [7, 7],
});

const makeCustomPortIcon = (imageUrl, fallbackColor) => {
  if (imageUrl) {
    return new L.Icon({
      iconUrl: imageUrl,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
      popupAnchor: [0, -18],
      className: "oo-port-icon",
    });
  }
  return makeIcon(fallbackColor);
};

const makeWpIcon = (risk) => {
  const color = risk >= 0.7 ? "#ef4444" : risk >= 0.4 ? "#f97316" : "#22c55e";
  return new L.DivIcon({
    className: "",
    html: `<div style="width:10px;height:10px;border-radius:50%;background:${color};border:2px solid white;box-shadow:0 0 6px ${color};"></div>`,
    iconSize: [10, 10], iconAnchor: [5, 5],
  });
};

function FlyToPorts({ start, end }) {
  const map = useMap();
  useEffect(() => {
    if (start && end) {
      try { map.fitBounds([[start.lat, start.lon], [end.lat, end.lon]], { padding: [140, 140] }); }
      catch { map.setView([(start.lat + end.lat) / 2, (start.lon + end.lon) / 2], 5); }
    } else if (start) { map.flyTo([start.lat, start.lon], 6); }
  }, [start, end, map]);
  return null;
}

const API_BASE  = "http://localhost:5001";
const GRID_STEP = 2;

const ROUTE_META = {
  optimal:  { color: "#a855f7", glow: "rgba(168,85,247,0.5)",  label: "AI Optimal", icon: "🧭" },
  shortest: { color: "#f97316", glow: "rgba(249,115,22,0.5)",  label: "Fastest",    icon: "⚡" },
  safest:   { color: "#22c55e", glow: "rgba(34,197,94,0.5)",   label: "Safest",     icon: "🛡️" },
};
const PRIORITY_LABEL = { balanced: "⚖ Balanced", time: "⚡ Fastest", safety: "🛡 Safest" };

// ── Panel tabs ──────────────────────────────────────────────────────
const PANEL_TABS = ["stats", "compare", "waypoints", "timeline"];

export default function MapDashboard() {
  const location = useLocation();
  const navigate = useNavigate();
  const navState = location.state || {};
  const initStart    = navState.startPort || null;
  const initEnd      = navState.endPort   || null;
  const initPriority = navState.priority  || "balanced";

  // ── Core state ─────────────────────────────────────────────────────
  const [ports, setPorts]             = useState([]);
  const [gridData, setGridData]       = useState([]);
  const [loadingGrid, setLoadingGrid] = useState(true);
  const [loadingRoutes, setLoadingRoutes] = useState(false);

  const [startPort, setStartPort]     = useState(initStart?.name || "");
  const [endPort, setEndPort]         = useState(initEnd?.name   || "");
  const [startCoord, setStartCoord]   = useState(initStart ? { lat: initStart.lat, lon: initStart.lon } : null);
  const [endCoord, setEndCoord]       = useState(initEnd   ? { lat: initEnd.lat,   lon: initEnd.lon   } : null);
  const [priority]                    = useState(initPriority);

  const [routes, setRoutes]           = useState([]);
  const [activeRoute, setActiveRoute] = useState(null);
  const [showPanel, setShowPanel]     = useState(false);
  const [panelTab, setPanelTab]       = useState("stats");

  const [showGrid, setShowGrid]       = useState(true);
  const [showWaypoints, setShowWaypoints] = useState(true);
  const [showWeather, setShowWeather] = useState(false);
  const [focusIndia, setFocusIndia]   = useState(false);
  const [theme, setTheme]             = useState("dark");

  const [portInfo, setPortInfo]       = useState(null); // for port info card
  const [toast, setToast]             = useState(null);
  const [iconMap, setIconMap]         = useState({});

  const didAutoCompute = useRef(false);

  // ── Data loading ───────────────────────────────────────────────────
  useEffect(() => {
    axios.get(`${API_BASE}/ports`).then(r => setPorts(r.data.ports || [])).catch(() => setPorts([]));
    axios.get(`${API_BASE}/admin/icons`, { headers: { "X-Admin-Key": "oceanoptima2026" } })
      .then(r => setIconMap(r.data.icons || {}))
      .catch(() => setIconMap({}));
  }, []);

  useEffect(() => {
    fetch("/data/ocean_grid_clean.csv").then(r => r.text()).then(text => {
      Papa.parse(text, {
        header: true, dynamicTyping: true,
        complete: r => { setGridData(r.data.filter(c => !isNaN(c.lat) && !isNaN(c.lon))); setLoadingGrid(false); },
      });
    }).catch(() => setLoadingGrid(false));
  }, []);

  useEffect(() => {
    if (ports.length && startPort) {
      const p = ports.find(pp => pp.name === startPort);
      if (p) setStartCoord({ lat: p.lat, lon: p.lon });
    }
  }, [startPort, ports]);

  useEffect(() => {
    if (ports.length && endPort) {
      const p = ports.find(pp => pp.name === endPort);
      if (p) setEndCoord({ lat: p.lat, lon: p.lon });
    }
  }, [endPort, ports]);

  useEffect(() => {
    if (!didAutoCompute.current && initStart && initEnd && ports.length) {
      didAutoCompute.current = true;
      computeRoutes(initStart.name, initEnd.name, initPriority);
    }
  }, [ports]); // eslint-disable-line

  // ── Toast helper ───────────────────────────────────────────────────
  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  // ── Port info fetch ────────────────────────────────────────────────
  const fetchPortInfo = async (name) => {
    try {
      const res = await axios.get(`${API_BASE}/ports/${encodeURIComponent(name)}`);
      setPortInfo(res.data);
    } catch { setPortInfo(null); }
  };

  // ── Efficiency helper ──────────────────────────────────────────────
  const computeEfficiency = async (distance_km) => {
    try {
      const res = await axios.post(`${API_BASE}/predict-efficiency`, {
        mean_speed_knots: 12.5, max_speed_knots: 18.3, std_speed_knots: 1.8,
        total_distance_km: distance_km, duration_hr: distance_km / 20,
      });
      return parseFloat(res.data.predicted_efficiency);
    } catch { return null; }
  };

  // ── Main compute ───────────────────────────────────────────────────
  const computeRoutes = async (sName, eName, prio) => {
    const sn = sName || startPort;
    const en = eName || endPort;
    const pr = prio  || priority;
    if (!sn || !en) return showToast("Select both ports first!", "error");

    setLoadingRoutes(true); setRoutes([]); setActiveRoute(null); setShowPanel(false);
    try {
      const res = await axios.post(`${API_BASE}/compute-comparative`, {
        start: { port: sn }, end: { port: en }, priority: pr,
      });
      const built = [];
      for (const label of ["optimal", "shortest", "safest"]) {
        const route = res.data.routes?.[label];
        if (!route?.path?.length) continue;
        const first = route.path[0];
        const flip  = Math.abs(first[0]) > 90 && Math.abs(first[1]) <= 90;
        let coords  = route.path.filter(p => Array.isArray(p) && p.length === 2)
          .map(p => flip ? { lat: p[1], lng: p[0] } : { lat: p[0], lng: p[1] });
        const sC = ports.find(p => p.name === sn);
        const eC = ports.find(p => p.name === en);
        if (sC) coords.unshift({ lat: sC.lat, lng: sC.lon });
        if (eC) coords.push({ lat: eC.lat, lng: eC.lon });
        const eff = await computeEfficiency(route.distance_km || 0);
        built.push({
          label, coords,
          analysis:    route.analysis    || {},
          distance:    route.distance_km || 0,
          travel_time: route.travel_time || {},
          fuel_usd:    route.fuel_usd    || 0,
          waypoints:   route.waypoints   || [],
          efficiency:  eff,
          ...ROUTE_META[label],
        });
      }
      setRoutes(built);
      if (built.length) { setActiveRoute("optimal"); setShowPanel(true); setPanelTab("stats"); }
    } catch (err) {
      console.error(err);
      showToast("Failed to compute routes. Check backend.", "error");
    } finally { setLoadingRoutes(false); }
  };

  // ── CSV Export ─────────────────────────────────────────────────────
  const exportCSV = async () => {
    const r = routes.find(r => r.label === activeRoute);
    if (!r) return;
    try {
      const res = await axios.post(`${API_BASE}/export/route-csv`, {
        label:       r.label,
        startPort,
        endPort,
        distance_km: r.distance,
        travel_time: r.travel_time,
        fuel_usd:    r.fuel_usd,
        waypoints:   r.waypoints,
      }, { responseType: "blob" });
      const url  = URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href  = url;
      link.download = `ocean_optima_${r.label}_route.csv`;
      link.click(); URL.revokeObjectURL(url);
      showToast("Route exported as CSV ✓");
    } catch { showToast("Export failed", "error"); }
  };

  const activeRouteData = routes.find(r => r.label === activeRoute);

  const mapURL = theme === "dark"
    ? "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
    : "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png";

  const weatherURL = "https://tile.openweathermap.org/map/wind_new/{z}/{x}/{y}.png?appid=demo";

  const chartData = routes.map(r => ({
    name: r.label,
    Risk:       +(r.analysis.avg_risk  || 0).toFixed(3),
    Wave:       +(r.analysis.avg_wave  || 0).toFixed(2),
    Wind:       +(r.analysis.avg_wind  || 0).toFixed(1),
    Efficiency: +(r.efficiency         || 0).toFixed(3),
  }));

  const radarData = activeRouteData ? [
    { metric: "Safety",    value: Math.max(0, 1 - (activeRouteData.analysis.avg_risk || 0)) * 100 },
    { metric: "Speed",     value: activeRouteData.label === "shortest" ? 90 : activeRouteData.label === "optimal" ? 70 : 50 },
    { metric: "Efficiency",value: Math.min(100, (activeRouteData.efficiency || 0) * 100) },
    { metric: "Calm Seas", value: Math.max(0, 1 - (activeRouteData.analysis.avg_wave || 0) / 5) * 100 },
    { metric: "Low Wind",  value: Math.max(0, 1 - (activeRouteData.analysis.avg_wind || 0) / 30) * 100 },
  ] : [];

  // ── Journey timeline segments ──────────────────────────────────────
  const buildTimeline = (r) => {
    if (!r?.waypoints?.length) return [];
    return r.waypoints.map((wp, i) => ({
      label:  i === 0 ? "Departure" : i === r.waypoints.length - 1 ? "Arrival" : `Leg ${i}`,
      risk:   wp.risk,
      wave:   wp.wave,
      wind:   wp.wind,
      color:  wp.risk >= 0.7 ? "#ef4444" : wp.risk >= 0.4 ? "#f97316" : "#22c55e",
      hazards: wp.hazards,
    }));
  };

  return (
    <div className={`oo-root ${theme}`}>

      {/* ── Topbar ── */}
      <div className="oo-topbar">
        <button className="oo-brand-btn" onClick={() => navigate("/select-ports")}>
          <span className="oo-brand-anchor">⚓</span>
          <span className="oo-brand-name">Ocean Optima</span>
        </button>
        <div className="oo-topbar-sep" />
        <select value={startPort} onChange={e => setStartPort(e.target.value)} className="oo-select">
          <option value="">⬆ Departure</option>
          {ports.map((p, i) => <option key={i} value={p.name}>{p.name}</option>)}
        </select>
        <span className="oo-arr">→</span>
        <select value={endPort} onChange={e => setEndPort(e.target.value)} className="oo-select">
          <option value="">⬇ Destination</option>
          {ports.map((p, i) => <option key={i} value={p.name}>{p.name}</option>)}
        </select>
        <button className="oo-btn-primary" onClick={() => computeRoutes()} disabled={loadingRoutes}>
          {loadingRoutes ? <><span className="oo-spin" />Computing…</> : "Compute Routes"}
        </button>
        <div className="oo-topbar-sep" />
        <button className={`oo-icon-btn ${showGrid ? "on" : ""}`}     onClick={() => setShowGrid(v => !v)}       title="Risk grid">🗺</button>
        <button className={`oo-icon-btn ${showWaypoints ? "on" : ""}`} onClick={() => setShowWaypoints(v => !v)} title="Waypoints">📍</button>
        <button className={`oo-icon-btn ${showWeather ? "on" : ""}`}  onClick={() => setShowWeather(v => !v)}    title="Wind layer">🌬</button>
        <button className={`oo-icon-btn ${focusIndia ? "on" : ""}`}   onClick={() => setFocusIndia(v => !v)}     title="Focus India">🇮🇳</button>
        <button className="oo-icon-btn" onClick={() => setTheme(t => t === "dark" ? "light" : "dark")}           title="Theme">
          {theme === "dark" ? "☀️" : "🌙"}
        </button>
        {routes.length > 0 && <>
          <button className={`oo-icon-btn ${showPanel ? "on" : ""}`} onClick={() => setShowPanel(v => !v)} title="Analysis panel">📊</button>
          <button className="oo-icon-btn" onClick={exportCSV} title="Export CSV">⬇</button>
        </>}
        <button className="oo-icon-btn" onClick={() => navigate("/route-type", {
          state: { startPort: ports.find(p => p.name === startPort), endPort: ports.find(p => p.name === endPort) }
        })} title="Change route type">🔄</button>
      </div>

      {/* ── Map ── */}
      <MapContainer center={[15, 80]} zoom={4} style={{ height: "100%", width: "100%" }} zoomControl={false}>
        <TileLayer url={mapURL} attribution="© CartoDB" />
        {showWeather && <TileLayer url={weatherURL} opacity={0.5} attribution="© OpenWeatherMap" />}
        <FlyToPorts start={startCoord} end={endCoord} />
        {focusIndia && <FocusIndiaMask enabled={focusIndia} />}

        {/* Risk grid */}
        {showGrid && !loadingGrid && gridData.map((c, i) => (
          <Rectangle key={i}
            bounds={[[c.lat, c.lon], [c.lat + GRID_STEP, c.lon + GRID_STEP]]}
            pathOptions={{ color: c.risk > 0.7 ? "#ef4444" : c.risk > 0.4 ? "#f97316" : "#22c55e", weight: 0.3, fillOpacity: 0.15 }}
          />
        ))}

        {/* Routes */}
        {routes.map(r => (
          <Polyline key={r.label} positions={r.coords}
            eventHandlers={{ click: () => { setActiveRoute(r.label); setShowPanel(true); } }}
            pathOptions={{
              color: r.color, weight: activeRoute === r.label ? 5 : 3,
              opacity: activeRoute === r.label ? 1 : 0.4,
              dashArray: r.label === "shortest" ? "8 6" : r.label === "safest" ? "12 5" : null,
            }}>
            <Popup className="oo-popup">
              <strong style={{ color: r.color }}>{r.icon} {r.label.toUpperCase()}</strong>
              <div className="oo-popup-rows">
                <span>📏</span><span>{Number(r.distance).toFixed(0)} km</span>
                <span>⏱</span><span>{r.travel_time?.days ?? "—"}d {r.travel_time?.hours ?? "—"}h</span>
                <span>⛽</span><span>${Number(r.fuel_usd).toFixed(0)} est.</span>
                <span>⚠️</span><span>Risk {Number(r.analysis.avg_risk ?? 0).toFixed(3)}</span>
                <span>🌊</span><span>{Number(r.analysis.avg_wave ?? 0).toFixed(2)} m</span>
                <span>💨</span><span>{Number(r.analysis.avg_wind ?? 0).toFixed(1)} kn</span>
              </div>
            </Popup>
          </Polyline>
        ))}

        {/* Waypoint markers */}
        {showWaypoints && activeRouteData?.waypoints?.map((wp, i) => (
          <Marker key={i} position={[wp.lat, wp.lon]} icon={makeWpIcon(wp.risk)}>
            <Popup className="oo-popup">
              <strong>Waypoint {i + 1}</strong>
              <div className="oo-popup-rows">
                <span>⚠️</span><span>Risk {wp.risk}</span>
                <span>🌊</span><span>{wp.wave} m wave</span>
                <span>💨</span><span>{wp.wind} kn wind</span>
                <span>📋</span><span>{wp.hazards?.join(", ")}</span>
              </div>
            </Popup>
          </Marker>
        ))}

        {/* Port markers */}
        {startCoord && (
          <Marker
            position={[startCoord.lat, startCoord.lon]}
            icon={makeCustomPortIcon(
              iconMap[startPort] ? `${API_BASE}/static/port_icons/${iconMap[startPort]}` : null,
              "#38bdf8"
            )}
            eventHandlers={{ click: () => fetchPortInfo(startPort) }}>
            <Popup className="oo-popup">
              <strong style={{ color: "#38bdf8" }}>🏭 {startPort}</strong><br />
              <small style={{ color: "#888" }}>Departure · click for details</small>
              {portInfo?.name === startPort && (
                <div className="oo-popup-rows" style={{ marginTop: 6 }}>
                  <span>⚠️</span><span>Risk {portInfo.conditions?.risk ?? "—"}</span>
                  <span>🌊</span><span>{portInfo.conditions?.wave ?? "—"} m</span>
                  <span>💨</span><span>{portInfo.conditions?.wind ?? "—"} kn</span>
                </div>
              )}
            </Popup>
          </Marker>
        )}
        {endCoord && (
          <Marker
            position={[endCoord.lat, endCoord.lon]}
            icon={makeCustomPortIcon(
              iconMap[endPort] ? `${API_BASE}/static/port_icons/${iconMap[endPort]}` : null,
              "#4ade80"
            )}
            eventHandlers={{ click: () => fetchPortInfo(endPort) }}>
            <Popup className="oo-popup">
              <strong style={{ color: "#4ade80" }}>🏭 {endPort}</strong><br />
              <small style={{ color: "#888" }}>Destination · click for details</small>
              {portInfo?.name === endPort && (
                <div className="oo-popup-rows" style={{ marginTop: 6 }}>
                  <span>⚠️</span><span>Risk {portInfo.conditions?.risk ?? "—"}</span>
                  <span>🌊</span><span>{portInfo.conditions?.wave ?? "—"} m</span>
                  <span>💨</span><span>{portInfo.conditions?.wind ?? "—"} kn</span>
                </div>
              )}
            </Popup>
          </Marker>
        )}
      </MapContainer>

      {/* ── Loading overlay ── */}
      <AnimatePresence>
        {loadingRoutes && (
          <motion.div className="oo-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="oo-overlay-inner">
              <motion.div className="oo-overlay-ship"
                animate={{ x: ["-25vw", "25vw"] }}
                transition={{ duration: 2.2, repeat: Infinity, repeatType: "reverse", ease: "easeInOut" }}>
                🚢
              </motion.div>
              <div className="oo-overlay-bar">
                <motion.div className="oo-overlay-bar-fill"
                  initial={{ width: "0%" }} animate={{ width: "92%" }}
                  transition={{ duration: 4, ease: "easeOut" }} />
              </div>
              <p className="oo-overlay-text">Plotting your voyage across the seas…</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Toast ── */}
      <AnimatePresence>
        {toast && (
          <motion.div className={`oo-toast ${toast.type}`}
            initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }}>
            {toast.msg}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Side Panel ── */}
      <AnimatePresence>
        {showPanel && routes.length > 0 && (
          <motion.aside className="oo-panel"
            initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 300, damping: 32 }}>

            {/* Panel header */}
            <div className="oo-panel-head">
              <div>
                <h2 className="oo-panel-title">Route Analysis</h2>
                <p className="oo-panel-sub">{startPort} → {endPort} · {PRIORITY_LABEL[priority]}</p>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <button className="oo-export-btn" onClick={exportCSV} title="Export CSV">⬇ CSV</button>
                <button className="oo-panel-close" onClick={() => setShowPanel(false)}>✕</button>
              </div>
            </div>

            {/* Route selector */}
            <div className="oo-panel-route-tabs">
              {routes.map(r => (
                <button key={r.label}
                  className={`oo-route-tab ${activeRoute === r.label ? "active" : ""}`}
                  style={{ "--tc": r.color }}
                  onClick={() => setActiveRoute(r.label)}>
                  <span>{r.icon}</span>
                  <span className="oo-route-tab-label">{r.label}</span>
                  <span className="oo-route-tab-dist">{Number(r.distance).toFixed(0)} km</span>
                </button>
              ))}
            </div>

            {activeRouteData && (
              <div className="oo-panel-content">

                {/* Quick stats row */}
                <div className="oo-quick-stats">
                  <div className="oo-qs-item">
                    <span className="oo-qs-icon">📏</span>
                    <span className="oo-qs-val">{Number(activeRouteData.distance).toFixed(0)}</span>
                    <span className="oo-qs-unit">km</span>
                  </div>
                  <div className="oo-qs-sep" />
                  <div className="oo-qs-item">
                    <span className="oo-qs-icon">⏱</span>
                    <span className="oo-qs-val">{activeRouteData.travel_time?.days ?? "—"}d {activeRouteData.travel_time?.hours ?? "—"}h</span>
                    <span className="oo-qs-unit">@ 12kn</span>
                  </div>
                  <div className="oo-qs-sep" />
                  <div className="oo-qs-item">
                    <span className="oo-qs-icon">⛽</span>
                    <span className="oo-qs-val">${Number(activeRouteData.fuel_usd).toFixed(0)}</span>
                    <span className="oo-qs-unit">est.</span>
                  </div>
                </div>

                {/* Metric cards */}
                <div className="oo-metrics">
                  {[
                    { label: "Risk",     value: Number(activeRouteData.analysis.avg_risk || 0).toFixed(3),   icon: "⚠️" },
                    { label: "Avg Wave", value: `${Number(activeRouteData.analysis.avg_wave || 0).toFixed(2)} m`, icon: "🌊" },
                    { label: "Avg Wind", value: `${Number(activeRouteData.analysis.avg_wind || 0).toFixed(1)} kn`, icon: "💨" },
                    { label: "Efficiency", value: activeRouteData.efficiency?.toFixed(3) ?? "—", icon: "⚡" },
                    { label: "Waypoints", value: activeRouteData.waypoints?.length ?? 0,         icon: "📍" },
                    { label: "Mode",      value: PRIORITY_LABEL[priority],                        icon: "🎯" },
                  ].map((m, i) => (
                    <motion.div key={i} className="oo-metric"
                      initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.04 }}>
                      <span className="oo-metric-icon">{m.icon}</span>
                      <span className="oo-metric-val">{m.value}</span>
                      <span className="oo-metric-lbl">{m.label}</span>
                    </motion.div>
                  ))}
                </div>

                {/* Panel sub-tabs */}
                <div className="oo-chart-tabs">
                  {PANEL_TABS.map(t => (
                    <button key={t} className={`oo-ctab ${panelTab === t ? "active" : ""}`}
                      onClick={() => setPanelTab(t)}>
                      {t === "stats" ? "Charts" : t === "compare" ? "Compare" : t === "waypoints" ? "Waypoints" : "Timeline"}
                    </button>
                  ))}
                </div>

                {/* ── Charts tab ── */}
                {panelTab === "stats" && (
                  <div className="oo-chart-section">
                    <p className="oo-chart-label">Comparison</p>
                    <div className="oo-chart">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData} margin={{ top: 4, right: 8, left: -22, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                          <XAxis dataKey="name" tick={{ fill: "#7dd3fc", fontSize: 10 }} />
                          <YAxis tick={{ fill: "#7dd3fc", fontSize: 10 }} />
                          <Tooltip contentStyle={{ background: "#061e38", border: "1px solid rgba(56,189,248,0.2)", borderRadius: 8, color: "#e0f2fe", fontSize: 11 }} />
                          <Legend wrapperStyle={{ color: "#7dd3fc", fontSize: 10 }} />
                          <Bar dataKey="Risk"       fill="#ef4444" radius={[3,3,0,0]} />
                          <Bar dataKey="Wave"       fill="#0ea5e9" radius={[3,3,0,0]} />
                          <Bar dataKey="Wind"       fill="#22c55e" radius={[3,3,0,0]} />
                          <Bar dataKey="Efficiency" fill="#f59e0b" radius={[3,3,0,0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <p className="oo-chart-label" style={{ marginTop: 12 }}>Route Score</p>
                    <div className="oo-chart">
                      <ResponsiveContainer width="100%" height="100%">
                        <RadarChart data={radarData} margin={{ top: 10, right: 24, left: 24, bottom: 10 }}>
                          <PolarGrid stroke="rgba(255,255,255,0.08)" />
                          <PolarAngleAxis dataKey="metric" tick={{ fill: "#7dd3fc", fontSize: 10 }} />
                          <Radar dataKey="value" stroke={activeRouteData.color} fill={activeRouteData.color} fillOpacity={0.22} strokeWidth={2} />
                        </RadarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}

                {/* ── Compare tab ── */}
                {panelTab === "compare" && (
                  <div className="oo-compare-table">
                    <table>
                      <thead>
                        <tr>
                          <th>Metric</th>
                          {routes.map(r => <th key={r.label} style={{ color: r.color }}>{r.icon} {r.label}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        {[
                          { label: "Distance", fmt: r => `${Number(r.distance).toFixed(0)} km` },
                          { label: "Est. Time", fmt: r => `${r.travel_time?.days ?? "—"}d ${r.travel_time?.hours ?? "—"}h` },
                          { label: "Fuel Cost", fmt: r => `$${Number(r.fuel_usd).toFixed(0)}` },
                          { label: "Risk", fmt: r => Number(r.analysis.avg_risk || 0).toFixed(3) },
                          { label: "Avg Wave", fmt: r => `${Number(r.analysis.avg_wave || 0).toFixed(2)} m` },
                          { label: "Avg Wind", fmt: r => `${Number(r.analysis.avg_wind || 0).toFixed(1)} kn` },
                          { label: "Efficiency", fmt: r => r.efficiency?.toFixed(3) ?? "—" },
                        ].map((row, i) => (
                          <tr key={i}>
                            <td className="oo-ct-label">{row.label}</td>
                            {routes.map(r => (
                              <td key={r.label} className={activeRoute === r.label ? "oo-ct-active" : ""}>{row.fmt(r)}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* ── Waypoints tab ── */}
                {panelTab === "waypoints" && (
                  <div className="oo-waypoints">
                    {activeRouteData.waypoints?.length ? activeRouteData.waypoints.map((wp, i) => (
                      <motion.div key={i} className="oo-wp-card"
                        initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: i * 0.06 }}>
                        <div className="oo-wp-header">
                          <span className="oo-wp-num">WP {i + 1}</span>
                          <span className="oo-wp-coords">{wp.lat}°, {wp.lon}°</span>
                          <span className="oo-wp-risk-dot" style={{
                            background: wp.risk >= 0.7 ? "#ef4444" : wp.risk >= 0.4 ? "#f97316" : "#22c55e"
                          }} />
                        </div>
                        <div className="oo-wp-metrics">
                          <span>⚠️ {wp.risk}</span>
                          <span>🌊 {wp.wave}m</span>
                          <span>💨 {wp.wind}kn</span>
                        </div>
                        <div className="oo-wp-hazards">
                          {wp.hazards?.map((h, j) => <span key={j} className="oo-wp-tag">{h}</span>)}
                        </div>
                      </motion.div>
                    )) : <p className="oo-empty">No waypoints available</p>}
                  </div>
                )}

                {/* ── Timeline tab ── */}
                {panelTab === "timeline" && (
                  <div className="oo-timeline">
                    <p className="oo-tl-title">Journey Timeline</p>
                    <div className="oo-tl-track">
                      {buildTimeline(activeRouteData).map((seg, i, arr) => (
                        <div key={i} className="oo-tl-seg" style={{ flex: 1 }}>
                          <div className="oo-tl-node" style={{ background: seg.color, boxShadow: `0 0 8px ${seg.color}` }} />
                          {i < arr.length - 1 && (
                            <div className="oo-tl-line" style={{ background: `linear-gradient(90deg, ${seg.color}, ${arr[i+1].color})` }} />
                          )}
                        </div>
                      ))}
                    </div>
                    <div className="oo-tl-cards">
                      {buildTimeline(activeRouteData).map((seg, i) => (
                        <motion.div key={i} className="oo-tl-card"
                          style={{ borderColor: seg.color }}
                          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: i * 0.08 }}>
                          <div className="oo-tl-card-label" style={{ color: seg.color }}>{seg.label}</div>
                          <div className="oo-tl-card-stats">
                            <span>⚠️ {seg.risk}</span>
                            <span>🌊 {seg.wave}m</span>
                            <span>💨 {seg.wind}kn</span>
                          </div>
                          <div className="oo-tl-card-hazards">
                            {seg.hazards?.map((h, j) => <span key={j} className="oo-wp-tag">{h}</span>)}
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  </div>
                )}

              </div>
            )}
          </motion.aside>
        )}
      </AnimatePresence>

      {/* ── Compact legend ── */}
      {routes.length > 0 && !showPanel && (
        <motion.div className="oo-legend"
          initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <p className="oo-legend-hd">Routes</p>
          {routes.map(r => (
            <div key={r.label} className={`oo-legend-row ${activeRoute === r.label ? "active" : ""}`}
              onClick={() => { setActiveRoute(r.label); setShowPanel(true); }}>
              <span className="oo-legend-dot" style={{ background: r.color, boxShadow: `0 0 7px ${r.glow}` }} />
              <div>
                <div className="oo-legend-name">{r.icon} {r.label}</div>
                <div className="oo-legend-km">{Number(r.distance).toFixed(0)} km · {r.travel_time?.days ?? "—"}d {r.travel_time?.hours ?? "—"}h</div>
              </div>
            </div>
          ))}
        </motion.div>
      )}
    </div>
  );
}