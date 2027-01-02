// 每步一分钟。假设两小时洪峰期间蓄水池不放流，扣除渗透后的雨水在本步到达。
export function storageStep(input) {
  if (input === null || typeof input !== 'object') {
    throw new RangeError('Expected a storage step input object');
  }

  const { rain, soak, area, capacity, diversion, stored } = input;
  if (
    ![rain, soak, area, capacity, diversion, stored].every(
      (value) => Number.isFinite(value) && value >= 0
    ) ||
    soak > 100 ||
    diversion > 100 ||
    stored > capacity
  ) {
    throw new RangeError('Storage step inputs are out of range');
  }

  // 1 mm × 1 ha = 10 m³。先缩放较大的因子，避免中间乘积溢出。
  const runoffFactor = (100 - soak) / 600;
  const inflow = Math.max(rain, area) * runoffFactor * Math.min(rain, area);
  if (!Number.isFinite(inflow)) {
    throw new RangeError('Inflow exceeds the finite number range');
  }

  const attempted = inflow * (diversion / 100);
  const intercepted = Math.min(attempted, capacity - stored);
  const overflow = attempted - intercepted;
  const bypass = inflow - attempted;
  const outflow = overflow + bypass;
  if (!Number.isFinite(outflow)) {
    throw new RangeError('Outflow exceeds the finite number range');
  }

  return {
    inflow,
    intercepted,
    overflow,
    bypass,
    stored: Math.min(capacity, stored + intercepted),
    outflow,
  };
}
