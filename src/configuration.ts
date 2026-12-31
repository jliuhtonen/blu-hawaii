import { z } from "zod"

type LoggingDestination =
  | {
      type: "stdout"
    }
  | {
      type: "file"
      path: string
    }

const stringToLoggingDestination = (str: string): LoggingDestination => {
  if (str === "stdout") {
    return {
      type: "stdout",
    }
  } else {
    return {
      type: "file",
      path: str,
    }
  }
}

const configuration = z.object({
  log: z.object({
    level: z.string().default("info"),
    destination: z
      .string()
      .default("stdout")
      .transform(stringToLoggingDestination),
  }),
  bluOs: z
    .object({
      ip: z.string(),
      port: z.string().transform(Number),
    })
    .optional(),
  players: z
    .array(
      z.object({
        ip: z.string(),
        port: z.number(),
      }),
    )
    .optional(), // For testing multiple players
  scrobble: z.object({
    lastFm: z
      .object({
        apiKey: z.string(),
        apiSecret: z.string(),
      })
      .optional(),
    listenBrainz: z
      .object({
        // z.httpUrl() would reject localhost, IP addresses and bare host names
        url: z
          .url({ protocol: /^https?$/ })
          .default("https://api.listenbrainz.org/1")
          .transform((url) => url.replace(/\/+$/, "")),
        // Visible ASCII only: a control character makes fetch reject the
        // Authorization header with an error that quotes the whole token
        token: z
          .string()
          .trim()
          .regex(/^[\x21-\x7e]+$/),
      })
      .optional(),
  }),
  session: z.object({
    filePath: z.string().default(".blu-hawaii-session"),
  }),
})

export type Configuration = z.infer<typeof configuration>

// Parsed under the name of the variable, so that an error points at it
const scrobbleServices = z.object({
  SCROBBLE_SERVICES: z.array(z.enum(["lastfm", "listenbrainz"])).min(1),
})

const parseServices = (value: string) =>
  scrobbleServices.parse({
    SCROBBLE_SERVICES: value
      .split(",")
      .map((service) => service.trim())
      .filter((service) => service !== ""),
  }).SCROBBLE_SERVICES

export const parseConfiguration = (
  source: Partial<Record<string, string>>,
): Configuration => {
  const services = parseServices(source["SCROBBLE_SERVICES"] || "lastfm")

  return configuration.parse({
    log: {
      level: source["LOG_LEVEL"],
      destination: source["LOG_DEST"],
    },
    logLevel: source["LOG_LEVEL"],
    bluOs:
      (source["BLUOS_IP"] && {
        ip: source["BLUOS_IP"],
        port: source["BLUOS_PORT"],
      }) ||
      undefined,
    scrobble: {
      ...(services.includes("lastfm") && {
        lastFm: {
          apiKey: source["LAST_FM_API_KEY"],
          apiSecret: source["LAST_FM_API_SECRET"],
        },
      }),
      ...(services.includes("listenbrainz") && {
        listenBrainz: {
          url: source["LISTENBRAINZ_URL"] || undefined,
          token: source["LISTENBRAINZ_TOKEN"],
        },
      }),
    },
    session: {
      filePath: source["SESSION_FILE_PATH"],
    },
  })
}
