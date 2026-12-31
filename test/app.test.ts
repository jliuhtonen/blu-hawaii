import { afterEach, before, describe, it } from "node:test"
import assert from "node:assert/strict"
import nock from "nock"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { pino } from "pino"
import { createScrobbleClients } from "../src/app.ts"
import type { Configuration } from "../src/configuration.ts"

const baseConfig = {
  log: { level: "fatal", destination: { type: "stdout" as const } },
  session: { filePath: "/nonexistent/session" },
}
const logger = pino({ level: "fatal" })
const sessionFile = path.join(os.tmpdir(), "blu-hawaii-app-test-session")
const lastFm = { apiKey: "api-key", apiSecret: "api-secret" }
const listenBrainz = {
  url: "https://api.listenbrainz.org/1",
  token: "lb-token",
}

describe("Scrobble client selection", () => {
  before(() => {
    nock.disableNetConnect()
  })

  it("should create a ListenBrainz client without a session file", async () => {
    const config: Configuration = { ...baseConfig, scrobble: { listenBrainz } }
    const scope = nock("https://api.listenbrainz.org")
      .post("/1/submit-listens")
      .matchHeader("authorization", "Token lb-token")
      .reply(200, { status: "ok" })

    const clients = await createScrobbleClients(config, logger)
    assert.deepEqual(
      clients.map((client) => client.name),
      ["listenbrainz"],
    )
    assert.deepEqual(
      await clients[0]!.nowPlaying({
        artist: "Rättö ja Lehtisalo",
        track: "Valonnopeus",
      }),
      { type: "known", value: { status: 200 } },
    )
    scope.done()
  })

  it("should not create a Last.fm client without a session file", async () => {
    const config: Configuration = { ...baseConfig, scrobble: { lastFm } }
    await assert.rejects(createScrobbleClients(config, logger), {
      message: "Unable to obtain session!",
    })
  })

  it("should create a client for each selected service", async () => {
    await fs.writeFile(sessionFile, "SESSIONTOKEN")
    const config: Configuration = {
      ...baseConfig,
      scrobble: { lastFm, listenBrainz },
      session: { filePath: sessionFile },
    }
    const clients = await createScrobbleClients(config, logger)
    assert.deepEqual(
      clients.map((client) => client.name),
      ["lastfm", "listenbrainz"],
    )
  })

  it("should fail when Last.fm is selected with ListenBrainz but has no session file", async () => {
    const config: Configuration = {
      ...baseConfig,
      scrobble: { lastFm, listenBrainz },
    }
    await assert.rejects(createScrobbleClients(config, logger), {
      message: "Unable to obtain session!",
    })
  })

  afterEach(async () => {
    nock.cleanAll()
    await fs.rm(sessionFile, { force: true })
  })
})
