// #281 The profile recorder's front door. A page calls `profilerWanted()` and, only if it's true, imports
// `./tunnel.js` dynamically (a separate chunk), so with neither ?perf nor ?profile in the address no recorder
// code is even downloaded, let alone run.
export const profilerWanted = (q = new URLSearchParams(location.search)) => q.has('perf') || q.has('profile');
