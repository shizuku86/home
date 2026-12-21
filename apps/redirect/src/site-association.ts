/**
 * The apps allowed to use the passkeys of `shizuku86.com` (the Relying
 * Party ID): the iOS app, as `<team ID>.<bundle ID>` (apps/ios/project.yml).
 * iOS reads it before a passkey is used in the app's web view.
 */
export const siteAssociation = {
  webcredentials: { apps: ['54V522KY3M.com.shizuku86.home'] },
}

export const siteAssociationPath = '/.well-known/apple-app-site-association'
