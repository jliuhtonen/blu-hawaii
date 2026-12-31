import { describe, it } from "node:test"
import assert from "node:assert/strict"
import { ZodError } from "zod"
import { parseConfiguration } from "../src/configuration.ts"

describe("Configuration", () => {
  it("should default to Last.fm when SCROBBLE_SERVICES is not set", () => {
    const config = parseConfiguration({
      LAST_FM_API_KEY: "k",
      LAST_FM_API_SECRET: "s",
    })
    assert.deepEqual(config.scrobble, {
      lastFm: { apiKey: "k", apiSecret: "s" },
    })
  })

  it("should select ListenBrainz without any Last.fm variables", () => {
    const config = parseConfiguration({
      SCROBBLE_SERVICES: "listenbrainz",
      LISTENBRAINZ_TOKEN: "t",
    })
    assert.deepEqual(config.scrobble, {
      listenBrainz: {
        url: "https://api.listenbrainz.org/1",
        token: "t",
      },
    })
  })

  it("should strip a trailing slash from LISTENBRAINZ_URL", () => {
    const config = parseConfiguration({
      SCROBBLE_SERVICES: "listenbrainz",
      LISTENBRAINZ_TOKEN: "t",
      LISTENBRAINZ_URL: "http://koito.local:4110/apis/listenbrainz/1/",
    })
    assert.deepEqual(config.scrobble, {
      listenBrainz: {
        url: "http://koito.local:4110/apis/listenbrainz/1",
        token: "t",
      },
    })
  })

  it("should treat an empty SCROBBLE_SERVICES as unset", () => {
    const config = parseConfiguration({
      SCROBBLE_SERVICES: "",
      LAST_FM_API_KEY: "k",
      LAST_FM_API_SECRET: "s",
    })
    assert.deepEqual(Object.keys(config.scrobble), ["lastFm"])
  })

  it("should treat an empty LISTENBRAINZ_URL as unset", () => {
    const config = parseConfiguration({
      SCROBBLE_SERVICES: "listenbrainz",
      LISTENBRAINZ_TOKEN: "t",
      LISTENBRAINZ_URL: "",
    })
    assert.deepEqual(config.scrobble, {
      listenBrainz: {
        url: "https://api.listenbrainz.org/1",
        token: "t",
      },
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
        SCROBBLE_SERVICES: "listenbrainz",
        LISTENBRAINZ_TOKEN: "t",
        LISTENBRAINZ_URL: url,
      })
      assert.deepEqual(config.scrobble, {
        listenBrainz: {
          url,
          token: "t",
        },
      })
    })
  }

  it("should trim whitespace around the ListenBrainz token", () => {
    const config = parseConfiguration({
      SCROBBLE_SERVICES: "listenbrainz",
      LISTENBRAINZ_TOKEN: "lb-token\n",
    })
    assert.deepEqual(config.scrobble, {
      listenBrainz: {
        url: "https://api.listenbrainz.org/1",
        token: "lb-token",
      },
    })
  })

  it("should reject a token with a line break inside without printing it", () => {
    assert.throws(
      () =>
        parseConfiguration({
          SCROBBLE_SERVICES: "listenbrainz",
          LISTENBRAINZ_TOKEN: "secret-\nvalue",
        }),
      (error: unknown) =>
        error instanceof ZodError && !error.message.includes("secret-"),
    )
  })

  const both = {
    SCROBBLE_SERVICES: "lastfm,listenbrainz",
    LAST_FM_API_KEY: "k",
    LAST_FM_API_SECRET: "s",
    LISTENBRAINZ_TOKEN: "t",
  }
  const bothParsed = {
    lastFm: { apiKey: "k", apiSecret: "s" },
    listenBrainz: { url: "https://api.listenbrainz.org/1", token: "t" },
  }

  it("should select both services", () => {
    assert.deepEqual(parseConfiguration(both).scrobble, bothParsed)
  })

  for (const value of [
    "listenbrainz,lastfm",
    "lastfm, listenbrainz",
    "lastfm,listenbrainz,lastfm",
    "lastfm,listenbrainz,",
  ]) {
    it(`should accept ${value}`, () => {
      const config = parseConfiguration({ ...both, SCROBBLE_SERVICES: value })
      assert.deepEqual(config.scrobble, bothParsed)
    })
  }

  it("should name SCROBBLE_SERVICES when it rejects a service", () => {
    assert.throws(
      () =>
        parseConfiguration({ ...both, SCROBBLE_SERVICES: "lastfm,spotify" }),
      (error: unknown) =>
        error instanceof ZodError &&
        error.message.includes("SCROBBLE_SERVICES"),
    )
  })

  it("should ignore ListenBrainz variables when only Last.fm is selected", () => {
    const config = parseConfiguration({
      LAST_FM_API_KEY: "k",
      LAST_FM_API_SECRET: "s",
      LISTENBRAINZ_URL: "not a url",
    })
    assert.deepEqual(Object.keys(config.scrobble), ["lastFm"])
  })

  const invalid: [string, Partial<Record<string, string>>][] = [
    [
      "a ListenBrainz URL without http or https",
      {
        SCROBBLE_SERVICES: "listenbrainz",
        LISTENBRAINZ_TOKEN: "t",
        LISTENBRAINZ_URL: "localhost:4110/1",
      },
    ],
    [
      "a whitespace-only ListenBrainz token",
      { SCROBBLE_SERVICES: "listenbrainz", LISTENBRAINZ_TOKEN: "   " },
    ],
    [
      "a misspelled service",
      { SCROBBLE_SERVICES: "listenbrains", LISTENBRAINZ_TOKEN: "t" },
    ],
    ["ListenBrainz without a token", { SCROBBLE_SERVICES: "listenbrainz" }],
    [
      "ListenBrainz with an empty token",
      { SCROBBLE_SERVICES: "listenbrainz", LISTENBRAINZ_TOKEN: "" },
    ],
    [
      "ListenBrainz with an invalid URL",
      {
        SCROBBLE_SERVICES: "listenbrainz",
        LISTENBRAINZ_TOKEN: "t",
        LISTENBRAINZ_URL: "not a url",
      },
    ],
    ["only a comma", { SCROBBLE_SERVICES: "," }],
    [
      "an unknown service in the list",
      { ...both, SCROBBLE_SERVICES: "lastfm,spotify" },
    ],
    [
      "both services without a ListenBrainz token",
      { ...both, LISTENBRAINZ_TOKEN: undefined },
    ],
    [
      "both services without a Last.fm API key",
      { ...both, LAST_FM_API_KEY: undefined },
    ],
    ["Last.fm without an API key", { LAST_FM_API_SECRET: "s" }],
  ]

  for (const [name, source] of invalid) {
    it(`should reject ${name}`, () => {
      assert.throws(() => parseConfiguration(source), ZodError)
    })
  }
})
