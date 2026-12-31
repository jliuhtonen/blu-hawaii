import ky from "ky"
import type { Logger } from "pino"
import type {
  NowPlayingTrack,
  ScrobbleClient,
  ScrobbleTrack,
} from "./scrobbleClient.ts"
import type { MaybeUnknown } from "./util.ts"
import { knownValue } from "./util.ts"

export interface ListenBrainzConfig {
  url: string
  token: string
  logger: Logger
}

export type ListenBrainzResult = MaybeUnknown<{ status: number }>

const trackMetadata = (track: NowPlayingTrack, duration?: number) => ({
  artist_name: track.artist,
  track_name: track.track,
  ...(!!track.album && { release_name: track.album }),
  additional_info: {
    submission_client: "blu-hawaii",
    ...(!!duration && { duration }),
  },
})

interface Listen {
  listened_at?: number
  track_metadata: ReturnType<typeof trackMetadata>
}

const submitListen = async (
  config: ListenBrainzConfig,
  listenType: "playing_now" | "single",
  listen: Listen,
): Promise<ListenBrainzResult> => {
  const response = await ky.post(`${config.url}/submit-listens`, {
    json: { listen_type: listenType, payload: [listen] },
    headers: { Authorization: `Token ${config.token}` },
  })
  return knownValue({ status: response.status })
}

const scrobbleTrack = (
  config: ListenBrainzConfig,
  track: ScrobbleTrack,
): Promise<ListenBrainzResult> => {
  config.logger.debug({ msg: "Scrobbling track", track })
  return submitListen(config, "single", {
    listened_at: track.timestamp,
    track_metadata: trackMetadata(track, track.duration),
  })
}

const nowPlaying = (
  config: ListenBrainzConfig,
  track: NowPlayingTrack,
): Promise<ListenBrainzResult> => {
  config.logger.debug({ msg: "Updating now playing", track })
  return submitListen(config, "playing_now", {
    track_metadata: trackMetadata(track),
  })
}

export const createListenBrainzClient = (
  config: ListenBrainzConfig,
): ScrobbleClient<ListenBrainzResult, ListenBrainzResult> => ({
  name: "listenbrainz",
  nowPlaying: (track) => nowPlaying(config, track),
  scrobble: (track) => scrobbleTrack(config, track),
})
