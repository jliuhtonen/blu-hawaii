export interface NowPlayingTrack {
  artist: string
  track: string
  album?: string
}

export interface ScrobbleTrack extends NowPlayingTrack {
  timestamp: number
  duration?: number
}

export interface ScrobbleClient<N, S> {
  nowPlaying(track: NowPlayingTrack): Promise<N>
  scrobble(track: ScrobbleTrack): Promise<S>
}
