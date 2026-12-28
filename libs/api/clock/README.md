# api-clock

`@shelvio/api/clock` (`scope:api`, `type:util`): the clock seam. Code that compares or stores times (session expiry, the daily job runner) takes a `Clock` instead of calling `new Date()`, so tests can move time.

- `Clock`: `{ now(): Date }`.
- `systemClock`: the real time. The API app provides it as `CLOCK` (`apps/api/src/app/clock.ts`), and HTTP tests replace that provider.
- `withDeadline(ms, work)`, `unlessAborted(signal, work)` and `sleep(ms, signal?)`: waits and timeouts for calls to other services, on timers rather than on the `Clock`. Test them with Vitest's fake timers.
- `@shelvio/api/clock/testing`: `FakeClock`, which stands still at a fixed instant until a test calls `advance(ms)`. Import it from spec files only.
