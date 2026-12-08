import type { StoreContext } from './store-context'
import { StoreError } from './store-error'
import type { Audience } from './store-types'
import { verifyAudience } from './verify-audience'
import type { WireAudience } from './wire'

// Reading the audiences this user owns or shares in.

async function fetchAudiences(ctx: StoreContext) {
  const { audiences } = await ctx.call<{ audiences: WireAudience[] }>(
    '/audiences',
  )
  return audiences
}

/** Audiences this user owns or shares in, whose owner they trust. */
export async function listAudiences(ctx: StoreContext): Promise<Audience[]> {
  return (await fetchAudiences(ctx))
    .map((wire) => verifyAudience(ctx, wire))
    .filter((audience): audience is Audience => audience !== undefined)
}

/** One audience as served and as verified; 404 when missing or not trusted. */
export async function findAudience(
  ctx: StoreContext,
  id: string,
): Promise<{ wire: WireAudience; audience: Audience }> {
  const wire = (await fetchAudiences(ctx)).find((item) => item.id === id)
  const audience = wire && verifyAudience(ctx, wire)
  if (!wire || !audience)
    throw new StoreError('audience not found or not trusted', 404)
  return { wire, audience }
}

/** One audience, verified; 404 when missing or not trusted. */
export async function trustedAudience(
  ctx: StoreContext,
  id: string,
): Promise<Audience> {
  return (await findAudience(ctx, id)).audience
}

/** One audience this user owns; 403 with `refusal` when it is someone else's. */
export async function ownedAudience(
  ctx: StoreContext,
  id: string,
  refusal: string,
): Promise<Audience> {
  const audience = await trustedAudience(ctx, id)
  if (!audience.owned) throw new StoreError(refusal, 403)
  return audience
}
