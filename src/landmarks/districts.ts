// These files all cover Seattle. Keep the list light enough to use before Three.js arrives.
export let market: typeof import('./pikeplace');
export let stops: number[] = [];
export const districts = [
  () => import('./seattle'),
  () => import('./puget'),
  () => import('./pikeplace').then(m => market = m),
  () => import('./center'),
  () => import('./waterfront'),
  () => import('./terrace'),
  () => import('./downtown'),
  () => import('./pioneer'),
  () => import('./fremont'),
  () => import('./capitol'),
  () => import('./guitarist'),
  () => import('./dicks'),
  () => import('./campus'),
  // Only a short list of the many places all over the city. Each is fetched on the way there.
  // Bring the poles and benches with the plans, even if the buses come late.
  () => import('./places').then(m => { stops = m.stops; return m; }),
].map((load) => ({ at: [[47.61, -122.34] as [number, number]], load }));
