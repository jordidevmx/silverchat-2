let loggingOut = false;

/** Marks a self-initiated logout so its own device event is ignored. */
export function beginLogout() {
  loggingOut = true;
}

export function endLogout() {
  loggingOut = false;
}

export function isLoggingOut() {
  return loggingOut;
}
