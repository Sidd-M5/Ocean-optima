// 🌏 FocusIndiaMask.jsx – darkens areas outside Indian subcontinent region
import { useMap } from "react-leaflet";
import L from "leaflet";
import { useEffect } from "react";

export default function FocusIndiaMask({ enabled }) {
  const map = useMap();

  useEffect(() => {
    let maskLayer = null;

    if (enabled) {
      // Define global and India bounds
      const indiaBounds = [[-20, 40], [35, 120]];
      const outerRing = [
        [-90, -180], [-90, 180], [90, 180], [90, -180], [-90, -180],
      ];
      const innerRing = [
        [indiaBounds[0][0], indiaBounds[0][1]],
        [indiaBounds[0][0], indiaBounds[1][1]],
        [indiaBounds[1][0], indiaBounds[1][1]],
        [indiaBounds[1][0], indiaBounds[0][1]],
        [indiaBounds[0][0], indiaBounds[0][1]],
      ];

      const mask = L.polygon([outerRing, innerRing], {
        color: "black",
        fillColor: "black",
        fillOpacity: 0.55,
        stroke: false,
        interactive: false,
      });

      mask.addTo(map);
      maskLayer = mask;
    }

    return () => {
      if (maskLayer) map.removeLayer(maskLayer);
    };
  }, [enabled, map]);

  return null;
}