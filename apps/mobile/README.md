# Mobile App

This package contains the Expo application for PureLock.

## Structure

```text
app/              Expo Router entrypoints only
src/components/   Shared reusable UI
src/features/     Feature-owned screens and logic
src/services/     Storage and service boundaries
src/state/        App-wide providers and state
src/theme/        Tokens, palettes, and theme hooks
assets/           Static assets
server/           Static preview server for build output
```

## Working Rule

- Put new route files in `app/` only when Expo Router requires them.
- Put actual screen implementations in `src/features/<feature>/`.
- Put reusable UI in `src/components/`.
- Put persistence and environment-facing logic in `src/services/`.
- Put app-wide context and providers in `src/state/`.

This keeps the router small and the product code discoverable.
