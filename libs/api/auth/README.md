# api-auth

`@shelvio/api/auth` (`scope:api`, `type:util`): who a request acts for, for every module's controllers.

- `Actor` (`{ userId }`): the signed-in person every operation that acts for someone receives.
- `SessionGuard` and `CurrentActor`: protect a route and read its actor.
- `ActorResolver`: the injection token behind the guard. `IdentityModule` provides it (session cookie, sliding expiry) and exports it.

A `feature` library may depend only on `domain` and `util` libraries, so the guard lives here rather than in `@shelvio/api/identity/feature`. A module whose controllers use the guard imports the Identity module, which the API app passes in through its `forRootAsync({ imports })`.

```ts
@Controller('collections')
@UseGuards(SessionGuard)
export class CollectionsController {
  @Get()
  list(@CurrentActor() actor: Actor) { … }
}
```

`SessionGuard` answers 401 `auth.unauthenticated` without a live session. Permissions are checked inside the operations, never in guards.
