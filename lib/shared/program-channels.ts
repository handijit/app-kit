/**
 * Main's own channels of a program started by `@handijitcom/app-kit/program`'s `startProgram`,
 * without their schemas: what a program's preload exposes beside the session's, the updater's and
 * the subscription's channels, and what `createProgramClient` calls.
 */
const PROGRAM_CHANNELS = Object.freeze({
  invoke: Object.freeze({
    "program:invoke": true,
    "program:info": true,
    "program:trial": true,
    "program:restart": true,
    "program:features": true,
    "program:set-feature": true,
    "program:seen": true,
    "program:mark-seen": true,
    "backup:list": true,
    "backup:create": true,
    "backup:restore": true,
    "backup:settings": true,
    "backup:save-settings": true,
    "backup:choose-folder": true,
    "document:print": true,
    "document:save-pdf": true,
    "document:preview": true,
  } as const),
  events: Object.freeze({}),
});

export { PROGRAM_CHANNELS };
