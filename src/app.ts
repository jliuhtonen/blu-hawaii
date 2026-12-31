import pino from "pino"
import type { Logger } from "pino"
import { Subscription } from "rxjs"
import type { Configuration } from "./configuration.ts"
import { createLastFmApi, createLastFmScrobbleClient } from "./lastFm.ts"
import { createListenBrainzClient } from "./listenBrainz.ts"
import type { ScrobbleClient } from "./scrobbleClient.ts"
import { createScrobbler } from "./scrobbler.ts"
import { loadSessionToken } from "./session.ts"
import type { MaybeUnknown } from "./util.ts"

type AnyScrobbleClient = ScrobbleClient<
  MaybeUnknown<unknown>,
  MaybeUnknown<unknown>
>

const createLastFmClient = async (
  { apiKey, apiSecret }: NonNullable<Configuration["scrobble"]["lastFm"]>,
  sessionFilePath: string,
  logger: Logger,
): Promise<AnyScrobbleClient> => {
  const lastFm = createLastFmApi({
    apiKey,
    apiSecret,
    logger: logger.child({ component: "lastFm" }),
  })
  const sessionToken = await loadSessionToken(sessionFilePath)

  if (!sessionToken) {
    const errorMsg = "Unable to obtain session!"
    logger.error({ error: errorMsg })
    throw new Error(errorMsg)
  }

  return createLastFmScrobbleClient(lastFm, sessionToken)
}

export const createScrobbleClients = async (
  config: Configuration,
  logger: Logger,
): Promise<AnyScrobbleClient[]> => {
  const { lastFm, listenBrainz } = config.scrobble
  const clients: AnyScrobbleClient[] = []

  if (lastFm) {
    clients.push(
      await createLastFmClient(lastFm, config.session.filePath, logger),
    )
  }
  if (listenBrainz) {
    clients.push(
      createListenBrainzClient({
        ...listenBrainz,
        logger: logger.child({ component: "listenBrainz" }),
      }),
    )
  }

  return clients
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

  const outputs = await createScrobbler({
    config,
    logger,
    clients: await createScrobbleClients(config, logger),
  })

  const subscriptions = new Subscription()

  for (const { service, updatedNowPlayingTrack, scrobbledTrack } of outputs) {
    const serviceLogger = logger.child({ service })

    subscriptions.add(
      updatedNowPlayingTrack.subscribe((response) => {
        switch (response.type) {
          case "error":
            serviceLogger.error(response.error, response.message)
            return
          case "success":
            serviceLogger.info(
              response.result.value,
              "Updated now playing track",
            )
            return
        }
      }),
    )

    subscriptions.add(
      scrobbledTrack.subscribe((response) => {
        switch (response.type) {
          case "error":
            serviceLogger.error(response.error, response.message)
            return
          case "success":
            serviceLogger.info(response.result.value, "Scrobbled track")
            return
        }
      }),
    )
  }

  return subscriptions
}
