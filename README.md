# blu-hawaii 🍹

[![blu-hawaii CI](https://github.com/jliuhtonen/blu-hawaii/actions/workflows/blu-hawaii.yml/badge.svg)](https://github.com/jliuhtonen/blu-hawaii/actions/workflows/blu-hawaii.yml)

blu-hawaii enables you to scrobble what music you are playing on your [BluOS player](https://bluos.io/) like Bluesound Node to Last.fm or [ListenBrainz](https://listenbrainz.org). It is intended to run in the background on a server-like computer that can access the BluOS player. To scrobble to Last.fm you will currently need your own set of Last.fm API keys. If you don't have an API key and secret, you can [create API credentials on Last.fm](https://www.last.fm/api/account/create).

A [docker image](https://hub.docker.com/r/jliuhtonen/blu-hawaii/) is available on Dockerhub.

## Service discovery

If you do not provide ip address and port of your BluOS player, blu-hawaii will try to discover all players on the network using Lenbrook Service Discovery Protocol (LSDP) that is based on UDP broadcast. This requires that your BluOS players are reachable in the same network as the computer running blu-hawaii. For the service discovery to work, blu-hawaii needs to be able to listen for UDP broadcast traffic to port `11430`, be sure to open it from your firewall if you want to use this feature.

If you cannot use service discovery, you can always find out the IP address of your BluOS player from the BluOS app. The port is usually `11000`.

## Configuration

blu-hawaii supports configuration with the following environment variables:

- `LOG_LEVEL` output log level, see [Pino documentation](https://github.com/pinojs/pino/blob/master/docs/api.md#levels)
- `LOG_DEST` path to a logfile or `stdout` for, you know, standard out
- `BLUOS_IP` IP address of your BluOS player (optional if not using service discovery)
- `BLUOS_PORT` Port where BluOS Custom Integration API resides, this is usually `11000` (optional if not using service discovery)
- `SCROBBLE_SERVICES` Where to scrobble: `lastfm` (default), `listenbrainz`, or both as `lastfm,listenbrainz`
- `LAST_FM_API_KEY` Your Last.fm API key (only when scrobbling to Last.fm)
- `LAST_FM_API_SECRET` Your Last.fm API secret (only when scrobbling to Last.fm)
- `SESSION_FILE_PATH` Path to file where blu-hawaii should store the Last.fm session token in a file
- `LISTENBRAINZ_TOKEN` Your ListenBrainz user token (only when scrobbling to ListenBrainz)
- `LISTENBRAINZ_URL` ListenBrainz API root including the version path, defaults to `https://api.listenbrainz.org/1`

You can also use a `.env` file. See [configuration.ts](src/configuration.ts) for all the details.

### ListenBrainz

To scrobble to ListenBrainz instead of Last.fm, set `SCROBBLE_SERVICES=listenbrainz` and set `LISTENBRAINZ_TOKEN` to the user token shown on your [ListenBrainz settings page](https://listenbrainz.org/settings/). No login step is needed, and the Last.fm variables can be left out.

To scrobble to both, set `SCROBBLE_SERVICES=lastfm,listenbrainz` along with the variables of each service. Every track is sent to each service separately, so a failure at one does not affect the other. If your ListenBrainz account imports listens from Last.fm, turn that off first, or you will get duplicates.

`LISTENBRAINZ_URL` lets you point blu-hawaii at another server that implements the ListenBrainz `submit-listens` API, such as [Koito](https://github.com/gabehf/Koito) or the ListenBrainz endpoint of [multi-scrobbler](https://github.com/FoxxMD/multi-scrobbler). These should be compatible in principle, but only ListenBrainz itself has been tested. The URL must include the API version path, which is `/1` on ListenBrainz.

## Installing

You can install blu-hawaii from Dockerhub:

```
docker pull jliuhtonen/blu-hawaii:latest
```

Or with npm:

```
npm install -g @jliuhtonen/blu-hawaii
```

## Running

The login described here is only for Last.fm. ListenBrainz needs no login step.

On the first run with Last.fm, you need to approve the login in Last.fm UI. To start this process, run blu-hawaii with the command line argument "login".

```
Please approve the Last.fm API client at https://www.last.fm/api/auth/?api_key=xxx&token=yyy
Then type 'yes' followed by return to continue:
```

Copy the url provided and paste into your browser to approve. Then return to the shell session and enter 'yes', as instructed. On subsequent runs blu-hawaii can run unattended unless access is revoked from Last.fm or the session file gets removed.

So if you are running the process inside a container, for example, it is a good idea to run the container in an interactive mode on the first run.

### Running in container

There is a [Containerfile](Containerfile) for building and running blu-hawaii containerized and the image is released to [Dockerhub](https://hub.docker.com/r/jliuhtonen/blu-hawaii/).

To run the container in a production like setting, you'd want to do something like this

```
podman run --replace -d --name=blu-hawaii --network=host --mount type=volume,src=blu-hawaii-home,dst=/home/blu-hawaii --mount type=volume,src=blu-hawaii-logs,dst=/var/log/blu-hawaii -e LAST_FM_API_KEY=xxx -e LAST_FM_API_SECRET=yyy docker.io/jliuhtonen/blu-hawaii:latest
```
or
````
sudo docker run -it  --network=host -v /volume1/docker/blu-hawaii:/home/blu-hawaii -v /volume1/docker/bh-logs:/var/log/blu-hawaii -e LAST_FM_API_KEY=xxx -e LAST_FM_API_SECRET=yyy docker.io/jliuhtonen/blu-hawaii:latest
````

For ListenBrainz, replace the two `LAST_FM_*` variables with `-e SCROBBLE_SERVICES=listenbrainz -e LISTENBRAINZ_TOKEN=xxx`. To scrobble to both, keep them and add `-e SCROBBLE_SERVICES=lastfm,listenbrainz -e LISTENBRAINZ_TOKEN=xxx`.

_Note that this uses the host network mode to be able to receive UDP broadcast traffic needed for LSDP discovery! You might want to disable service discovery and specify IP and port instead in some settings._

## Releasing

To release a new version, do the following:

```
npm version [major|minor|patch]
git push && git push --tags
npm run release
```
