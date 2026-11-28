// Thin-lens ray tracing for the B1938+666 playground.
// Angles are in units of the main galaxy's Einstein radius (theta_E = 1).
// For each pixel in the image (what the telescope sees) we bend the ray back to
// the source plane (where the radio galaxy really is) and read its brightness there.

export const SYSTEM = {
  thetaE_mas: 450,   // Einstein radius of B1938+666, about 0.45 arcsec
  massE: 8e10,       // Suns inside theta_E (order of magnitude, for scaling only)
  pcPerMas: 7.96,    // parsecs per milliarcsecond at z = 0.881 (angular-diameter distance 1,642 Mpc, Planck-like cosmology)
};

// A clump of mass M bends light like a lens of its own; its Einstein radius
// grows with the square root of its mass.
export function clumpEinsteinRadius(massSun, massE = SYSTEM.massE) {
  return Math.sqrt(massSun / massE);
}

export function parsecsToUnits(pc) {
  return pc / SYSTEM.pcPerMas / SYSTEM.thetaE_mas;
}

// Main galaxy: singular isothermal sphere plus a little external shear,
// which is enough to turn a ring into the arcs seen in B1938+666.
export function deflectMain(x, y, shear) {
  const r = Math.hypot(x, y) || 1e-9;
  return [x / r + shear[0] * x + shear[1] * y, y / r + shear[1] * x - shear[0] * y];
}

// The dark clump. Three shapes with the same total mass:
//   point    - everything at one spot (a black hole)
//   measured - a quarter in an unresolved core, the rest in a flat disk with a
//              sharp edge (the shape described by Vegetti et al. 2026)
//   spread   - a soft, extended lump (closer to what cold dark matter predicts)
export function deflectClump(x, y, c) {
  const dx = x - c.x;
  const dy = y - c.y;
  const r2 = dx * dx + dy * dy + 1e-12;
  const b2 = c.b * c.b;
  let k;
  if (c.shape === 'point') {
    k = b2 / r2;
  } else if (c.shape === 'measured') {
    const R2 = c.R * c.R;
    const disk = r2 < R2 ? 1 / R2 : 1 / r2; // uniform disk: inside, deflection grows with r
    k = b2 * (0.25 / r2 + 0.75 * disk);
  } else {
    const a2 = c.a * c.a; // Plummer profile
    k = b2 / (r2 + a2);
  }
  return [k * dx, k * dy];
}

// Source: a compact symmetric object, i.e. two radio lobes either side of a core.
export function sourceBrightness(bx, by, s) {
  const ca = Math.cos(s.angle);
  const sa = Math.sin(s.angle);
  const inv = 1 / (2 * s.width * s.width);
  let total = 0;
  for (const [off, amp] of [[-s.sep, 1], [s.sep, 0.85], [0, 0.35]]) {
    const dx = bx - (s.x + off * ca);
    const dy = by - (s.y + off * sa);
    total += amp * Math.exp(-(dx * dx + dy * dy) * inv);
  }
  return total;
}

// Ray-trace one image point back to the source plane.
export function traceToSource(x, y, lens) {
  const [mx, my] = deflectMain(x, y, lens.shear);
  let ax = mx;
  let ay = my;
  if (lens.clump) {
    const [cx, cy] = deflectClump(x, y, lens.clump);
    ax += cx;
    ay += cy;
  }
  return [x - ax, y - ay];
}

// Render brightness into a Float32Array (size n*n) over [-half, half]^2.
// ss = supersamples per axis, to keep thin arcs from aliasing.
export function renderField(n, half, lens, source, ss = 2) {
  const out = new Float32Array(n * n);
  const step = (2 * half) / n;
  const sub = step / ss;
  const norm = 1 / (ss * ss);
  for (let j = 0; j < n; j++) {
    const y0 = half - (j + 0.5) * step;
    for (let i = 0; i < n; i++) {
      const x0 = -half + (i + 0.5) * step;
      let acc = 0;
      for (let sj = 0; sj < ss; sj++) {
        const y = y0 + (sj - (ss - 1) / 2) * sub;
        for (let si = 0; si < ss; si++) {
          const x = x0 + (si - (ss - 1) / 2) * sub;
          const [bx, by] = traceToSource(x, y, lens);
          acc += sourceBrightness(bx, by, source);
        }
      }
      out[j * n + i] = acc * norm;
    }
  }
  return out;
}

// Angular resolution of a telescope (diffraction limit), in milliarcseconds.
export function resolutionMas(wavelengthM, apertureM) {
  return (1.22 * wavelengthM / apertureM) * (180 / Math.PI) * 3600 * 1000;
}

// How far away a coin of the given size could be and still just be seen.
export function coinDistanceKm(resMas, coinM = 0.023) {
  const rad = (resMas / 1000 / 3600) * (Math.PI / 180);
  return coinM / rad / 1000;
}
