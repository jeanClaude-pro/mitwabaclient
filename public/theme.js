/* Applied before first paint so the saved theme does not flash. A file, not inline, to keep the CSP strict. */
try { var t = localStorage.getItem('mitwaba.theme'); if (t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches)) document.documentElement.classList.add('dark'); } catch (e) { /* storage unavailable */ }
