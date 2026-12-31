import { afterEach, before, describe, it } from "node:test"
import assert from "node:assert/strict"
import nock from "nock"
import { HTTPError } from "ky"
import { pino } from "pino"
import { createListenBrainzClient } from "../src/listenBrainz.ts"

const client = createListenBrainzClient({
  url: "https://api.listenbrainz.org/1",
  token: "lb-token",
  logger: pino({ level: "fatal" }),
})

describe("ListenBrainz client", () => {
  before(() => {
    nock.disableNetConnect()
  })

  it("should submit a scrobble as a single listen", async () => {
    const scope = nock("https://api.listenbrainz.org")
      .post("/1/submit-listens", {
        listen_type: "single",
        payload: [
          {
            listened_at: 1700000000,
            track_metadata: {
              artist_name: "Rättö ja Lehtisalo",
              track_name: "Valonnopeus",
              release_name: "Valon nopeus",
              additional_info: {
                submission_client: "blu-hawaii",
                duration: 100,
              },
            },
          },
        ],
      })
      .matchHeader("authorization", "Token lb-token")
      .matchHeader("content-type", "application/json")
      .reply(200, { status: "ok" })

    assert.deepEqual(
      await client.scrobble({
        artist: "Rättö ja Lehtisalo",
        track: "Valonnopeus",
        album: "Valon nopeus",
        duration: 100,
        timestamp: 1700000000,
      }),
      { type: "known", value: { status: 200 } },
    )
    scope.done()
  })

  it("should submit now playing as a playing_now listen without listened_at", async () => {
    const scope = nock("https://api.listenbrainz.org")
      .post("/1/submit-listens", {
        listen_type: "playing_now",
        payload: [
          {
            track_metadata: {
              artist_name: "Rättö ja Lehtisalo",
              track_name: "Valonnopeus",
              release_name: "Valon nopeus",
              additional_info: { submission_client: "blu-hawaii" },
            },
          },
        ],
      })
      .matchHeader("authorization", "Token lb-token")
      .matchHeader("content-type", "application/json")
      .reply(200, { status: "ok" })

    assert.deepEqual(
      await client.nowPlaying({
        artist: "Rättö ja Lehtisalo",
        track: "Valonnopeus",
        album: "Valon nopeus",
      }),
      { type: "known", value: { status: 200 } },
    )
    scope.done()
  })

  it("should leave out release_name and duration when they are not known", async () => {
    const scope = nock("https://api.listenbrainz.org")
      .post("/1/submit-listens", {
        listen_type: "single",
        payload: [
          {
            listened_at: 1700000000,
            track_metadata: {
              artist_name: "Rättö ja Lehtisalo",
              track_name: "Valonnopeus",
              additional_info: { submission_client: "blu-hawaii" },
            },
          },
        ],
      })
      .reply(200, { status: "ok" })

    await client.scrobble({
      artist: "Rättö ja Lehtisalo",
      track: "Valonnopeus",
      album: "",
      timestamp: 1700000000,
    })
    scope.done()
  })

  it("should reject when the server refuses the token", async () => {
    nock("https://api.listenbrainz.org")
      .post("/1/submit-listens")
      .reply(401, { code: 401, error: "Invalid authorization token." })

    await assert.rejects(
      client.nowPlaying({ artist: "Rättö ja Lehtisalo", track: "Valonnopeus" }),
      (error: unknown) => {
        assert.ok(error instanceof HTTPError)
        assert.equal(error.response.status, 401)
        assert.ok(
          !JSON.stringify(pino.stdSerializers.err(error)).includes("lb-token"),
        )
        return true
      },
    )
  })

  afterEach(() => {
    nock.cleanAll()
  })
})
