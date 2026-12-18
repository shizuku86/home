/** What the server altered or held back (8.5): the records are not used. */
export class RoutineTampered extends Error {}

/** A request the routine refuses, with the message the page shows. */
export class RoutineRefused extends Error {}
