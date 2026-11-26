// Emberline Firewatch — configuration: world, aircraft, missions, palettes.
// One job: every tunable number in one place. No other file hard-codes these.
(function () {
  "use strict";
  var EF = window.EF || (window.EF = {});

  EF.Config = {
    title: "Emberline Firewatch",
    callsign: "EMBERLINE 7",
    worldSize: 3600,          // world is worldSize x worldSize metres, centred on 0,0
    waterLevel: 4,            // terrain below this is lake water
    seed: 20760726,

    // --- aircraft (single-engine airtanker / spotter) ---
    aircraft: {
      maxSpeed: 78,           // m/s at full throttle (~152 kt)
      cruiseSpeed: 55,
      stallSpeed: 30,         // below this the nose drops
      accel: 14,              // m/s^2 toward throttle target speed
      drag: 0.35,             // extra drag at high speed
      climbRate: 9.5,         // m/s at full climb, scaled by speed
      pitchAuthority: 0.55,   // rad/s elevator
      rollAuthority: 1.15,    // rad/s aileron
      maxBank: 1.05,          // rad (~60 deg)
      turnFactor: 0.0052,     // heading rate per bank * speed
      fuelCapacity: 100,      // percent
      fuelBurn: 1.15,         // %/s at full throttle (about 9 min full)
      tankCapacity: 100,      // water, percent
      dropRate: 45,           // %/s while dropping
      scoopRate: 30,          // %/s while scooping
      damagePerHardLanding: 45
    },

    // --- places (x east, z south, metres) ---
    lake: { x: -950, z: -650, r: 330 },
    runway: {
      x: 650, z: 850, heading: 0, length: 540, width: 28,
      elevation: 92, name: "Emberline Mesa Strip"
    },
    towers: [
      { id: "T1", name: "Cedar Ridge Lookout", x: -350, z: 1050 },
      { id: "T2", name: "Kestrel Peak Lookout", x: 1150, z: -250 }
    ],
    fireSpots: [
      { id: "F1", x: -200, z: -300 },
      { id: "F2", x: 300, z: 200 },
      { id: "F3", x: -700, z: 500 },
      { id: "F4", x: 900, z: 600 },
      { id: "F5", x: 100, z: -900 },
      { id: "F6", x: -1100, z: 100 }
    ],

    // --- missions: different goals each sortie ---
    missions: [
      {
        id: "m1", name: "First Light Patrol", timeOfDay: "morning",
        fuel: 100, water: 0,
        brief: "Three smoke columns were reported at dawn. Fly through each marker ring to confirm the fire's position. No water on board — this is eyes only.",
        objectives: [
          { kind: "mark", fire: "F1", text: "Mark smoke over Pine Hollow" },
          { kind: "mark", fire: "F2", text: "Mark smoke over Miller Creek" },
          { kind: "mark", fire: "F3", text: "Mark smoke over Cedar Ridge" }
        ]
      },
      {
        id: "m2", name: "Line Drop", timeOfDay: "midday",
        fuel: 100, water: 100,
        brief: "Two fire fronts are running. Drop water on both. Your tank refills with a low scoop run over Emberline Lake — keep your speed between 35 and 65 m/s and your floats almost in the water.",
        objectives: [
          { kind: "douse", fire: "F2", text: "Douse the Miller Creek front" },
          { kind: "douse", fire: "F4", text: "Douse the Ashford Ridge front" }
        ]
      },
      {
        id: "m3", name: "Tower Supply", timeOfDay: "afternoon",
        fuel: 90, water: 0,
        brief: "Both lookout towers are cut off by smoke. Drop a supply crate on each tower pad — slow, below 55 m/s, and low, under 120 m above the tower. Crates are dropped with SPACE.",
        objectives: [
          { kind: "supply", tower: "T1", text: "Supply Cedar Ridge Lookout" },
          { kind: "supply", tower: "T2", text: "Supply Kestrel Peak Lookout" }
        ]
      },
      {
        id: "m4", name: "Night Ember Run", timeOfDay: "night",
        fuel: 55, water: 100,
        brief: "Night run. Two fires are glowing on the north ridges and the wind is turning. Kill both, then land by the runway lights before the fuel gauge reads empty. There is no second chance at night.",
        objectives: [
          { kind: "douse", fire: "F5", text: "Douse the North Hollow fire" },
          { kind: "douse", fire: "F6", text: "Douse the West Ridge fire" },
          { kind: "land", text: "Land on Emberline Mesa Strip" }
        ]
      }
    ],

    // --- sky / light per time of day ---
    skies: {
      morning:   { top: "#7fb2e0", mid: "#cfe4f2", bot: "#e8d9b0", fog: "#cfe0ea", sun: "#ffd98a", sunX: 0.72, sunY: 0.20, ambient: 1.0 },
      midday:    { top: "#4f9be0", mid: "#a8d0f0", bot: "#dcecc8", fog: "#bcd6e8", sun: "#fff3c0", sunX: 0.68, sunY: 0.10, ambient: 1.0 },
      afternoon: { top: "#5d8fd0", mid: "#e8b878", bot: "#f2c98f", fog: "#d8c49a", sun: "#ff9a4d", sunX: 0.16, sunY: 0.30, ambient: 0.95 },
      night:     { top: "#0a1230", mid: "#1c2a55", bot: "#3a2a4a", fog: "#232c4e", sun: "#e8ecff", sunX: 0.8, sunY: 0.16, ambient: 0.55 }
    },

    // --- scoring ---
    score: {
      markRing: 100, douseFire: 250, supplyHit: 150, landBonus: 200,
      accuracyBonus: 100, timeBonusPerSecond: 1, crashPenalty: 0
    },

    // --- feel ---
    wind: { x: 3.5, z: 1.2, gustAmp: 2.2, gustPeriod: 9 },
    viewDistance: 1150,
    treeCount: 1400
  };
})();
