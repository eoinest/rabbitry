import { Prisma, PrismaClient, type Session } from '@prisma/client'

const client = new PrismaClient()

export type Identity = Pick<Session, 'ownerId' | 'email' | 'name' | 'picture'>
export type Snapshot = Prisma.InputJsonObject

export const store = {
  async signIn(tokenHash: string, identity: Identity, expiresAt: Date) {
    await client.$transaction([
      client.session.deleteMany({ where: { expiresAt: { lte: new Date() } } }),
      client.session.create({ data: { tokenHash, ...identity, expiresAt } }),
    ])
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

  async signOut(tokenHash: string) {
    await client.session.deleteMany({ where: { tokenHash } })
  },

  async read(ownerId: string) {
    // Either row can exist first. Load both with the existing account read.
    const rows = await client.$queryRaw<
      { version: number; data: Prisma.JsonValue; imperial: boolean }[]
    >`
      SELECT COALESCE("version", 0) AS version, "data", COALESCE("imperial", false) AS imperial
      FROM "Herd" FULL JOIN "AccountSettings" USING ("ownerId")
      WHERE "ownerId" = ${ownerId}
    `
    return rows.at(0) ?? null
  },

  async setImperial(ownerId: string, imperial: boolean) {
    await client.accountSettings.upsert({
      where: { ownerId },
      create: { ownerId, imperial },
      update: { imperial },
    })
  },

  async save(ownerId: string, version: number, data: Snapshot) {
    if (version === 0) {
      // Only one first save may win, even if two tabs start with an empty herd.
      try {
        await client.herd.create({ data: { ownerId, data }, select: { version: true } })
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
      data: { data, version: { increment: 1 } },
    })
    return count === 1
  },
}
