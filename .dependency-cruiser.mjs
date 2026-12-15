import { library } from "@handijitcom/config/dependency-cruiser";

// The same layers as eslint.config.mjs, checked on the resolved paths: an entry reaches another
// only by its published name (which tsconfig paths point back at the barrel), the pure entry
// stays off React and the DOM, the main entry off React, and nothing reaches a dev-only
// dependency or the tests.
const config = library({
  layers: {
    index: { path: "^lib/(index\\.ts$|shared/|types/)", environment: "shared" },
    main: { environment: "main" },
    program: { environment: "main" },
    preload: { path: "^lib/preload\\.ts$", environment: "preload" },
    react: { environment: "renderer" },
    "program-react": { environment: "renderer" },
    records: { environment: "renderer" },
  },
  // The entry barrels are what consumers import; nothing in lib/ imports them by path.
  entries: [
    "^lib/(index|react|main|program|preload|records|program-react)\\.ts$",
  ],
});

// 3.0: /react (and /records over it) draws without a program, so a domain's screens or a web
// panel install no Electron, subscription or program logo; a program's frame and hooks are
// /program-react's.
config.forbidden.push({
  name: "react-no-program-peers",
  comment:
    "The react and records entries stay free of Electron, the subscription and the program logo: put a program's React in lib/program-react.",
  severity: "error",
  from: { path: "^lib/(react|records)(\\.ts$|/)" },
  to: {
    path: [
      "@handijitcom/(electron|subscription|program-identity)",
      "^lib/program-react(\\.ts$|/)",
    ],
  },
});

export default config;
