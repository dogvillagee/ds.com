// Copy for the Bees page. HIVES is a template: swap in Daniel's real hives.

export const HIVES = [
  { name: "Hive one", kind: "Langstroth, two brood boxes", model: "hive", note: "The busy one. First to need a super every spring." },
  { name: "Hive two", kind: "Langstroth, single brood box", model: "hive", note: "Calm temperament, great for showing friends a frame." },
  { name: "The skep", kind: "Straw skep, decorative", model: "skep", note: "Not for keeping bees in any more. It's here because it looks the part." },
];

// General beekeeping calendar for a temperate, northern-hemisphere climate.
export const SEASONS = [
  {
    name: "Spring", months: "March to May", color: "#B7E07A",
    summary: "The colony builds up fast as the first flowers open. The job is giving them room before they decide to swarm.",
    jobs: ["First full inspection on a warm, still day", "Check the queen is laying a good brood pattern", "Add supers before the boxes get crowded", "Watch for queen cells: they mean swarm plans"],
  },
  {
    name: "Summer", months: "June to August", color: "#FFC53D",
    summary: "Peak population and the main honey flow. Inspections every week or so, and a lot of lifting.",
    jobs: ["Keep adding supers as they fill", "Make sure there is water nearby", "Harvest capped frames late in the flow", "Count varroa mites after harvest"],
  },
  {
    name: "Autumn", months: "September to November", color: "#E07A2F",
    summary: "The colony shrinks and gets ready for winter. Stores and mite levels decide whether it makes it to spring.",
    jobs: ["Treat for varroa if counts are high", "Feed syrup if the hive feels light", "Fit mouse guards and reduce the entrance", "Strap hives down before winter storms"],
  },
  {
    name: "Winter", months: "December to February", color: "#A9C8DE",
    summary: "Bees cluster around the queen and shiver to stay warm. The best thing to do is leave them alone.",
    jobs: ["Heft the hive now and then to check its weight", "Keep entrances clear of dead bees and snow", "Clean and repair spare equipment", "Plan next year's hives"],
  },
];

export const FACTS = [
  { q: "How much honey does one bee make?", a: "About a twelfth of a teaspoon in her whole life." },
  { q: "How do bees tell each other where flowers are?", a: "The waggle dance. The angle points the way relative to the sun; the length of the waggle says how far." },
  { q: "How many bees live in one hive?", a: "Around 20,000 in winter and 50,000 or more at the peak of summer." },
  { q: "How fast does the queen lay?", a: "Up to around 1,500 eggs a day in spring." },
  { q: "Why hexagons?", a: "They tile with no gaps and hold the most honey for the least wax." },
  { q: "How fast do their wings beat?", a: "Roughly 200 to 230 times a second. That's the buzz." },
];

// ---------------------------------------------------------------- Daniel's own photos and drawings
// Drop files into public/photos/bees/ and list them, e.g.
//   { src: "photos/bees/frame-check.jpg", caption: "Frame of capped honey, July" },
// A section stays hidden while its list is empty.
export const HIVE_PHOTOS = [];   // the hives, the bees, the honey
export const HIVE_CAD = [];      // AutoCAD drawings and AutoCAD 3D renders of the custom hive
