// Feature modules. Each exports:
//   meta            { id, label }
//   view(ctx)       -> HTML string for the route #<id>
//   mount(root,ctx) -> optional; bind events inside root after each render
//   items(ctx)      -> optional; timeline items it derives (same shape as rules-engine items)
// ctx is built by featureCtx() in app.js (today, persona, documents, helpers, toast, rerender, agent...).
import * as docs from "./docs.js";
import * as travel from "./travel.js";
import * as ask from "./ask.js";
import * as calendar from "./calendar.js";

export const FEATURES = { docs, travel, ask, calendar };
