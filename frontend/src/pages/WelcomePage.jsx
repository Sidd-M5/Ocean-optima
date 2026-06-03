import React, { useEffect, useState } from "react";
import { motion, useAnimation, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import "./WelcomePage.css";

export default function WelcomePage() {
  const navigate = useNavigate();
  const [phase, setPhase] = useState("dark");
  const [beamAngle, setBeamAngle] = useState(135);
  const contentControls = useAnimation();

  useEffect(() => {
    const sequence = async () => {
      await new Promise((r) => setTimeout(r, 1200));
      setPhase("beam");
      await new Promise((r) => setTimeout(r, 600));
      setPhase("sweep");

      let angle = 135;
      const sweepInterval = setInterval(() => {
        angle -= 2.2;
        setBeamAngle(angle);
        if (angle <= 45) clearInterval(sweepInterval);
      }, 30);

      await new Promise((r) => setTimeout(r, 1600));
      setPhase("reveal");
      await contentControls.start("visible");
    };
    sequence();
  }, [contentControls]);

  const stagger = {
    hidden: {},
    visible: { transition: { staggerChildren: 0.18 } },
  };

  const fadeUp = {
    hidden: { opacity: 0, y: 30 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.7, ease: "easeOut" } },
  };

  return (
    <div className={`wlc-root phase-${phase}`}>
      {/* Stars */}
      <div className="wlc-stars">
        {Array.from({ length: 80 }).map((_, i) => (
          <span
            key={i}
            className="wlc-star"
            style={{
              left: `${(i * 73 + 11) % 100}%`,
              top: `${(i * 47 + 7) % 70}%`,
              animationDelay: `${(i * 0.11) % 4}s`,
              width: `${(i % 3) + 1}px`,
              height: `${(i % 3) + 1}px`,
            }}
          />
        ))}
      </div>

      {/* Ambient glow */}
      <div className="wlc-ambient" />

      {/* Lighthouse */}
      <div className="wlc-lighthouse-wrap">
        {(phase === "beam" || phase === "sweep" || phase === "reveal") && (
          <div className="wlc-beam" style={{ "--beam-angle": `${beamAngle}deg` }} />
        )}
        <div className="wlc-tower">
          <div className={`wlc-lamp-room ${phase !== "dark" ? "lit" : ""}`}>
            <div className="wlc-lamp-glass" />
            <div className="wlc-lamp-core" />
            <div className="wlc-lamp-glow" />
          </div>
          <div className="wlc-balcony" />
          <div className="wlc-tower-body">
            {[0,1,2,3].map(i => <div key={i} className="wlc-stripe" />)}
          </div>
          <div className="wlc-base" />
        </div>
      </div>

      {/* Ocean */}
      <div className="wlc-ocean">
        <svg className="wlc-wave wlc-wave-1" viewBox="0 0 1440 120" preserveAspectRatio="none">
          <path d="M0,60 C240,100 480,20 720,60 C960,100 1200,20 1440,60 L1440,120 L0,120 Z" />
        </svg>
        <svg className="wlc-wave wlc-wave-2" viewBox="0 0 1440 120" preserveAspectRatio="none">
          <path d="M0,40 C200,90 400,10 720,50 C1040,90 1240,10 1440,50 L1440,120 L0,120 Z" />
        </svg>
        <svg className="wlc-wave wlc-wave-3" viewBox="0 0 1440 120" preserveAspectRatio="none">
          <path d="M0,70 C180,110 360,30 720,65 C1080,100 1260,25 1440,70 L1440,120 L0,120 Z" />
        </svg>
        <motion.div
          className="wlc-ship"
          animate={{ x: ["-8vw", "110vw"] }}
          transition={{ duration: 24, repeat: Infinity, ease: "linear", delay: 3 }}
        >🚢</motion.div>
      </div>

      {/* Main Content */}
      <AnimatePresence>
        {phase === "reveal" && (
          <motion.div className="wlc-content" variants={stagger} initial="hidden" animate="visible">
            <motion.div variants={fadeUp} className="wlc-badge">⚓ Smart Maritime Routing</motion.div>
            <motion.h1 variants={fadeUp} className="wlc-title">
              Ocean<span className="wlc-accent">Optima</span>
            </motion.h1>
            <motion.p variants={fadeUp} className="wlc-tagline">
              "Make in India — Sail for the Future"
            </motion.p>
            <motion.p variants={fadeUp} className="wlc-subtext">
              AI-powered A* routing across the Indian Ocean Region.<br />Navigate smarter. Arrive safer.
            </motion.p>
            <motion.div variants={fadeUp} className="wlc-buttons">
              <button className="wlc-btn wlc-btn-primary" onClick={() => navigate("/login")}>
                <span>Get Started</span>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M5 12h14M12 5l7 7-7 7" />
                </svg>
              </button>
              <button className="wlc-btn wlc-btn-secondary" onClick={() => navigate("/admin")}>
                🔐 Admin Panel
              </button>
            </motion.div>
            <motion.div variants={fadeUp} className="wlc-stats">
              {[{value:"50+",label:"Ports"},{value:"3",label:"Route Types"},{value:"AI",label:"Powered"}].map(s=>(
                <div key={s.label} className="wlc-stat">
                  <span className="wlc-stat-value">{s.value}</span>
                  <span className="wlc-stat-label">{s.label}</span>
                </div>
              ))}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Loading hint */}
      {phase !== "reveal" && (
        <motion.p
          className="wlc-loading-hint"
          animate={{ opacity: [0.3, 0.9, 0.3] }}
          transition={{ repeat: Infinity, duration: 1.8 }}
        >
          {phase === "dark" ? "Scanning the horizon…" : "Lighting the way…"}
        </motion.p>
      )}
    </div>
  );
}