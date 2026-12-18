/** What the server altered or held back (8.5): the records are not used. */
export class WeightTampered extends Error {}

/** A request the weight records refuse, with the message the page shows. */
export class WeightRefused extends Error {}
