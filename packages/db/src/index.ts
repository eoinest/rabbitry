import { Prisma, PrismaClient, type AccountSettings, type Session } from '@prisma/client'

const client = new PrismaClient()

export type Identity = Pick<Session, 'ownerId' | 'email' | 'name' | 'picture'>
export type Snapshot = Prisma.InputJsonObject
export type HerdImage = { id: string; rabbitId: string | null }
export type DirectoryEntry = {
  id: string
  name: string
  email: string
  farm: string
  updatedAt: Date | null
}

export const store = {
  async signIn(tokenHash: string, identity: Identity, expiresAt: Date, id: string) {
    const { ownerId, ...profile } = identity
    await client.$transaction([
      client.account.upsert({
        where: { ownerId },
        create: { ...identity, id },
        update: profile,
      }),
      client.session.deleteMany({ where: { expiresAt: { lte: new Date() } } }),
      client.session.create({ data: { tokenHash, ...identity, expiresAt } }),
    ])
  },

  async directory(query: string, offset: number, limit: number) {
    const rows = await client.$queryRaw<(DirectoryEntry & { total: number })[]>`
      SELECT a.id, coalesce(nullif(a.name, ''), s."contactName", '') AS name,
             a.email, coalesce(s."farmName", '') AS farm, h."updatedAt",
             count(*) OVER ()::int AS total
      FROM "Account" a
      LEFT JOIN "AccountSettings" s USING ("ownerId")
      LEFT JOIN "Herd" h USING ("ownerId")
      WHERE strpos(lower(concat_ws(' ', a.id, a.email, a.name, s."contactName", s."farmName")),
                   lower(${query})) > 0
      ORDER BY h."updatedAt" DESC NULLS LAST, a.email, a.id
      LIMIT ${limit} OFFSET ${offset}
    `
    return {
      total: rows[0]?.total ?? 0,
      accounts: rows.map(({ id, name, email, farm, updatedAt }) => ({
        id,
        name,
        email,
        farm,
        updatedAt,
      })),
    }
  },

  async access(
    sessionHash: string,
    actorId: string,
  ): Promise<{ target: Identity; expiresAt: Date } | null> {
    return client.adminAccess.findFirst({
      where: { sessionHash, actorId, expiresAt: { gt: new Date() }, endedAt: null },
      select: {
        target: { select: { ownerId: true, name: true, email: true, picture: true } },
        expiresAt: true,
      },
    })
  },

  async switchAccount(
    sessionHash: string,
    nextHash: string,
    actorId: string,
    targetId: string | null,
  ) {
    return client.$transaction(async (tx) => {
      const now = new Date()
      if (
        targetId &&
        !(await tx.account.findUnique({ where: { id: targetId }, select: { id: true } }))
      )
        return false
      // A concurrent switch or sign-out invalidates the old token before another switch can win.
      const [session] = await tx.session.updateManyAndReturn({
        where: { tokenHash: sessionHash, ownerId: actorId, expiresAt: { gt: now } },
        data: { tokenHash: nextHash },
        select: { expiresAt: true },
      })
      if (!session) return false
      if (targetId) {
        const expiresAt = new Date(
          Math.min(session.expiresAt.getTime(), now.getTime() + 15 * 60_000),
        )
        await tx.adminAccess.create({
          data: { sessionHash: nextHash, actorId, targetId, expiresAt },
        })
      } else {
        await tx.adminAccess.updateMany({
          where: { sessionHash },
          data: { endedAt: now, sessionHash: null },
        })
      }
      return true
    })
  },

  async session(tokenHash: string): Promise<Identity | null> {
    return client.session.findFirst({
      where: { tokenHash, expiresAt: { gt: new Date() } },
      select: { ownerId: true, name: true, email: true, picture: true },
    })
  },

  async setPicture(tokenHash: string, ownerId: string, picture: string) {
    await client.session.updateMany({
      where: { tokenHash, ownerId, picture: null, expiresAt: { gt: new Date() } },
      data: { picture },
    })
  },

  async signOut(tokenHash: string, admin = false) {
    await client.$transaction([
      client.session.deleteMany({ where: { tokenHash } }),
      ...(admin
        ? [
            client.adminAccess.updateMany({
              where: { sessionHash: tokenHash, expiresAt: { gt: new Date() } },
              data: { endedAt: new Date(), sessionHash: null },
            }),
          ]
        : []),
    ])
  },

  async read(ownerId: string) {
    // Either row can exist first. Load both with the existing account read.
    const rows = await client.$queryRaw<
      (Omit<AccountSettings, 'ownerId'> & {
        version: number
        data: Prisma.JsonValue
        images: HerdImage[]
      })[]
    >`
      SELECT COALESCE("version", 0) AS version, "data",
             COALESCE("images", '[]'::jsonb) AS images,
             COALESCE("imperial", false) AS "bodyImperial",
             COALESCE("woolImperial", false) AS "woolImperial",
             COALESCE("contactVersion", 0) AS "contactVersion",
             COALESCE("farmName", '') AS "farmName",
             COALESCE("farmAddress", '') AS "farmAddress",
             COALESCE("additionalAddresses", '{}'::text[]) AS "additionalAddresses",
             COALESCE("contactName", '') AS "contactName",
             COALESCE("address", '') AS address, COALESCE("phone", '') AS phone
      FROM "Herd" FULL JOIN "AccountSettings" USING ("ownerId")
      WHERE "ownerId" = ${ownerId}
    `
    const row = rows.at(0)
    if (!row) return null
    const {
      version,
      data,
      images,
      bodyImperial,
      woolImperial,
      contactName,
      contactVersion,
      ...details
    } = row
    return {
      version,
      data,
      images,
      imperial: { body: bodyImperial, wool: woolImperial },
      contact: contactVersion ? { name: contactName, ...details, version: contactVersion } : null,
    }
  },

  async setImperial(ownerId: string, measurement: 'body' | 'wool', imperial: boolean) {
    const change = measurement === 'body' ? { bodyImperial: imperial } : { woolImperial: imperial }
    await client.accountSettings.upsert({
      where: { ownerId },
      create: { ownerId, ...change },
      update: change,
    })
  },

  async setContact(
    ownerId: string,
    contact: Pick<
      AccountSettings,
      'farmName' | 'farmAddress' | 'additionalAddresses' | 'address' | 'phone'
    > & { name: string; version: number },
  ) {
    const { name, address, phone, version, farmName, farmAddress, additionalAddresses } = contact
    const [, result] = await client.$transaction([
      client.accountSettings.createMany({ data: [{ ownerId }], skipDuplicates: true }),
      client.accountSettings.updateMany({
        where: { ownerId, contactVersion: version },
        data: {
          contactName: name,
          address,
          phone,
          farmName,
          farmAddress,
          additionalAddresses,
          contactVersion: { increment: 1 },
        },
      }),
    ])
    return result.count === 1
  },

  async hasImage(ownerId: string, id: string) {
    return (
      (await client.herd.count({ where: { ownerId, images: { array_contains: [{ id }] } } })) > 0
    )
  },

  async save(ownerId: string, version: number, data: Snapshot | undefined, images: HerdImage[]) {
    if (version === 0) {
      if (!data) throw new Error('Missing initial herd')
      // Only one first save may win, even if two tabs start with an empty herd.
      try {
        await client.herd.create({ data: { ownerId, data, images }, select: { version: true } })
        return true
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          return false
        }
        throw error
      }
    }
    const { count } = await client.herd.updateMany({
      where: { ownerId, version },
      data: { data, images, version: { increment: 1 } },
    })
    return count === 1
  },
}
