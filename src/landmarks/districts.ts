// These files all cover Seattle. Keep the list light enough to use before Three.js arrives.
export const districts = [
  () => import('./seattle'),
  () => import('./puget'),
  () => import('./pikeplace'),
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
].map((load) => ({ at: [[47.61, -122.34] as [number, number]], load }));
