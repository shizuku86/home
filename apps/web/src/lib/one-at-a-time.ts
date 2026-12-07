/**
 * Runs the tasks given to it one after another, in the order given: each
 * starts once the one before has settled (whether it succeeded or failed).
 */
export class OneAtATime {
  private last: Promise<unknown> = Promise.resolve()

  run<T>(task: () => Promise<T>): Promise<T> {
    const next = this.last.then(task, task)
    this.last = next.catch(() => undefined)
    return next
  }
}
