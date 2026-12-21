/** What the server altered or held back (8.5): the posts are not used. */
export class MonologueTampered extends Error {}

/** A request the posts refuse, with the message the page shows. */
export class MonologueRefused extends Error {}
