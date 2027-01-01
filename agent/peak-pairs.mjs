const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/;

function validValue(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function seconds(time) {
  if (typeof time !== "string" || !TIME_PATTERN.test(time)) return null;
  const [hours, minutes, secs] = time.split(":").map(Number);
  return hours * 3600 + minutes * 60 + secs;
}

function peak(receipt) {
  if (!receipt || !Array.isArray(receipt.points) || receipt.points.length === 0) {
    return null;
  }

  let best = null;
  for (const point of receipt.points) {
    if (!Array.isArray(point) || point.length !== 2) return null;
    const [time, value] = point;
    const at = seconds(time);
    if (at === null || !validValue(value)) return null;
    if (
      best === null ||
      value > best.value ||
      (value === best.value && at < best.at)
    ) {
      best = { time, at, value };
    }
  }
  return best;
}

function comparison(receipt) {
  const sample = receipt?.comparison;
  if (!sample || typeof sample !== "object") return null;
  const at = seconds(sample.at);
  if (at === null || !validValue(sample.value)) return null;
  return { time: sample.at, at, value: sample.value };
}

export function peakPairs(street, bay) {
  if (!street || !bay) return [];

  const rows = [];
  const streetPeak = peak(street);
  const bayPeak = peak(bay);
  if (streetPeak && bayPeak) {
    rows.push({
      year: 2024,
      streetTime: streetPeak.time,
      bayTime: bayPeak.time,
      deltaSeconds: streetPeak.at - bayPeak.at,
      streetValue: streetPeak.value,
      bayValue: bayPeak.value,
    });
  }

  const streetComparison = comparison(street);
  const bayComparison = comparison(bay);
  if (streetComparison && bayComparison) {
    rows.push({
      year: 2023,
      streetTime: streetComparison.time,
      bayTime: bayComparison.time,
      deltaSeconds: streetComparison.at - bayComparison.at,
      streetValue: streetComparison.value,
      bayValue: bayComparison.value,
    });
  }

  return rows;
}
