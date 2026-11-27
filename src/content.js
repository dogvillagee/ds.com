// All personal copy lives here so it's easy to edit without touching 3D code.
// Everything below is a first draft written for Daniel to replace with real details.

export const ME = {
  name: "Daniel",
  tagline: "I make small worlds: 3D scenes in Blender, live visuals in TouchDesigner, and homes for bees.",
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
    body: "Still alive. Use the Tweak window to water it and see how big it gets.",
  },
  jar: {
    title: "The honey jar",
    body: "From my own hives. Head to the Bees page to meet the colony.",
    link: { href: "/bees.html", label: "Visit the hives" },
  },
  lamp: {
    title: "The lamp",
    body: "Click it again to switch it on or off. Everything in here is low-poly, including the light cone.",
  },
  poster: {
    title: "The poster",
    body: "A fox I modelled in Blender. There are more on the Blender page, and you can spin every one of them.",
    link: { href: "/blender.html", label: "See the Blender work" },
  },
  window: {
    title: "The window",
    body: "Looks out on the planet. Change the time of day in the Tweak window.",
  },
  synth: {
    title: "The controller",
    body: "A MIDI controller that drives TouchDesigner. The knobs on the TouchDesigner page work the same way.",
    link: { href: "/touch.html", label: "Play with the visuals" },
  },
};

export const ABOUT_SECTIONS = [
  {
    title: "What I make",
    body: "Low-poly scenes and animals in Blender. Generative, noise-driven visuals in TouchDesigner that react to sound, a webcam or a mouse. And honey, with help from a few thousand bees.",
  },
  {
    title: "How I work",
    body: "I start with a shape I can describe in one sentence, block it in with as few polygons as possible, then add only what makes it read better. The same rule goes for code and for hives.",
  },
  {
    title: "Tools I reach for",
    list: ["Blender", "TouchDesigner", "GLSL", "Three.js", "Python", "A smoker and a hive tool"],
  },
];
