import { createRoute, z } from '@hono/zod-openapi'

import { json } from '../http/openapi-responses'
import type { SealedApp } from './sealed-app'
import { sealedErrors } from './sealed-schemas'

type AudienceRow = {
  id: string
  owner_id: string
  owner_name: string
  version: number
  write_epoch: number
  readable_epochs: string
  statement: string
  signature: string
}

/** GET /: the audiences the user owns or is a member of. */
export function routeAudienceList(app: SealedApp) {
  app.openapi(
    createRoute({
      method: 'get',
      path: '/',
      responses: {
        200: json(
          z.object({
            audiences: z.array(
              z.object({
                id: z.string(),
                ownerId: z.string(),
                ownerName: z.string(),
                version: z.string(),
                writeEpoch: z.string(),
                readableEpochs: z.array(z.string()),
                statement: z.string(),
                signature: z.string(),
                /** The signed-in member's sealed keys (empty for the owner). */
                grants: z.array(
                  z.object({
                    epoch: z.string(),
                    wrappedKey: z.string(),
                    signature: z.string(),
                  }),
                ),
                /** Who holds a key of which epoch (the owner only). */
                members: z.array(
                  z.object({ memberId: z.string(), epoch: z.string() }),
                ),
              }),
            ),
          }),
          'The audiences the signed-in user owns or is a member of',
        ),
        ...sealedErrors,
      },
    }),
    async (c) => {
      const me = c.get('sealedPersonaId')
      const [audiences, grants, members] = await c.env.DB.batch<
        Record<string, unknown>
      >([
        c.env.DB.prepare(
          `SELECT a.id, a.persona_id AS owner_id, u.name AS owner_name,
            a.version, a.write_epoch, a.readable_epochs, a.statement, a.signature
          FROM audience a JOIN persona u ON u.id = a.persona_id
          WHERE a.persona_id = ?1 OR a.id IN
            (SELECT audience_id FROM audience_member WHERE member_id = ?1)
          ORDER BY a.created_at`,
        ).bind(me),
        c.env.DB.prepare(
          `SELECT audience_id, epoch, wrapped_key, signature
          FROM audience_member WHERE member_id = ?`,
        ).bind(me),
        c.env.DB.prepare(
          `SELECT m.audience_id, m.member_id, m.epoch FROM audience_member m
          JOIN audience a ON a.id = m.audience_id WHERE a.persona_id = ?`,
        ).bind(me),
      ])
      const grantRows = grants.results as {
        audience_id: string
        epoch: number
        wrapped_key: string
        signature: string
      }[]
      const memberRows = members.results as {
        audience_id: string
        member_id: string
        epoch: number
      }[]
      return c.json(
        {
          audiences: (audiences.results as AudienceRow[]).map((row) => ({
            id: row.id,
            ownerId: row.owner_id,
            ownerName: row.owner_name,
            version: String(row.version),
            writeEpoch: String(row.write_epoch),
            readableEpochs: row.readable_epochs.split(','),
            statement: row.statement,
            signature: row.signature,
            grants: grantRows
              .filter((grant) => grant.audience_id === row.id)
              .map((grant) => ({
                epoch: String(grant.epoch),
                wrappedKey: grant.wrapped_key,
                signature: grant.signature,
              })),
            members:
              row.owner_id === me
                ? memberRows
                    .filter((member) => member.audience_id === row.id)
                    .map((member) => ({
                      memberId: member.member_id,
                      epoch: String(member.epoch),
                    }))
                : [],
          })),
        },
        200,
      )
    },
  )
}
