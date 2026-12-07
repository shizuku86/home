/** At most this many personas per user, the first included. */
export const maxPersonas = 5

/** Handles: lowercase ASCII letters, digits and `_`, 3 to 20 long (8章). */
export const handlePattern = /^[a-z0-9_]{3,20}$/

/** `persona.visibility`: 1 followers it allowed only, 2 anyone (A3). */
export const publicVisibility = 2
