const START_SECONDS = 8 * 60 * 60 + 30 * 60;
const END_MINUTE = 300;

function parseTime(value) {
  if (typeof value !== 'string') return null;
  const match = /^(\d{2}):(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  if (hours > 23 || minutes > 59 || seconds > 59) return null;
  return hours * 3600 + minutes * 60 + seconds;
}

export function compareAt(points, minute, depthMeters) {
  if (!Array.isArray(points) || points.length === 0) return null;
  if (typeof minute !== 'number' || !Number.isInteger(minute) || minute < 0 || minute > END_MINUTE) return null;
  if (typeof depthMeters !== 'number' || !Number.isFinite(depthMeters) || depthMeters < 0) return null;

  const parsed = [];
  let previous = -1;
  for (const point of points) {
    if (!Array.isArray(point) || point.length !== 2) return null;
    const seconds = parseTime(point[0]);
    const observedCm = point[1];
    if (seconds === null || seconds < START_SECONDS || seconds > START_SECONDS + END_MINUTE * 60) return null;
    if (seconds <= previous || typeof observedCm !== 'number' || !Number.isFinite(observedCm) || observedCm < 0) return null;
    parsed.push({ time: point[0], seconds, observedCm });
    previous = seconds;
  }

  const modelSeconds = START_SECONDS + minute * 60;
  let nearest = parsed[0];
  let distance = Math.abs(nearest.seconds - modelSeconds);
  for (let i = 1; i < parsed.length; i += 1) {
    const candidate = parsed[i];
    const candidateDistance = Math.abs(candidate.seconds - modelSeconds);
    if (candidateDistance < distance || (candidateDistance === distance && candidate.seconds < nearest.seconds)) {
      nearest = candidate;
      distance = candidateDistance;
    }
  }

  const modelCm = depthMeters * 100;
  return {
    time: nearest.time,
    observedCm: nearest.observedCm,
    modelCm,
    offsetSeconds: nearest.seconds - modelSeconds,
    exact: nearest.seconds === modelSeconds,
    scaleCm: Math.max(60, Math.ceil(Math.max(nearest.observedCm, modelCm) / 10) * 10),
  };
}
