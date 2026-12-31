import { describe, it } from "node:test"
import assert from "node:assert/strict"
import { ZodError } from "zod"
import { parseConfiguration } from "../src/configuration.ts"

describe("Configuration", () => {
  it("should default to Last.fm when SCROBBLE_SERVICE is not set", () => {
    const config = parseConfiguration({
      LAST_FM_API_KEY: "k",
      LAST_FM_API_SECRET: "s",
    })
    assert.deepEqual(config.scrobble, {
      service: "lastfm",
      apiKey: "k",
      apiSecret: "s",
    })
  })

  it("should select ListenBrainz without any Last.fm variables", () => {
    const config = parseConfiguration({
      SCROBBLE_SERVICE: "listenbrainz",
      LISTENBRAINZ_TOKEN: "t",
    })
    assert.deepEqual(config.scrobble, {
      service: "listenbrainz",
      url: "https://api.listenbrainz.org/1",
      token: "t",
    })
  })

  it("should strip a trailing slash from LISTENBRAINZ_URL", () => {
    const config = parseConfiguration({
      SCROBBLE_SERVICE: "listenbrainz",
      LISTENBRAINZ_TOKEN: "t",
      LISTENBRAINZ_URL: "http://koito.local:4110/apis/listenbrainz/1/",
    })
    assert.deepEqual(config.scrobble, {
      service: "listenbrainz",
      url: "http://koito.local:4110/apis/listenbrainz/1",
      token: "t",
    })
  })

  it("should treat an empty SCROBBLE_SERVICE as unset", () => {
    const config = parseConfiguration({
      SCROBBLE_SERVICE: "",
      LAST_FM_API_KEY: "k",
      LAST_FM_API_SECRET: "s",
    })
    assert.equal(config.scrobble.service, "lastfm")
  })

  it("should treat an empty LISTENBRAINZ_URL as unset", () => {
    const config = parseConfiguration({
      SCROBBLE_SERVICE: "listenbrainz",
      LISTENBRAINZ_TOKEN: "t",
      LISTENBRAINZ_URL: "",
    })
    assert.deepEqual(config.scrobble, {
      service: "listenbrainz",
      url: "https://api.listenbrainz.org/1",
      token: "t",
    })
  })

  // Self-hosted servers are often reached by IP, localhost or a bare host name
  for (const url of [
    "http://localhost:4110/1",
    "http://192.168.1.10:4110/1",
    "http://koito:4110/1",
  ]) {
    it(`should accept LISTENBRAINZ_URL ${url}`, () => {
      const config = parseConfiguration({
        SCROBBLE_SERVICE: "listenbrainz",
        LISTENBRAINZ_TOKEN: "t",
        LISTENBRAINZ_URL: url,
      })
      assert.deepEqual(config.scrobble, {
        service: "listenbrainz",
        url,
        token: "t",
      })
    })
  }

  it("should trim whitespace around the ListenBrainz token", () => {
    const config = parseConfiguration({
      SCROBBLE_SERVICE: "listenbrainz",
      LISTENBRAINZ_TOKEN: "lb-token\n",
    })
    assert.deepEqual(config.scrobble, {
      service: "listenbrainz",
      url: "https://api.listenbrainz.org/1",
      token: "lb-token",
    })
  })

  it("should reject a token with a line break inside without printing it", () => {
    assert.throws(
      () =>
        parseConfiguration({
          SCROBBLE_SERVICE: "listenbrainz",
          LISTENBRAINZ_TOKEN: "secret-\nvalue",
        }),
      (error: unknown) =>
        error instanceof ZodError && !error.message.includes("secret-"),
    )
  })

  const invalid: [string, Partial<Record<string, string>>][] = [
    [
      "a ListenBrainz URL without http or https",
      {
        SCROBBLE_SERVICE: "listenbrainz",
        LISTENBRAINZ_TOKEN: "t",
        LISTENBRAINZ_URL: "localhost:4110/1",
      },
    ],
    [
      "a whitespace-only ListenBrainz token",
      { SCROBBLE_SERVICE: "listenbrainz", LISTENBRAINZ_TOKEN: "   " },
    ],
    [
      "a misspelled service",
      { SCROBBLE_SERVICE: "listenbrains", LISTENBRAINZ_TOKEN: "t" },
    ],
    ["ListenBrainz without a token", { SCROBBLE_SERVICE: "listenbrainz" }],
    [
      "ListenBrainz with an empty token",
      { SCROBBLE_SERVICE: "listenbrainz", LISTENBRAINZ_TOKEN: "" },
    ],
    [
      "ListenBrainz with an invalid URL",
      {
        SCROBBLE_SERVICE: "listenbrainz",
        LISTENBRAINZ_TOKEN: "t",
        LISTENBRAINZ_URL: "not a url",
      },
    ],
    ["Last.fm without an API key", { LAST_FM_API_SECRET: "s" }],
  ]

  for (const [name, source] of invalid) {
    it(`should reject ${name}`, () => {
      assert.throws(() => parseConfiguration(source), ZodError)
    })
  }
})
