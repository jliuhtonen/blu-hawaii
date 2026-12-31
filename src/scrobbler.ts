import { Observable, filter, map, of, mergeMap, share, merge, scan } from "rxjs"
import type { Logger } from "pino"
import type { PlayingTrack } from "./bluOs/player.ts"
import {
  createPlayersStatusObservable,
  isTrackPlaying,
  isSameTrack,
} from "./bluOs/player.ts"
import type {
  SubmitScrobbleResult,
  UpdateNowPlayingResult,
  TrackWithContext,
} from "./submitTrack.ts"
import { scrobbleTrack, updateNowPlaying } from "./submitTrack.ts"
import type { Configuration } from "./configuration.ts"
import type { ScrobbleClient } from "./scrobbleClient.ts"
import { discoverPlayersObservable } from "./bluOs/serviceDiscovery.ts"
import type { Player } from "./bluOs/serviceDiscovery.ts"

export interface ScrobblerDeps<N, S> {
  config: Configuration
  logger: Logger
  clients: ScrobbleClient<N, S>[]
}

export interface ScrobblerOutput<N, S> {
  service: string
  updatedNowPlayingTrack: Observable<UpdateNowPlayingResult<N>>
  scrobbledTrack: Observable<SubmitScrobbleResult<S>>
}

interface LogicalUnitState {
  logicalUnitId: string
  groupName?: string
  currentTrack: PlayingTrack
}

const createPlayerId = (player: Player): string => `${player.ip}:${player.port}`

const createLogicalUnitId = (
  player: Player,
  playingTrack?: PlayingTrack,
): string => {
  if (playingTrack?.groupName) {
    return `group:${playingTrack.groupName}`
  }
  return `player:${player.ip}:${player.port}`
}

const createLogicalUnitState = (
  logicalUnitId: string,
  playingTrack: PlayingTrack,
): LogicalUnitState => ({
  logicalUnitId,
  currentTrack: playingTrack,
  ...(playingTrack.groupName && { groupName: playingTrack.groupName }),
})

const shouldEmitNewState = (
  previousState: LogicalUnitState | null,
  logicalUnitId: string,
  playingTrack: PlayingTrack,
): boolean =>
  !previousState ||
  previousState.logicalUnitId !== logicalUnitId ||
  !isSameTrack(previousState.currentTrack, playingTrack)

const updatePlayerState = (
  previousState: LogicalUnitState | null,
  { player, playingTrack }: { player: Player; playingTrack: PlayingTrack },
): LogicalUnitState | null => {
  if (!isTrackPlaying(playingTrack)) return null

  const logicalUnitId = createLogicalUnitId(player, playingTrack)

  return shouldEmitNewState(previousState, logicalUnitId, playingTrack)
    ? createLogicalUnitState(logicalUnitId, playingTrack)
    : { ...previousState!, currentTrack: playingTrack }
}

export const createScrobbler = async <N, S>({
  config,
  logger,
  clients,
}: ScrobblerDeps<N, S>): Promise<ScrobblerOutput<N, S>[]> => {
  const playersObservable = config.players
    ? of(config.players)
    : config.bluOs
      ? of([{ ...config.bluOs }])
      : discoverPlayersObservable()

  const logicalUnitTracks: Observable<TrackWithContext> =
    playersObservable.pipe(
      mergeMap((players: Player[]) =>
        merge(
          ...players.map((player) =>
            createPlayersStatusObservable(
              logger.child({
                component: "bluOS",
                playerId: createPlayerId(player),
              }),
              of([player]),
            ).pipe(
              filter(({ playingTrack }) => !!playingTrack),
              map(({ playingTrack }) => ({
                player,
                playingTrack: playingTrack!,
              })),
              scan(updatePlayerState, null),
              filter((state): state is LogicalUnitState => state !== null),
              map((state) => ({
                track: state.currentTrack,
                logicalUnitId: state.logicalUnitId,
                ...(state.groupName && { groupName: state.groupName }),
              })),
            ),
          ),
        ),
      ),
      share(),
    )

  return clients.map((client) => {
    const serviceLogger = logger.child({ service: client.name })
    return {
      service: client.name,
      updatedNowPlayingTrack: updateNowPlaying(
        serviceLogger,
        client,
        logicalUnitTracks,
      ),
      scrobbledTrack: scrobbleTrack(serviceLogger, client, logicalUnitTracks),
    }
  })
}
