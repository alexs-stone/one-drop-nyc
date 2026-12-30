// Plain JS motion integrator in metres, +x right, +y toward house, z up.
// export function walker() returns { step(dt,depth,axis), reset() }, dt seconds (0 OK), depth metres.
// axis=null auto, else -1 or 1 full manual direction (0 stop). returns {x,y,yaw,pace,distance,sign}
// x horizontal midpoint for a pair of actors, y slight lateral offset near zero, yaw radians, pace 0..1,
// distance cumulative walked metres, sign in [-1,1] is cosine of yaw. deterministic, no imports.
export function walker() {
  const limitX = 9.3;
  const limitY = 0.11;
  let x = 0;
  let y = 0;
  let yaw = 0;
  let distance = 0;
  let direction = 1;
  let manual = false;
  let stopped = false;
  let turning = 0;
  let turnFrom = 0,turnDuration=1.1;
  let segment = 0;
  let segmentLeft = 2.7;
  let segmentSlope = 0.018;

  // Fixed, irregular segment lengths/slopes make each pass vary without jitter.
  const lengths = [2.7, 3.2, 2.4, 3.5, 2.9, 2.2, 3.3, 2.6];
  const slopes = [0.018, -0.026, 0.012, -0.019, 0.024, -0.014, -0.021, 0.016];
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function beginTurn(duration=1.1) {
    turnDuration=duration;turning = duration;
    turnFrom = yaw;
    direction *= -1;
    segment = (segment + 1) % lengths.length;
    segmentLeft = lengths[segment];
    segmentSlope = slopes[segment] * direction;
  }

  function reset() {
    x = 0; y = 0; yaw = 0; distance = 0;
    direction = 1; manual = false; stopped = false; turning = 0;
    segment = 0; segmentLeft = lengths[0]; segmentSlope = slopes[0];
  }

  function step(dt, depth, axis) {
    dt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
    depth = Math.max(0, Number.isFinite(depth) ? depth : 0);
    if (axis === -1 || axis === 1) {
      if (axis !== direction) beginTurn(.42);
      manual = true; stopped = false; direction = axis;
    } else if (axis === 0) {
      manual = true; stopped = true;
    } else {
      manual = false; stopped = false;
    }

    // Depth smoothly reduces speed from about 1.0 m/s to 0.55 m/s.
    const water = clamp(depth / 0.8, 0, 1);
    let speed = 1 - 0.45 * water;
    if (turning > 0) speed = 0;
    const edgeRoom = direction > 0 ? limitX - x : x + limitX;
    if (!manual && turning <= 0 && edgeRoom < 0.9) {
      speed *= clamp(edgeRoom / 0.9, .36, 1);
    }
    const pace = stopped || edgeRoom<.00001 ? 0 : speed;
    const travel = stopped ? 0 : pace * dt;

    if (turning > 0) {
      const old = turning;
      turning = Math.max(0, turning - dt);
      const t = 1 - turning / turnDuration;
      const smooth = t * t * (3 - 2 * t);
      // Interpolate through the shortest half turn, keeping the orientation continuous.
      yaw = turnFrom + ((direction > 0 ? 0 : Math.PI)-turnFrom) * smooth;
      if (old > 0 && turning === 0) yaw = direction > 0 ? 0 : Math.PI;
    } else if (!stopped) {
      yaw = direction > 0 ? 0 : Math.PI;
      const dx = Math.min(travel, Math.max(0, edgeRoom));
      x += direction * dx;
      distance += dx;
      if (manual) {
        y = clamp(y + direction * 0.006 * dt, -limitY, limitY);
      } else {
        const used = Math.min(travel, segmentLeft);
        y = clamp(y + segmentSlope * used, -limitY, limitY);
        segmentLeft -= used;
        if (segmentLeft <= 1e-9) {
          segment = (segment + 1) % lengths.length;
          segmentLeft = lengths[segment];
          segmentSlope = slopes[segment] * direction;
        }
        if (dx >= edgeRoom - 1e-9 && edgeRoom <= travel + 1e-9) beginTurn();
      }
    }
    return { x, y, yaw, pace, distance, sign: Math.cos(yaw) };
  }

  return { step, reset };
}
