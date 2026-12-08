const storageKey = "student-manage-token";
let memoryToken: string | null = null;
let initialized = false;

export function getToken() {
  if (!initialized) {
    initialized = true;
    try {
      memoryToken = sessionStorage.getItem(storageKey);
    } catch {
      /* Storage may be unavailable. */
    }
  }
  return memoryToken;
}

export function setToken(token: string | null) {
  initialized = true;
  memoryToken = token;
  try {
    if (token) sessionStorage.setItem(storageKey, token);
    else sessionStorage.removeItem(storageKey);
  } catch {
    /* Keep the token in memory when storage is unavailable. */
  }
}

export function clearToken(expected?: string | null) {
  if (expected === undefined || getToken() === expected) setToken(null);
}
