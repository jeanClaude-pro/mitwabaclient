/** localStorage can be blocked or full; preferences then simply do not persist. */
export const store = {
  get(key: string): string | null { try { return localStorage.getItem(`mitwaba.${key}`) } catch { return null } },
  set(key: string, value: string) { try { localStorage.setItem(`mitwaba.${key}`, value) } catch { /* not persisted */ } },
  remove(key: string) { try { localStorage.removeItem(`mitwaba.${key}`) } catch { /* nothing to do */ } },
}
