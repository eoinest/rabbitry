import { Prisma, PrismaClient, type AccountSettings, type Session } from '@prisma/client'

const client = new PrismaClient()

export type Identity = Pick<Session, 'ownerId' | 'email' | 'name' | 'picture'>
export type Snapshot = Prisma.InputJsonObject
export type HerdImage = { id: string; rabbitId: string | null }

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
