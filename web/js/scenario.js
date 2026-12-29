// Shareable page URLs. Version 3 defaults and ID formats are part of the sharing
// contract: bump VERSION if either changes so saved links never silently change meaning.
const VERSION = "3";
const defaults = Object.freeze({ press_level: "all", quality_group: "tier_1",
  browse_power: "france", browse_phase: "S1901M", search: "", sort_by: "frequency", rank_sparse: false, show_estimates: false, offset: 0, limit: 12 });
const powers = ["austria", "england", "france", "germany", "italy", "russia", "turkey"];
const phases = ["S1901M", "S1901R", "F1901M", "F1901R", "W1901A"];
const fields = Object.keys(defaults).filter((field) => field !== "limit");
const options = {
  press_level: ["all", "no_press", "press_with_msgs", "public_press"],
  quality_group: ["tier_1", "tiers_1_3"], browse_power: powers, sort_by: ["frequency", "mean_score"], browse_phase: phases,
};
const booleans = ["rank_sparse", "show_estimates"];
const TURN_ID = /^p1_[0-9a-f]{12}$/;

// Added by other sites when a link is shared; every other unknown key is an error.
const TRACKING = /^(utm_\w+|gclid|fbclid|msclkid)$/;

function fail(message) {
  throw new Error(`${message} Reset the page to start again.`);
}

function* settings(search) {
  const seen = new Set();
  for (const [key, value] of new URLSearchParams(search)) {
    if (TRACKING.test(key)) continue;
    if (seen.has(key)) fail("Invalid link: repeated setting.");
    seen.add(key);
    yield [key, value];
  }
}

function turnKey(key) {
  const [power, phase, extra] = key.split(".");
  return extra === undefined && powers.includes(power) && phases.includes(phase) ? [power, phase] : null;
}

function setting(key, value) {
  const invalid = (Object.hasOwn(options, key) && !options[key].includes(value))
    || (key === "search" && value.length > 80)
    || (booleans.includes(key) && !["true", "false"].includes(value))
    || (key === "offset" && (!/^\d+$/.test(value) || Number(value) > 100000));
  if (invalid) fail(`Invalid ${key} in this link.`);
  if (key === "offset") return Number(value);
  return booleans.includes(key) ? value === "true" : value;
}

function apply(state, key, value) {
  const turn = turnKey(key);
  if (key === "v") {
    if (value !== VERSION) fail("Unsupported link version.");
  } else if (turn) {
    if (!TURN_ID.test(value)) fail("Invalid turn in this link.");
    state.phase_selections[turn[0]] ??= {};
    state.phase_selections[turn[0]][turn[1]] = value;
  } else if (fields.includes(key)) {
    state[key] = setting(key, value);
  } else {
    fail("Invalid link: unknown setting.");
  }
}

function parse(search) {
  const state = { ...defaults, phase_selections: {} };
  for (const [key, value] of settings(search)) apply(state, key, value);
  return state;
}

function serialize(state) {
  const params = new URLSearchParams({ v: VERSION });
  for (const field of fields) {
    if (state[field] !== defaults[field]) params.set(field, state[field]);
  }
  for (const power of powers) {
    for (const phase of phases) {
      const id = state.phase_selections[power]?.[phase];
      if (id) params.set(`${power}.${phase}`, id);
    }
  }
  return params.size === 1 ? "" : `?${params}`;
}

export const ScenarioUrl = { defaults, parse, serialize };

const matchupDefaults = Object.freeze({ power_a: "england", power_b: "france", rank_by: "frequency", top_k: 3,
  press_level: "all", quality_group: "tier_1" });
const matchupOptions = { power_a: powers, power_b: powers, rank_by: options.sort_by, top_k: ["2", "3", "4", "5"],
  press_level: options.press_level, quality_group: options.quality_group };

function parseMatchup(search) {
  const state = { ...matchupDefaults };
  for (const [key, value] of settings(search)) {
    if (!Object.hasOwn(matchupOptions, key)) fail("Invalid link: unknown setting.");
    if (!matchupOptions[key].includes(value)) fail(`Invalid ${key} in this link.`);
    state[key] = key === "top_k" ? Number(value) : value;
  }
  if (state.power_a === state.power_b) fail("Invalid link: choose two different countries.");
  return state;
}

function serializeMatchup(state) {
  const params = new URLSearchParams();
  for (const [field, value] of Object.entries(state)) if (value !== matchupDefaults[field]) params.set(field, value);
  return params.size ? `?${params}` : "";
}

export const MatchupUrl = { defaults: matchupDefaults, parse: parseMatchup, serialize: serializeMatchup };
