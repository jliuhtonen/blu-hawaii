import { afterEach, before, describe, it } from "node:test"
import assert from "node:assert/strict"
import nock from "nock"
import { pino } from "pino"
import type { Logger } from "pino"
import { createScrobbler } from "../src/scrobbler.ts"
import type { Configuration } from "../src/configuration.ts"
import { createLastFmApi, createLastFmScrobbleClient } from "../src/lastFm.ts"
import { createListenBrainzClient } from "../src/listenBrainz.ts"
import { assertNumberOfObservableResults } from "./util/rxUtil.ts"
import { trackStreamingResponse } from "./util/bluOsUtil.ts"

const lastFm = { apiKey: "api-key", apiSecret: "api-secret" }
const listenBrainz = {
  url: "https://api.listenbrainz.org/1",
  token: "lb-token",
}
const config: Configuration = {
  log: { level: "fatal", destination: { type: "stdout" } },
  scrobble: { lastFm, listenBrainz },
  session: { filePath: "/nonexistent/session" },
  bluOs: { ip: "10.0.0.10", port: 11000 },
}

const createTestScrobbler = (logger: Logger = pino({ level: "fatal" })) =>
  createScrobbler<unknown, unknown>({
    config,
    logger,
    clients: [
      createLastFmScrobbleClient(
        createLastFmApi({ ...lastFm, logger }),
        "SESSIONTOKEN",
      ),
      createListenBrainzClient({ ...listenBrainz, logger }),
    ],
  })

// A single interceptor: a second watcher of the player would find no mock
const mockPlayer = (secs: number) =>
  nock("http://10.0.0.10:11000")
    .get("/Status")
    .query({ timeout: "100" })
    .reply(
      200,
      trackStreamingResponse({
        artist: "Rättö ja Lehtisalo",
        album: "Valon nopeus",
        title: "Valonnopeus",
        secs,
        totalLength: 100,
        state: "stream",
        etag: "etag11",
      }),
    )

const mockLastFm = (method: string, status = 200) =>
  nock("https://ws.audioscrobbler.com")
    .post("/2.0", (body) => body.method === method)
    .reply(status, {})

const mockListenBrainz = (listenType: string) =>
  nock("https://api.listenbrainz.org")
    .post("/1/submit-listens", (body) => body.listen_type === listenType)
    .reply(200, { status: "ok" })

describe("Scrobbling to multiple services", () => {
  before(() => {
    nock.disableNetConnect()
  })

  it("should update now playing on every service from one player status", async () => {
    const player = mockPlayer(10)
    const lastFmUpdate = mockLastFm("track.updateNowPlaying")
    const listenBrainzUpdate = mockListenBrainz("playing_now")

    const outputs = await createTestScrobbler()
    const results = await Promise.all(
      outputs.map(({ updatedNowPlayingTrack }) =>
        assertNumberOfObservableResults(updatedNowPlayingTrack, 1),
      ),
    )

    assert.deepEqual(
      results.map(([result]) => result?.type),
      ["success", "success"],
    )
    player.done()
    lastFmUpdate.done()
    listenBrainzUpdate.done()
  })

  it("should scrobble to every service", async () => {
    mockPlayer(60)
    const lastFmScrobble = mockLastFm("track.scrobble")
    const listenBrainzScrobble = mockListenBrainz("single")

    const outputs = await createTestScrobbler()
    const results = await Promise.all(
      outputs.map(({ scrobbledTrack }) =>
        assertNumberOfObservableResults(scrobbledTrack, 1),
      ),
    )

    assert.deepEqual(
      results.map(([result]) => result?.type),
      ["success", "success"],
    )
    lastFmScrobble.done()
    listenBrainzScrobble.done()
  })

  it("should still update ListenBrainz when Last.fm fails", async () => {
    mockPlayer(10)
    mockLastFm("track.updateNowPlaying", 500)
    const listenBrainzUpdate = mockListenBrainz("playing_now")

    const outputs = await createTestScrobbler()
    const results = await Promise.all(
      outputs.map(({ updatedNowPlayingTrack }) =>
        assertNumberOfObservableResults(updatedNowPlayingTrack, 1),
      ),
    )

    assert.deepEqual(
      results.map(([result]) => result?.type),
      ["error", "success"],
    )
    listenBrainzUpdate.done()
  })

  it("should label each service's log lines", async () => {
    mockPlayer(10)
    mockLastFm("track.updateNowPlaying")
    mockListenBrainz("playing_now")
    const lines: string[] = []
    const logger = pino(
      { level: "info" },
      { write: (line) => void lines.push(line) },
    )

    const outputs = await createTestScrobbler(logger)
    await Promise.all(
      outputs.map(({ updatedNowPlayingTrack }) =>
        assertNumberOfObservableResults(updatedNowPlayingTrack, 1),
      ),
    )

    const services = lines
      .map((line) => JSON.parse(line))
      .filter((entry) => entry.msg.includes("Updated now playing"))
      .map((entry) => entry.service)
    assert.deepEqual(services.sort(), ["lastfm", "listenbrainz"])
  })

  afterEach(() => {
    nock.cleanAll()
  })
})
