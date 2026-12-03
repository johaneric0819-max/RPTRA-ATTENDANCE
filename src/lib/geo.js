const EARTH_RADIUS_METERS = 6371000;

function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Calculates distance between two WGS84 coordinates in meters using Haversine formula.
 */
export function haversineDistanceMeters(lat1, lng1, lat2, lng2) {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c * 100) / 100;
}

/**
 * Validates raw GPS payload structure & plausibility.
 */
export function validateCoordinates({ latitude, longitude, accuracy }) {
  const lat = Number(latitude);
  const lng = Number(longitude);
  const acc = Number(accuracy);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { valid: false, reason: "Koordinat GPS tidak valid atau kosong." };
  }
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return { valid: false, reason: "Koordinat GPS di luar rentang geografis." };
  }
  if (Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001) {
    return { valid: false, reason: "Koordinat GPS bernilai nol (0,0) tidak wajar." };
  }
  if (!Number.isFinite(acc) || acc < 0) {
    return { valid: false, reason: "Nilai akurasi GPS tidak valid." };
  }

  return { valid: true, latitude: lat, longitude: lng, accuracy: acc };
}

/**
 * Evaluates heuristic indicators of location spoofing / anomalies.
 * Browser geolocation cannot guarantee 100% immunity against Fake GPS,
 * so suspicious signals are flagged for admin review & audit logs.
 */
export function detectSuspiciousLocation({
  latitude,
  longitude,
  accuracy,
  previousPunch = null,
  currentTimestamp = new Date(),
  maxSpeedKmh = 120,
}) {
  const reasons = [];

  if (accuracy === 0) {
    reasons.push("Akurasi GPS tepat 0 meter (indikasi nilai tiruan/mock).");
  }

  // Check if coordinates are suspiciously coarse/rounded (e.g. exact multiples of 0.001)
  const latDecimals = String(latitude).split(".")[1]?.length || 0;
  const lngDecimals = String(longitude).split(".")[1]?.length || 0;
  if (latDecimals <= 2 || lngDecimals <= 2) {
    reasons.push("Presisi koordinat GPS terlalu rendah/terpotong tidak wajar.");
  }

  if (previousPunch && previousPunch.punchedAt) {
    const prevLat = Number(previousPunch.latitude);
    const prevLng = Number(previousPunch.longitude);
    const deltaSeconds = Math.max(
      1,
      (new Date(currentTimestamp).getTime() -
        new Date(previousPunch.punchedAt).getTime()) /
        1000
    );

    // Exact identical 6-decimal coordinate match across punches is unnatural for real GPS
    if (
      Math.abs(latitude - prevLat) < 1e-7 &&
      Math.abs(longitude - prevLng) < 1e-7 &&
      deltaSeconds > 60
    ) {
      reasons.push(
        "Koordinat GPS identik persis hingga 7 desimal dengan absensi sebelumnya."
      );
    }

    // Impossible travel speed check
    const distMeters = haversineDistanceMeters(prevLat, prevLng, latitude, longitude);
    const speedKmh = (distMeters / 1000) / (deltaSeconds / 3600);
    if (distMeters > 1000 && speedKmh > maxSpeedKmh) {
      reasons.push(
        `Perpindahan lokasi tidak wajar (${Math.round(distMeters)}m dalam ${Math.round(deltaSeconds)} detik, ~${Math.round(speedKmh)} km/jam).`
      );
    }
  }

  return {
    isSuspicious: reasons.length > 0,
    reasons,
  };
}
