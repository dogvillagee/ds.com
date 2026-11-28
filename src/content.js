// All personal copy lives here so it's easy to edit without touching 3D code.
// Everything below is a first draft written for Daniel to replace with real details.

export const ME = {
  name: "Daniel",
  tagline: "I make small worlds: 3D scenes in Blender, live visuals in TouchDesigner, pots on the wheel, and homes for bees.",
  email: "", // add a public contact address here to show the contact button
  links: [
    // { label: "Instagram", href: "https://instagram.com/..." },
    // { label: "GitHub", href: "https://github.com/..." },
  ],
};

// Each object in the About room opens one of these. Keys match the clickable props.
export const ROOM_NOTES = {
  computer: {
    title: "The desk",
    body: "Most nights end here. Blender on one side, TouchDesigner on the other, and a render bar that's always at 63%.",
  },
  books: {
    title: "The shelf",
    body: "Half 3D and shader references, half beekeeping manuals with honey on the pages.",
  },
  plant: {
    title: "The plant",
    body: "Still alive. Every click is a little water.",
  },
  jar: {
    title: "The honey jar",
    body: "From my own hives. Head to the Bees page to meet the colony.",
    link: { href: "bees.html", label: "Visit the hives" },
  },
  lamp: {
    title: "The lamp",
    body: "Click it to switch it on or off. Everything in here is low-poly, including the light cone.",
  },
  poster: {
    title: "The poster",
    body: "A fox I modelled in Blender. There are more on the Blender page, and you can spin every one of them.",
    link: { href: "blender.html", label: "See the Blender work" },
  },
  window: {
    title: "The window",
    body: "Looks out on the planet. Click it again and night falls.",
  },
  pot: {
    title: "The pot",
    body: "Thrown on the wheel, trimmed, glazed and fired. It holds pens now.",
    link: { href: "ceramics.html", label: "See the ceramics" },
  },
  synth: {
    title: "The controller",
    body: "A MIDI controller that drives TouchDesigner. Sound, a webcam or a mouse can drive the pieces on the TouchDesigner page.",
    link: { href: "touch.html", label: "See the visuals" },
  },
};

export const ABOUT_SECTIONS = [
  {
    title: "What I make",
    body: "Low-poly scenes and animals in Blender. Generative, noise-driven visuals in TouchDesigner that react to sound, a webcam or a mouse. Pots thrown on the wheel. And honey, with help from a few thousand bees.",
  },
  {
    title: "How I work",
    body: "I start with a shape I can describe in one sentence, block it in with as few polygons as possible, then add only what makes it read better. The same rule goes for code and for hives.",
  },
  {
    title: "Tools I reach for",
    list: ["Blender", "TouchDesigner", "GLSL", "Three.js", "Python", "A potter's wheel", "A smoker and a hive tool"],
  },
];

// Ceramics page. A template: swap in Daniel's real pieces. "shape" picks a profile from src/pages/ceramics.js.
export const CERAMICS = [
  { name: "Tall vase", shape: "vase", glaze: "#4F9DA6", note: "Celadon over stoneware. The first piece that came off the wheel without a wobble." },
  { name: "Breakfast bowl", shape: "bowl", glaze: "#E8E2D4", note: "Matte white outside, glossy inside. Holds exactly one portion of cereal." },
  { name: "Honey jar", shape: "jar", glaze: "#F2A900", note: "Amber glaze for the honey from the hives. The lid is the hard part." },
  { name: "Mug", shape: "mug", glaze: "#3A5A8C", note: "Speckled blue. Pulled handle, slightly too big for one hand." },
  { name: "Bud vase", shape: "bud", glaze: "#C96A4A", note: "Iron red. Small enough to throw off the hump." },
];

// ---------------------------------------------------------------- Daniel's own photos
// Drop image files into public/photos/<section>/ and list them here, e.g.
//   { src: "photos/blender/cathedral-nave.jpg", caption: "Nave interior, first lighting pass" },
// A section stays hidden while its list is empty.
export const BLENDER_PHOTOS = [];
export const CERAMICS_PHOTOS = [];
