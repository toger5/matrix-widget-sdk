# matrix-widget-logging

**Responsibility:** the logger the bindings install. All crates of this repository log through the
Rust [`log`](https://docs.rs/log) facade; a Rust application brings its own logger, the bindings
(`matrix-widget-host-driver` via UniFFI, `matrix-widget-sdk` via wasm-bindgen) install this one.

## How to turn it on

| you use | entry point | default without a call | records go to |
|---|---|---|---|
| widget, JavaScript (`matrix-widget-sdk` wasm) | `initLogging(level, filter?)` | `warn` | browser console |
| host, JavaScript (`widget-host-bindings`) | `setupLogging(LogConfig.create({ level }))` | `warn` | browser console, and a `LogSink` |
| host, Kotlin / Swift / Python | `setupLogging(LogConfig(level = ...))` | silent | logcat (tag `matrix-widget`) on Android, the unified log on iOS, stderr elsewhere, and a `LogSink` |
| any crate from Rust | your own logger (`env_logger`, `tracing-log`, ...) | silent | wherever that logger writes |
| compat wrapper page | `log_level=<level>` query parameter | `warn` | browser console, prefix `[widget-compat-wrapper]` |

A native host is silent until it calls `setupLogging` (a library does not claim the process-wide
logger unasked); a Rust logger the app installed first is kept.

## Levels

| level | what |
|---|---|
| `error` | a bug in this SDK |
| `warn` | something was dropped or refused: a rejected message, a missing capability, a failed backend call, a timeout, a callback that threw |
| `info` | the lifecycle: ready, capabilities requested / approved / revoked / used up |
| `debug` | one line per message: action, kind and request id, never the body |
| `trace` | the message bodies; credentials (OpenID and LiveKit tokens, TURN passwords) are `"<redacted>"` |

## Filter and sink

`filter` overrides the level per target in `RUST_LOG` syntax; targets are module paths matched by
prefix (`matrix_widget_host_driver`, `matrix_widget_host_backend_interface`, `matrix_widget_sdk`).

```js
import { LogConfig, LogLevel, setLogSink, setupLogging } from "@matrix-widget-sdk/host";
setupLogging(LogConfig.create({ level: LogLevel.Info, filter: "matrix_widget_host_driver::driver=trace" }));
setLogSink({ log: (record) => rageshake.append(`${record.target}: ${record.message}`) });   // optional
```

A `LogSink` receives every record that passes the filter; `writeToSystem = false` keeps them out of
the platform log. On native platforms the sink runs on one dedicated thread and records are dropped
(counted by `droppedLogRecordCount()`) when it cannot keep up. `clearLogSink()` removes it;
`logEvent(level, target, message)` writes a line of your own.
