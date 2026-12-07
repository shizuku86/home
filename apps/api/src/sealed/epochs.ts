/** The epochs of a stored `readable_epochs`, such as `1,2`. */
export const epochsOf = (text: string) => text.split(',').map(Number)

/** The write epoch is one of the readable ones, and none is repeated. */
export const validEpochs = (write: string, readable: string[]) =>
  readable.includes(write) && new Set(readable).size === readable.length
