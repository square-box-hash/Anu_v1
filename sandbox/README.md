# Code sandbox (Piston)

The Code panel in the app — and the model's `run_code` tool — run snippets in
[Piston](https://github.com/engineer-man/piston), an open-source code execution
engine. One Docker container, 60+ language runtimes (python, javascript,
typescript, **rust**, c, c++, go, java, ruby, php, bash, …), one job per
request in its own cgroup.

It does not run on Cloudzyro. The app's container there has 512 MB (2 GB with
Boost) and no Docker, so the engine lives on its own machine and the app calls
it over HTTP.

## What the app expects

| Setting | Value |
|---|---|
| Memory per job | 2 GB for the run stage and 2 GB for the compile stage (`PISTON_MEMORY_MB`, default 2048) |
| Largest file a job may write | 2 GB (`PISTON_MAX_FILE_SIZE`) |
| Run timeout | 15 s (`PISTON_RUN_TIMEOUT`, `PISTON_RUN_TIMEOUT_MS`) |
| Compile timeout | 30 s (`PISTON_COMPILE_TIMEOUT`, `PISTON_COMPILE_TIMEOUT_MS`) |
| Networking inside a job | off (Piston's default) |

A job is a fresh temp directory: files written by one run are gone after it.
There is no persistent workspace — that is Piston's design, not a setting.

## On the VPS

Needs: a Linux VPS with Docker, **cgroup v2** (cgroup v1 disabled), and at
least 2 vCPU / 4 GB RAM if you want the full 2 GB job limit plus headroom for
compilers. Open ports 80/443 (for the proxy); port 2000 stays on localhost.

```bash
git clone https://github.com/engineer-man/piston
cd piston
```

Start the API with the limits above — `docker compose up -d` with the
`sandbox/docker-compose.yml` beside this file, or directly:

```bash
docker run -d --name piston_api --privileged \
  -p 127.0.0.1:2000:2000 \
  -e PISTON_RUN_MEMORY_LIMIT=2147483648 \
  -e PISTON_COMPILE_MEMORY_LIMIT=2147483648 \
  -e PISTON_MAX_FILE_SIZE=2147483648 \
  -e PISTON_RUN_TIMEOUT=15000 \
  -e PISTON_COMPILE_TIMEOUT=30000 \
  -v /opt/piston:/piston \
  ghcr.io/engineer-man/piston
```

The API starts with no languages installed. Install the runtimes with the
Piston CLI (Node 15+):

```bash
cd cli && npm i && cd ..
node cli/index.js ppman install python javascript typescript rust c++ c go java ruby php bash
```

Check it:

```bash
curl http://127.0.0.1:2000/api/v2/runtimes
```

## Put it behind HTTPS

Piston has no authentication of its own. Put it behind a reverse proxy with a
token check (or at least IP allow-listing) before exposing it:

```
# Caddy example
sandbox.example.com {
    @noauth not header Authorization "Bearer CHANGE_ME"
    respond @noauth 401
    reverse_proxy 127.0.0.1:2000
}
```

## On the app (Cloudzyro)

Set these environment variables on the Anu_v1 site:

| Variable | Meaning |
|---|---|
| `PISTON_URL` | Base URL of your Piston instance, e.g. `https://sandbox.example.com` |
| `PISTON_TOKEN` | Optional; sent as `Authorization: Bearer …` (matches the proxy above) |
| `PISTON_MEMORY_MB` | Optional, default `2048` |
| `PISTON_RUN_TIMEOUT_MS` | Optional, default `15000` |
| `PISTON_COMPILE_TIMEOUT_MS` | Optional, default `30000` |

Without `PISTON_URL` the Code panel says the sandbox is not connected and the
model is not given the `run_code` tool — nothing else changes.

If Piston's own configured maximum is lower than a limit the app asks for,
Piston answers 400; the app then retries once with Piston's defaults, so a
stock install still works.
