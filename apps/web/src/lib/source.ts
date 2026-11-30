// The public repository the site's code is published in.
export const sourceRepositoryUrl = 'https://github.com/shizuku86/home'

const commitPattern = /^[0-9a-f]{40}$/

// The commit the build was made from, set by vite.config.ts. Anything that
// is not a full commit hash (a local build without Git) reads as none.
export function deployedCommit(
  value: string | undefined = import.meta.env.VITE_COMMIT_SHA,
): string | undefined {
  return value && commitPattern.test(value) ? value : undefined
}
