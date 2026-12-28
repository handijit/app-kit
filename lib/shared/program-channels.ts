/**
 * Main's own channels of a program started by `@handijitcom/app-kit/program`'s `startProgram`,
 * without their schemas: what a program's preload exposes beside the updater's and the license's
 * channels, and what `createProgramClient` calls.
 */
const PROGRAM_CHANNELS = Object.freeze({
  invoke: Object.freeze({
    "program:invoke": true,
    "program:info": true,
    "program:seen": true,
    "program:mark-seen": true,
    "program:unsaved": true,
    "program:text-size": true,
    "program:set-text-size": true,
    "backup:list": true,
    "backup:sound": true,
    "backup:create": true,
    "backup:start-over": true,
    "backup:restore": true,
    "backup:erase-summary": true,
    "backup:erase-all": true,
    "backup:settings": true,
    "backup:save-settings": true,
    "backup:choose-folder": true,
    "encryption:state": true,
    "encryption:confirm-code": true,
    "encryption:unlock": true,
    "encryption:retry": true,
    "encryption:renew-code": true,
    "encryption:cancel-renewal": true,
    "document:print": true,
    "document:save-pdf": true,
    "document:preview": true,
    "external:whatsapp": true,
    "outputs:render": true,
    "outputs:excel": true,
    "outputs:save-file": true,
    "transfer:export-excel": true,
    "transfer:read-sheet": true,
    "transfer:read-text": true,
  } as const),
  // `changed` (8.14): another window of the program wrote; what is on screen is read again.
  // `wrote` (8.34): this window did; its screens read their own writes, the shell's figures do here.
  events: Object.freeze({
    "program:changed": true,
    "program:wrote": true,
  } as const),
});

export { PROGRAM_CHANNELS };
