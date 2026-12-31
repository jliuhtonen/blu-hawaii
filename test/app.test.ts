import { afterEach, before, describe, it } from "node:test"
import assert from "node:assert/strict"
import nock from "nock"
import { pino } from "pino"
import { createScrobbleClient } from "../src/app.ts"
import type { Configuration } from "../src/configuration.ts"

const baseConfig = {
  log: { level: "fatal", destination: { type: "stdout" as const } },
  session: { filePath: "/nonexistent/session" },
}
const logger = pino({ level: "fatal" })

describe("Scrobble client selection", () => {
  before(() => {
    nock.disableNetConnect()
  })

  it("should create a ListenBrainz client without a session file", async () => {
    const config: Configuration = {
      ...baseConfig,
      scrobble: {
        service: "listenbrainz",
        url: "https://api.listenbrainz.org/1",
        token: "lb-token",
      },
    }
    const scope = nock("https://api.listenbrainz.org")
      .post("/1/submit-listens")
      .matchHeader("authorization", "Token lb-token")
      .reply(200, { status: "ok" })

    const client = await createScrobbleClient(config, logger)
    assert.deepEqual(
      await client.nowPlaying({
        artist: "Rättö ja Lehtisalo",
        track: "Valonnopeus",
      }),
      { type: "known", value: { status: 200 } },
    )
    scope.done()
  })

  it("should not create a Last.fm client without a session file", async () => {
    const config: Configuration = {
      ...baseConfig,
      scrobble: {
        service: "lastfm",
        apiKey: "api-key",
        apiSecret: "api-secret",
      },
    }
    await assert.rejects(createScrobbleClient(config, logger), {
      message: "Unable to obtain session!",
    })
  })

  afterEach(() => {
    nock.cleanAll()
  })
})
