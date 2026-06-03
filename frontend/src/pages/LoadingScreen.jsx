// 🌊 Ocean Optima - Loading Screen
import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import "./Loading.css";

const MESSAGES = [
  "Charting the course...",
  "Reading the tides...",
  "Navigating the seas...",
  "Plotting your voyage...",
];

export default function LoadingScreen() {
  const navigate = useNavigate();
  const [fadeOut, setFadeOut] = useState(false);
  const [msgIndex, setMsgIndex] = useState(0);

  useEffect(() => {
    // Cycle through messages
    const msgInterval = setInterval(() => {
      setMsgIndex((i) => (i + 1) % MESSAGES.length);
    }, 1000);

    // Navigate after animation
    const timer = setTimeout(() => {
      setFadeOut(true);
      setTimeout(() => navigate("/select-ports"), 800);
    }, 3800);

    return () => {
      clearInterval(msgInterval);
      clearTimeout(timer);
    };
  }, [navigate]);

  return (
    <AnimatePresence>
      {!fadeOut && (
        <motion.div
          className="ls-container"
          exit={{ opacity: 0 }}
          transition={{ duration: 0.8 }}
        >
          {/* Stars */}
          <div className="ls-stars" />

          {/* Logo */}
          <motion.div
            className="ls-logo"
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.8 }}
          >
            <span className="ls-anchor">⚓</span>
            <h1 className="ls-title">Ocean Optima</h1>
            <p className="ls-tagline">MARITIME ROUTE INTELLIGENCE</p>
          </motion.div>

          {/* Progress bar */}
          <motion.div
            className="ls-progress-wrap"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.6 }}
          >
            <div className="ls-progress-bar">
              <motion.div
                className="ls-progress-fill"
                initial={{ width: "0%" }}
                animate={{ width: "100%" }}
                transition={{ duration: 3.5, ease: "easeInOut" }}
              />
            </div>
          </motion.div>

          {/* Cycling message */}
          <AnimatePresence mode="wait">
            <motion.p
              key={msgIndex}
              className="ls-message"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.4 }}
            >
              {MESSAGES[msgIndex]}
            </motion.p>
          </AnimatePresence>

          {/* Ocean + ship scene */}
          <div className="ls-ocean-scene">
            {/* Ship sailing across */}
            <motion.div
              className="ls-ship"
              initial={{ x: "-15vw" }}
              animate={{ x: "110vw" }}
              transition={{ duration: 3.8, ease: "easeInOut" }}
            >
              🚢
            </motion.div>

            {/* Waves */}
            <div className="ls-waves">
              <div className="ls-wave ls-wave1" />
              <div className="ls-wave ls-wave2" />
              <div className="ls-wave ls-wave3" />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}