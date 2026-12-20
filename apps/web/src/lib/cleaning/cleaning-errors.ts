/** What the server altered or held back (8.5): the records are not used. */
export class CleaningTampered extends Error {}

/** A request the cleaning refuses, with the message the page shows. */
export class CleaningRefused extends Error {}
