// GLOBAL STAGE EXPANSION — 16 Iconic International Battlegrounds (Asia, Europe, World Wonders)
// Cleanly merged into STAGES for 34 total playable U.S. + Global stages!

export const GLOBAL_STAGES = [
  // ==================== ASIA (5) ====================
  {
    id: 'tokyo_shibuya', name: 'TOKYO SHIBUYA & SHUTO', region: 'ASIA',
    subtitle: 'SHUTO EXPRESSWAY & SCRAMBLE • TOKYO, JAPAN',
    badge: '4 BREAKABLE LAYERS!', bgm: 'tokyo_shibuya', material: 'concrete',
    thumb: './assets/stages/dallas_l3.png', thumbFilter: 'hue-rotate(-72deg) saturate(1.55)',
    layers: [
      { level: 3, name: 'L3: SHUTO EXPRESSWAY SKYWAY', imgKey: 'dallas_l5', hp: 110, filter: 'hue-rotate(-72deg) saturate(1.55)' },
      { level: 2, name: 'L2: NEON BILLBOARD OVERPASS', imgKey: 'dallas_l3', hp: 110, filter: 'hue-rotate(-65deg) saturate(1.6)' },
      { level: 1, name: 'L1: SHIBUYA SCRAMBLE CROSSING', imgKey: 'dallas_l2', hp: 110, filter: 'hue-rotate(-55deg) saturate(1.45)' },
      { level: 0, name: 'L0: YAMANOTE SUBWAY VAULT', imgKey: 'dallas_l0', hp: 0, filter: 'hue-rotate(-50deg) saturate(1.4)' },
    ],
  },
  {
    id: 'mt_fuji', name: 'MOUNT FUJI & SHINKANSEN', region: 'ASIA',
    subtitle: 'CHERRY BLOSSOM OVERLOOK • HONSHU, JAPAN',
    badge: 'BLOSSOMS + STEAM', bgm: 'yellowstone', material: 'concrete',
    hasGeyser: true, thumb: './assets/stages/yellowstone.png', thumbFilter: 'hue-rotate(-25deg) saturate(1.18)',
    layers: [
      { level: 0, name: 'FUJI FIVE LAKES BOARDWALK', imgKey: 'yellowstone', hp: 0, filter: 'hue-rotate(-25deg) saturate(1.18)' },
    ],
  },
  {
    id: 'great_wall', name: 'GREAT WALL OF CHINA', region: 'ASIA',
    subtitle: 'MUTIANYU DRAGON RIDGE • BEIJING, CHINA',
    badge: 'SUNSET BATTLEMENTS', bgm: 'grand_canyon', material: 'concrete',
    thumb: './assets/stages/grand_canyon.png', thumbFilter: 'hue-rotate(32deg) saturate(1.05)',
    layers: [
      { level: 0, name: 'GREAT WALL WATCHTOWER', imgKey: 'grand_canyon_floor', hp: 0, filter: 'hue-rotate(30deg) saturate(1.05) brightness(1.05)' },
    ],
  },
  {
    id: 'dubai_burj', name: 'BURJ KHALIFA SPIRE', region: 'ASIA',
    subtitle: '163RD FLOOR SKY SPIRE • DUBAI, UAE',
    badge: '4 BREAKABLE LAYERS!', bgm: 'dubai_burj', material: 'glass',
    thumb: './assets/stages/grand_canyon.png', thumbFilter: 'hue-rotate(195deg) saturate(1.25)',
    layers: [
      { level: 3, name: 'L3: 2,717-FT SKY SPIRE', imgKey: 'grand_canyon', hp: 110, filter: 'hue-rotate(195deg) saturate(1.25)' },
      { level: 2, name: 'L2: CLOUD GLASS LOUNGE', imgKey: 'dallas_l5', hp: 110, filter: 'hue-rotate(25deg) saturate(1.25)' },
      { level: 1, name: 'L1: GOLDEN FOUNTAIN DECK', imgKey: 'hoover_crest', hp: 110, filter: 'hue-rotate(-22deg) saturate(1.3)' },
      { level: 0, name: 'L0: DUBAI MALL TURBINE ATRIUM', imgKey: 'hoover_turbine', hp: 0, filter: 'hue-rotate(-30deg) brightness(1.1)' },
    ],
  },
  {
    id: 'seoul_gangnam', name: 'SEOUL GANGNAM SKY', region: 'ASIA',
    subtitle: 'HANGANG BRIDGE & NAMSAN • SEOUL, SOUTH KOREA',
    badge: '2 BREAKABLE LAYERS!', bgm: 'golden_gate', material: 'steel',
    thumb: './assets/stages/golden_gate.png', thumbFilter: 'hue-rotate(-85deg) saturate(1.4)',
    layers: [
      { level: 1, name: 'L1: NEON HANGANG SKYWAY', imgKey: 'golden_gate', hp: 120, filter: 'hue-rotate(-85deg) saturate(1.4)' },
      { level: 0, name: 'L0: MIDNIGHT GANGNAM UNDERPASS', imgKey: 'dallas_l0', hp: 0, filter: 'hue-rotate(-75deg) saturate(1.45)' },
    ],
  },

  // ==================== EUROPE (5) ====================
  {
    id: 'paris_eiffel', name: 'EIFFEL TOWER PARIS', region: 'EUROPE',
    subtitle: 'CHAMP DE MARS & SEINE • PARIS, FRANCE',
    badge: '3 BREAKABLE LAYERS!', bgm: 'paris_eiffel', material: 'steel',
    thumb: './assets/stages/golden_gate.png', thumbFilter: 'hue-rotate(18deg) saturate(1.15)',
    layers: [
      { level: 2, name: 'L2: IRON SUMMIT DECK (906 FT)', imgKey: 'golden_gate', hp: 115, filter: 'hue-rotate(20deg) saturate(1.15)' },
      { level: 1, name: 'L1: SECOND-FLOOR GIRDER SPAN', imgKey: 'dallas_l3', hp: 115, filter: 'hue-rotate(14deg) brightness(1.06)' },
      { level: 0, name: 'L0: CHAMP DE MARS PLAZA', imgKey: 'dc_lincoln', hp: 0, filter: 'hue-rotate(-14deg) saturate(1.12)' },
    ],
  },
  {
    id: 'rome_colosseum', name: 'ROMAN COLOSSEUM', region: 'EUROPE',
    subtitle: 'GLADIATOR ARENA & HYPOGEUM • ROME, ITALY',
    badge: '2 BREAKABLE LAYERS!', bgm: 'rome_colosseum', material: 'concrete',
    thumb: './assets/stages/dc_lincoln.png', thumbFilter: 'hue-rotate(12deg) sepia(0.28) saturate(1.25)',
    layers: [
      { level: 1, name: 'L1: IMPERIAL ARENA FLOOR', imgKey: 'dc_lincoln', hp: 120, filter: 'hue-rotate(12deg) sepia(0.28) saturate(1.25)' },
      { level: 0, name: 'L0: ANCIENT HYPOGEUM VAULT', imgKey: 'hoover_turbine', hp: 0, filter: 'sepia(0.45) contrast(1.12)' },
    ],
  },
  {
    id: 'london_bridge', name: 'LONDON TOWER BRIDGE', region: 'EUROPE',
    subtitle: 'THAMES GLASS WALKWAY • LONDON, UK',
    badge: '2 BREAKABLE LAYERS!', bgm: 'hoover_dam', material: 'glass',
    thumb: './assets/stages/golden_gate.png', thumbFilter: 'hue-rotate(190deg) saturate(1.05)',
    layers: [
      { level: 1, name: 'L1: UPPER GLASS WALKWAY', imgKey: 'grand_canyon', hp: 115, filter: 'hue-rotate(190deg) saturate(0.95)' },
      { level: 0, name: 'L0: THAMES FOGGY DRAWBRIDGE', imgKey: 'golden_gate_fog', hp: 0, filter: 'hue-rotate(175deg) contrast(1.08)' },
    ],
  },
  {
    id: 'swiss_alps', name: 'SWISS ALPS VIADUCT', region: 'EUROPE',
    subtitle: 'GOTTHARD AUTOBAHN PASS • SWITZERLAND',
    badge: '3 BREAKABLE LAYERS!', bgm: 'yellowstone', material: 'concrete',
    thumb: './assets/stages/yellowstone.png', thumbFilter: 'hue-rotate(12deg) brightness(1.08)',
    layers: [
      { level: 2, name: 'L2: ALPINE SNOW VIADUCT', imgKey: 'dallas_l5', hp: 115, filter: 'hue-rotate(175deg) brightness(1.12) saturate(0.85)' },
      { level: 1, name: 'L1: GLACIER BRIDGE TRESTLE', imgKey: 'hoover_spillway', hp: 115, filter: 'hue-rotate(15deg) brightness(1.1)' },
      { level: 0, name: 'L0: GOTTHARD BASE TUNNEL', imgKey: 'dallas_l0', hp: 0, filter: 'hue-rotate(165deg) contrast(1.1)' },
    ],
  },
  {
    id: 'athens_acropolis', name: 'ATHENS ACROPOLIS', region: 'EUROPE',
    subtitle: 'PARTHENON MARBLE SUMMIT • ATHENS, GREECE',
    badge: 'AEGEAN GOLDEN DUSK', bgm: 'dc_lincoln', material: 'concrete',
    thumb: './assets/stages/dc_lincoln.png', thumbFilter: 'hue-rotate(24deg) saturate(1.18)',
    layers: [
      { level: 0, name: 'PARTHENON TEMPLE STEPS', imgKey: 'dc_lincoln', hp: 0, filter: 'hue-rotate(24deg) saturate(1.18)' },
    ],
  },

  // ==================== WORLD WONDERS & GLOBAL AMERICAS (6) ====================
  {
    id: 'giza_pyramids', name: 'PYRAMIDS OF GIZA', region: 'WORLD',
    subtitle: 'GREAT SPHINX SANDSTONE • CAIRO, EGYPT',
    badge: 'SAHARA SUNSET', bgm: 'giza_pyramids', material: 'concrete',
    thumb: './assets/stages/grand_canyon.png', thumbFilter: 'hue-rotate(22deg) saturate(1.28) brightness(1.08)',
    layers: [
      { level: 0, name: 'GIZA PLATEAU ARENA', imgKey: 'grand_canyon_floor', hp: 0, filter: 'hue-rotate(24deg) saturate(1.28) brightness(1.1)' },
    ],
  },
  {
    id: 'rio_corcovado', name: 'RIO CORCOVADO & BEACH', region: 'WORLD',
    subtitle: 'CHRIST THE REDEEMER OVERLOOK • RIO, BRAZIL',
    badge: '2 BREAKABLE LAYERS!', bgm: 'golden_gate', material: 'concrete',
    thumb: './assets/stages/golden_gate.png', thumbFilter: 'hue-rotate(36deg) saturate(1.3)',
    layers: [
      { level: 1, name: 'L1: CORCOVADO SUMMIT PLAZA', imgKey: 'hoover_crest', hp: 115, filter: 'hue-rotate(32deg) saturate(1.3)' },
      { level: 0, name: 'L0: COPACABANA CARNIVAL SHORE', imgKey: 'golden_gate', hp: 0, filter: 'hue-rotate(38deg) saturate(1.32)' },
    ],
  },
  {
    id: 'sydney_harbour', name: 'SYDNEY HARBOUR BRIDGE', region: 'WORLD',
    subtitle: 'OPERA HOUSE & ARCH SPAN • SYDNEY, AUSTRALIA',
    badge: '2 BREAKABLE LAYERS!', bgm: 'golden_gate', material: 'steel',
    thumb: './assets/stages/golden_gate.png', thumbFilter: 'hue-rotate(165deg) saturate(1.2)',
    layers: [
      { level: 1, name: 'L1: HARBOUR ARCH CATWALK', imgKey: 'golden_gate', hp: 120, filter: 'hue-rotate(165deg) saturate(1.2)' },
      { level: 0, name: 'L0: OPERA HOUSE WATERFRONT', imgKey: 'hoover_crest', hp: 0, filter: 'hue-rotate(12deg) saturate(1.2)' },
    ],
  },
  {
    id: 'machu_picchu', name: 'MACHU PICCHU', region: 'WORLD',
    subtitle: 'ANDES CLOUD CITADEL • CUSCO, PERU',
    badge: 'HIGH ANDES MIST', bgm: 'yellowstone', material: 'concrete',
    thumb: './assets/stages/yellowstone.png', thumbFilter: 'hue-rotate(22deg) saturate(1.22)',
    layers: [
      { level: 0, name: 'SUN TEMPLE STONE TERRACE', imgKey: 'yellowstone', hp: 0, filter: 'hue-rotate(22deg) saturate(1.22)' },
    ],
  },
  {
    id: 'toronto_cn', name: 'TORONTO CN TOWER', region: 'WORLD',
    subtitle: '1,168-FT EDGEWALK GLASS • TORONTO, CANADA',
    badge: 'SHATTER GLASS DECK!', bgm: 'hoover_dam', material: 'glass',
    thumb: './assets/stages/grand_canyon.png', thumbFilter: 'hue-rotate(165deg) saturate(1.2)',
    layers: [
      { level: 1, name: 'L1: EDGEWALK GLASS FLOOR', imgKey: 'grand_canyon', hp: 115, filter: 'hue-rotate(165deg) saturate(1.2)' },
      { level: 0, name: 'L0: LAKE ONTARIO PLAZA', imgKey: 'dallas_l2', hp: 0, filter: 'hue-rotate(15deg) brightness(1.08)' },
    ],
  },
  {
    id: 'cdmx_periferico', name: 'CDMX SEGUNDO PISO', region: 'WORLD',
    subtitle: 'PERIFÉRICO DOUBLE-DECKER • MEXICO CITY, MX',
    badge: '3 BREAKABLE LAYERS!', bgm: 'dallas635', material: 'concrete',
    thumb: './assets/stages/dallas_l5.png', thumbFilter: 'hue-rotate(16deg) saturate(1.28)',
    layers: [
      { level: 2, name: 'L2: SEGUNDO PISO SKYWAY', imgKey: 'dallas_l5', hp: 110, filter: 'hue-rotate(16deg) saturate(1.28)' },
      { level: 1, name: 'L1: PASEO DE LA REFORMA', imgKey: 'dallas_l3', hp: 110, filter: 'hue-rotate(18deg) saturate(1.22)' },
      { level: 0, name: 'L0: ZÓCALO NIGHT PLAZA', imgKey: 'dallas_l0', hp: 0, filter: 'hue-rotate(18deg) brightness(1.08)' },
    ],
  },

  // ==================== ICONIC HISTORICAL BATTLEGROUNDS & WORLD SITES (6) ====================
  {
    id: 'red_square', name: 'RED SQUARE MOSCOW', region: 'BATTLEGROUNDS',
    subtitle: 'ST. BASIL\'S & KREMLIN COBBLES • MOSCOW, RUSSIA',
    badge: 'WINTER TWILIGHT', bgm: 'hoover_dam', material: 'concrete',
    thumb: './assets/stages/dc_lincoln.png', thumbFilter: 'hue-rotate(195deg) saturate(1.25) brightness(0.9)',
    layers: [
      { level: 0, name: 'RED SQUARE WINTER COBBLESTONES', imgKey: 'dc_lincoln', hp: 0, filter: 'hue-rotate(195deg) saturate(1.25) brightness(0.9)' },
    ],
  },
  {
    id: 'normandy_cliffs', name: 'NORMANDY D-DAY CLIFFS', region: 'BATTLEGROUNDS',
    subtitle: 'POINTE DU HOC OVERLOOK • NORMANDY, FRANCE',
    badge: '2 BREAKABLE LAYERS!', bgm: 'hoover_dam', material: 'concrete',
    thumb: './assets/stages/hoover_crest.png', thumbFilter: 'saturate(0.68) contrast(1.18) brightness(0.92)',
    layers: [
      { level: 1, name: 'L1: POINTE DU HOC CLIFF BUNKER', imgKey: 'hoover_crest', hp: 115, filter: 'saturate(0.68) contrast(1.18) brightness(0.92)' },
      { level: 0, name: 'L0: ENGLISH CHANNEL SHORELINE', imgKey: 'golden_gate_fog', hp: 0, filter: 'saturate(0.62) contrast(1.15)' },
    ],
  },
  {
    id: 'gettysburg', name: 'GETTYSBURG RIDGE', region: 'BATTLEGROUNDS',
    subtitle: 'LITTLE ROUND TOP • PENNSYLVANIA, USA',
    badge: 'HISTORIC SUNSET', bgm: 'dc_lincoln', material: 'concrete',
    thumb: './assets/stages/yellowstone.png', thumbFilter: 'sepia(0.32) hue-rotate(-14deg) saturate(1.2)',
    layers: [
      { level: 0, name: 'LITTLE ROUND TOP GRANITE RIDGE', imgKey: 'yellowstone', hp: 0, filter: 'sepia(0.32) hue-rotate(-14deg) saturate(1.2)' },
    ],
  },
  {
    id: 'thermopylae', name: 'THERMOPYLAE PASS', region: 'BATTLEGROUNDS',
    subtitle: 'THE HOT GATES CANYON • GREECE',
    badge: 'SPARTAN CANYON + STEAM', bgm: 'grand_canyon', material: 'concrete',
    hasGeyser: true, thumb: './assets/stages/grand_canyon.png', thumbFilter: 'hue-rotate(14deg) contrast(1.18)',
    layers: [
      { level: 0, name: 'HOT GATES SPARTAN PASS', imgKey: 'grand_canyon_floor', hp: 0, filter: 'hue-rotate(14deg) contrast(1.18)' },
    ],
  },
  {
    id: 'waterloo', name: 'WATERLOO RIDGE', region: 'BATTLEGROUNDS',
    subtitle: 'LION\'S MOUND BATTLEFIELD • BELGIUM',
    badge: 'STORMY DUSK FIELD', bgm: 'dc_lincoln', material: 'concrete',
    thumb: './assets/stages/yellowstone.png', thumbFilter: 'hue-rotate(165deg) saturate(0.75) brightness(0.88)',
    layers: [
      { level: 0, name: 'WATERLOO HIGH GROUND', imgKey: 'yellowstone', hp: 0, filter: 'hue-rotate(165deg) saturate(0.75) brightness(0.88)' },
    ],
  },
  {
    id: 'pyongyang_spire', name: 'PYONGYANG SKY SPIRE', region: 'BATTLEGROUNDS',
    subtitle: '105-STORY PYRAMID TOWER • PYONGYANG',
    badge: '3 BREAKABLE LAYERS!', bgm: 'dallas635', material: 'glass',
    thumb: './assets/stages/dallas_l3.png', thumbFilter: 'hue-rotate(145deg) saturate(1.25)',
    layers: [
      { level: 2, name: 'L2: 105TH-FLOOR GLASS APEX', imgKey: 'grand_canyon', hp: 110, filter: 'hue-rotate(145deg) saturate(1.2)' },
      { level: 1, name: 'L1: TAEDONG RIVER EXPRESSWAY', imgKey: 'dallas_l3', hp: 110, filter: 'hue-rotate(145deg) saturate(1.18)' },
      { level: 0, name: 'L0: GRAND MONUMENT PLAZA', imgKey: 'dallas_l0', hp: 0, filter: 'hue-rotate(140deg) contrast(1.1)' },
    ],
  },

  // ==================== POLAR EXTREMES — NORTH POLE (SANTA!) & ANTARCTICA (2) ====================
  {
    id: 'north_pole', name: 'NORTH POLE • SANTA', region: 'POLAR',
    subtitle: 'SANTA CLAUS WORKSHOP & AURORA RUNWAY • 90°N',
    badge: 'SANTA SLEIGH + 2 LAYERS!', bgm: 'yellowstone', material: 'glass',
    isPolar: 'north',
    thumb: './assets/stages/yellowstone.png', thumbFilter: 'hue-rotate(175deg) saturate(1.35) brightness(1.08)',
    layers: [
      { level: 1, name: 'L1: SANTA\'S AURORA SLEIGH RUNWAY (90°N)', imgKey: 'yellowstone', hp: 115, filter: 'hue-rotate(175deg) saturate(1.35) brightness(1.05)' },
      { level: 0, name: 'L0: SANTA\'S TOY FACTORY TURBINE HALL', imgKey: 'hoover_turbine', hp: 0, filter: 'hue-rotate(-35deg) saturate(1.4) brightness(1.08)' },
    ],
  },
  {
    id: 'antarctica', name: 'ANTARCTICA ICE SHELF', region: 'POLAR',
    subtitle: 'MCMURDO SOUTH POLE GLACIER • 90°S',
    badge: 'PENGUINS + 2 ICE LAYERS!', bgm: 'hoover_dam', material: 'glass',
    isPolar: 'south',
    thumb: './assets/stages/hoover_crest.png', thumbFilter: 'hue-rotate(165deg) saturate(1.25) brightness(1.14)',
    layers: [
      { level: 1, name: 'L1: MCMURDO GLACIER ICE SHELF (90°S)', imgKey: 'hoover_crest', hp: 115, filter: 'hue-rotate(165deg) saturate(1.25) brightness(1.14)' },
      { level: 0, name: 'L0: SUB-GLACIAL SAPPHIRE ICE CAVERN', imgKey: 'hoover_spillway', hp: 0, filter: 'hue-rotate(15deg) saturate(1.4) brightness(1.02)' },
    ],
  },
];
