import pino from "pino"
import type { Logger } from "pino"
import type { Configuration } from "./configuration.ts"
import { createLastFmApi, createLastFmScrobbleClient } from "./lastFm.ts"
import { createListenBrainzClient } from "./listenBrainz.ts"
import type { ScrobbleClient } from "./scrobbleClient.ts"
import { createScrobbler } from "./scrobbler.ts"
import { loadSessionToken } from "./session.ts"
import type { MaybeUnknown } from "./util.ts"

export const createScrobbleClient = async (
  config: Configuration,
  logger: Logger,
): Promise<ScrobbleClient<MaybeUnknown<unknown>, MaybeUnknown<unknown>>> => {
  if (config.scrobble.service === "listenbrainz") {
    return createListenBrainzClient({
      url: config.scrobble.url,
      token: config.scrobble.token,
      logger: logger.child({ component: "listenBrainz" }),
    })
  }

  const lastFm = createLastFmApi({
    apiKey: config.scrobble.apiKey,
    apiSecret: config.scrobble.apiSecret,
    logger: logger.child({ component: "lastFm" }),
  })
  const sessionToken = await loadSessionToken(config.session.filePath)

  if (!sessionToken) {
    const errorMsg = "Unable to obtain session!"
    logger.error({ error: errorMsg })
    throw new Error(errorMsg)
  }

  return createLastFmScrobbleClient(lastFm, sessionToken)
}

export const createApp = async (config: Configuration) => {
  const logger = pino(
    {
      level: config.log.level,
      name: "blu-hawaii",
    },
    pino.destination(
      config.log.destination.type === "stdout"
        ? 0
        : config.log.destination.path,
    ),
  )

  const { updatedNowPlayingTrack, scrobbledTrack } = await createScrobbler({
    config,
    logger,
    client: await createScrobbleClient(config, logger),
  })

  const subscriptions = updatedNowPlayingTrack.subscribe((response) => {
    switch (response.type) {
      case "error":
        logger.error(response.error, response.message)
        return
      case "success":
        logger.info(response.result.value, "Updated now playing track")
        return
    }
  })

  subscriptions.add(
    scrobbledTrack.subscribe((response) => {
      switch (response.type) {
        case "error":
          logger.error(response.error, response.message)
          return
        case "success":
          logger.info(response.result.value, "Scrobbled track")
          return
      }
    }),
  )

  return subscriptions
}
