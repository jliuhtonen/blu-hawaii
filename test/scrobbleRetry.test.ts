import { describe, it } from "node:test"
import assert from "node:assert/strict"
import { setImmediate } from "node:timers/promises"
import { firstValueFrom, of } from "rxjs"
import { pino } from "pino"
import type { LastFmApi, LastFmTrack } from "../src/lastFm.ts"
import { scrobbleTrack } from "../src/submitTrack.ts"
import { knownValue } from "../src/util.ts"

describe("Scrobble retry", () => {
  it("should send a failed scrobble again with the same timestamp", async (t) => {
    // RxJS schedules the retry delay with setInterval
    t.mock.timers.enable({
      apis: ["setInterval", "Date"],
      now: 1700000000000,
    })

    const timestamps: number[] = []
    const lastFm = {
      scrobbleTrack: async (_sessionKey: string, track: LastFmTrack) => {
        timestamps.push(track.timestamp)
        if (timestamps.length === 1) {
          throw new Error("Temporarily unavailable")
        }
        return knownValue({ scrobbles: [] })
      },
    } as LastFmApi

    const result = firstValueFrom(
      scrobbleTrack(
        pino({ level: "fatal" }),
        lastFm,
        "SESSIONTOKEN",
        of({
          track: {
            artist: "Convextion",
            album: "R-CNVX2",
            title: "Ebulience",
            secs: 280,
            totalLength: 558,
            state: "stream",
          },
          logicalUnitId: "player:10.0.0.10:11000",
        }),
      ),
    )

    // Let the first attempt fail, then skip the delay before the second
    await setImmediate()
    t.mock.timers.tick(20000)

    assert.deepEqual(timestamps, [1700000000, 1700000000])
    assert.deepEqual(await result, {
      type: "success",
      result: knownValue({ scrobbles: [] }),
    })
  })
})
