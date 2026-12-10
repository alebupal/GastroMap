import { revalidatePath } from "next/cache";
import { eq, and, inArray, or, ne } from "drizzle-orm";
import { db } from "@/db";
import {
  appSettings,
  places,
  placeLocations,
  placeMatchDismissals,
  placeOccasions,
  placeTags,
  tags,
  users,
  userPlaces,
  placeComments,
  sharingGroups,
  sharingGroupMembers,
  groupInvitations,
  groupJoinRequests,
  savedFilters,
  auditLogs,
  invitations,
  sessions,
  placeLists,
  placeListItems,
  groupPolls,
  groupPollOptions,
  groupPollVotes,
} from "@/db/schema";
import { hashPassword } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { parseCityCountry } from "@/lib/location";
import { buildScopeKey, ensureDefaultOccasionsForScope } from "@/lib/workspace";

export type DemoAutoResetScope = "demo_only" | "full_instance";

export interface DemoAutoResetConfig {
  enabled: boolean;
  intervalMinutes: number;
  scope: DemoAutoResetScope;
  lastResetAt: string | null;
  nextResetAt: string | null;
}

export interface DemoAdminDescriptor {
  username: string;
  name: string;
  email: string;
  role: "admin";
  locale: string;
}

interface DemoComment {
  author?: string;
  content: string;
}

interface DemoPlace {
  name: string;
  city: string;
  address: string;
  latitude: number;
  longitude: number;
  googleMapsUrl: string;
  priceRange: string;
  notes: string;
  occasions: string[];
  tags: string[];
  createdByUser?: string;
  favorite?: boolean;
  personalStatus?: "pending" | "visited" | null;
  rating?: number | null;
  privateNotes?: string | null;
  comments?: DemoComment[];
}

const DEFAULT_DEMO_ADMIN: DemoAdminDescriptor = {
  username: "admin",
  name: "Administrador Demo",
  email: "admin@gastromap.local",
  role: "admin",
  locale: "es",
};

const DEMO_GROUP_NAME = "Grupo Demo Gastro";
const LEGACY_DEMO_GROUP_NAMES = ["Tapeo & Amigos"];
const DEMO_SAVED_FILTERS = [
  {
    name: "Tapas económicas",
    criteria: {
      prices: ["€"],
      occasions: ["tapear"],
    },
  },
  {
    name: "Cenas especiales",
    criteria: {
      prices: ["€€€", "€€€€"],
      occasions: ["cita", "comer"],
    },
  },
];
const LEGACY_SAVED_FILTER_NAMES = ["Tapas en Granada", "Alta Cocina Internacional"];

const DEMO_USERS = [
  {
    username: "ana_demo",
    name: "Ana Demo",
    email: "ana@demo.gastromap.local",
    role: "user",
    locale: "es",
  },
  {
    username: "luis_demo",
    name: "Luis Demo",
    email: "luis@demo.gastromap.local",
    role: "user",
    locale: "es",
  },
  {
    username: "clara_demo",
    name: "Clara Demo",
    email: "clara@demo.gastromap.local",
    role: "user",
    locale: "es",
  },
  {
    username: "mateo_demo",
    name: "Mateo Demo",
    email: "mateo@demo.gastromap.local",
    role: "user",
    locale: "es",
  },
  {
    username: "sofia_demo",
    name: "Sofía Demo",
    email: "sofia@demo.gastromap.local",
    role: "user",
    locale: "en",
  },
] as const;

const LEGACY_DEMO_USERNAMES = [
  "lauragourmet",
  "marcos_foodie",
  "elena_tapas",
  "carlos_chef",
  "sofia_viajera",
  "david_dulces",
  "marta_bcn",
  "javier_asador",
];

const LEGACY_DEMO_PLACE_NAMES = [
  "Los Diamantes",
  "Bodegas Castañeda",
  "Restaurante Chikito",
  "Taberna La Tana",
  "Bar La Campana",
  "Casa Lucio",
  "Chocolatería San Ginés",
  "Sala de Despiece",
  "DiverXO",
  "El Xampanyet",
  "Can Culleretes",
  "Pastisseria Escribà",
  "Bar Nestor",
  "La Cuchara de San Telmo",
  "El Rinconcillo",
  "Bodeguita Romero",
  "Casa Carmela",
  "Casa Pepe de la Judería",
  "A Taberna do Bispo",
  "Café Iruña",
  "Bodega El Pimpi",
  "El Campero",
  "Mesón de Cándido",
  "La Viña",
  "L'Antica Pizzeria Da Michele",
  "Osteria Francescana",
  "Trattoria Da Enzo al 29",
  "All'Antico Vinaio",
  "Le Relais de l'Entrecôte",
  "Du Pain et des Idées",
  "Bouillon Chartier",
  "Cervejaria Ramiro",
  "Pastéis de Belém",
  "Dishoom Covent Garden",
  "Ta Karamanlidika tou Fani",
  "Sukiyabashi Jiro",
  "Ichiran Ramen Shibuya",
  "Gyukatsu Motomura",
  "Jay Fai",
  "Thip Samai Pad Thai",
  "Café Clock Marrakech",
  "Parrilla Don Julio",
  "Pizzería Güerrín",
  "Katz's Delicatessen",
  "Joe's Pizza",
  "Peter Luger Steak House",
  "Taquería Los Cocuyos",
  "Pujol",
  "Central Restaurante",
  "La Mar Cebichería",
];

export const DEMO_PLACES: DemoPlace[] = [
  {
    name: "Taberna del Centro",
    city: "Madrid, España",
    address: "Calle Mayor, 18",
    latitude: 40.4158,
    longitude: -3.7061,
    googleMapsUrl: "https://maps.google.com/?q=40.4158,-3.7061",
    priceRange: "€",
    notes: "Tapas clásicas de barra, croquetas caseras y vermut de grifo a buen precio.",
    occasions: ["tapear", "grupos"],
    tags: ["tapas", "croquetas", "vermut", "terraza"],
    createdByUser: "admin",
    favorite: true,
    personalStatus: "visited",
    rating: 8.8,
    privateNotes: "Buena relación calidad-precio para ir al mediodía.",
    comments: [
      { author: "admin", content: "Ideal para empezar la ruta de tapeo por el centro." },
      { author: "ana_demo", content: "Las croquetas de jamón salen recién hechas y muy cremosas." },
    ],
  },
  {
    name: "Obrador Mañana",
    city: "Madrid, España",
    address: "Calle de Alcalá, 102",
    latitude: 40.4224,
    longitude: -3.6815,
    googleMapsUrl: "https://maps.google.com/?q=40.4224,-3.6815",
    priceRange: "€",
    notes: "Pan de masa madre, tostadas variadas, bollería artesana y café de especialidad.",
    occasions: ["desayuno", "cafe"],
    tags: ["brunch", "cafe", "panaderia"],
    createdByUser: "clara_demo",
    favorite: false,
    personalStatus: "visited",
    rating: 8.5,
    privateNotes: "Pedir el rollo de cardamomo si quedan recién horneados.",
    comments: [
      { author: "clara_demo", content: "Café muy equilibrado y ambiente tranquilo para desayunar." },
    ],
  },
  {
    name: "Brasa del Norte",
    city: "Madrid, España",
    address: "Paseo de la Castellana, 74",
    latitude: 40.4389,
    longitude: -3.6908,
    googleMapsUrl: "https://maps.google.com/?q=40.4389,-3.6908",
    priceRange: "€€€",
    notes: "Parrilla de carnes maduradas, pescados al carbón y carta amplia de vinos.",
    occasions: ["comer", "cita"],
    tags: ["parrilla", "carne", "vinos"],
    createdByUser: "luis_demo",
    favorite: true,
    personalStatus: "visited",
    rating: 9.2,
    privateNotes: "Conviene reservar mesa junto a la ventana.",
    comments: [
      { author: "luis_demo", content: "Punto perfecto en la carne y guarnición de pimientos asados." },
      { author: "mateo_demo", content: "Servicio atento sin resultar agobiante." },
    ],
  },
  {
    name: "Bodega Marítima",
    city: "Barcelona, España",
    address: "Carrer del Comerç, 25",
    latitude: 41.3868,
    longitude: 2.1815,
    googleMapsUrl: "https://maps.google.com/?q=41.3868,2.1815",
    priceRange: "€€",
    notes: "Platillos mediterráneos para compartir, conservas selectas y copas de vino.",
    occasions: ["tapear", "comer"],
    tags: ["marisco", "mediterranea", "vinos"],
    createdByUser: "ana_demo",
    favorite: true,
    personalStatus: "pending",
    rating: null,
    privateNotes: "Pendiente para probar su arroz meloso.",
    comments: [
      { author: "ana_demo", content: "Mesas altas muy cómodas para picar algo informal." },
    ],
  },
  {
    name: "Café del Jardín",
    city: "Barcelona, España",
    address: "Rambla de Catalunya, 64",
    latitude: 41.3917,
    longitude: 2.1636,
    googleMapsUrl: "https://maps.google.com/?q=41.3917,2.1636",
    priceRange: "€",
    notes: "Patio interior luminoso para meriendas, tartas caseras e infusiones.",
    occasions: ["cafe", "desayuno"],
    tags: ["tartas", "cafe", "terraza"],
    createdByUser: "sofia_demo",
    favorite: false,
    personalStatus: "visited",
    rating: 8.1,
    privateNotes: null,
    comments: [
      { author: "sofia_demo", content: "Great quiet courtyard for an afternoon coffee and cake." },
    ],
  },
  {
    name: "Arrocería Costa",
    city: "Valencia, España",
    address: "Avenida del Puerto, 48",
    latitude: 39.4646,
    longitude: -0.3519,
    googleMapsUrl: "https://maps.google.com/?q=39.4646,-0.3519",
    priceRange: "€€",
    notes: "Arroces secos a la leña, calderetas y entrantes frescos de huerta.",
    occasions: ["comer", "grupos"],
    tags: ["arroces", "tradicional", "terraza"],
    createdByUser: "admin",
    favorite: true,
    personalStatus: "visited",
    rating: 9.0,
    privateNotes: "Encargar el arroz al hacer la reserva.",
    comments: [
      { author: "admin", content: "Arroz en su punto exacto, grano suelto y buen socarrat." },
    ],
  },
  {
    name: "La Esquina Urbana",
    city: "Valencia, España",
    address: "Calle de Colón, 33",
    latitude: 39.4689,
    longitude: -0.3712,
    googleMapsUrl: "https://maps.google.com/?q=39.4689,-0.3712",
    priceRange: "€",
    notes: "Hamburguesas smash, bocadillos gourmet y patatas especiadas para cenar rápido.",
    occasions: ["informal", "grupos"],
    tags: ["burgers", "informal", "rapido"],
    createdByUser: "mateo_demo",
    favorite: false,
    personalStatus: null,
    rating: null,
    privateNotes: null,
    comments: [
      { author: "mateo_demo", content: "Pan brioche muy tierno y entrega rápida." },
    ],
  },
  {
    name: "Patio del Sur",
    city: "Sevilla, España",
    address: "Calle Betis, 22",
    latitude: 37.3819,
    longitude: -5.9999,
    googleMapsUrl: "https://maps.google.com/?q=37.3819,-5.9999",
    priceRange: "€€",
    notes: "Fritura andaluza, salmorejo cordobés y terraza con vistas al río.",
    occasions: ["tapear", "comer"],
    tags: ["tapas", "andaluza", "terraza"],
    createdByUser: "clara_demo",
    favorite: true,
    personalStatus: "visited",
    rating: 8.7,
    privateNotes: "Muy agradable al atardecer.",
    comments: [
      { author: "clara_demo", content: "Cazón en adobo y tortilla de camarones muy recomendables." },
    ],
  },
  {
    name: "Barra de la Ría",
    city: "Bilbao, España",
    address: "Calle Licenciado Poza, 19",
    latitude: 43.2612,
    longitude: -2.9369,
    googleMapsUrl: "https://maps.google.com/?q=43.2612,-2.9369",
    priceRange: "€",
    notes: "Pintxos variados recién montados en barra, gildas y txakoli frío.",
    occasions: ["tapear", "informal"],
    tags: ["pintxos", "barra", "tradicional"],
    createdByUser: "luis_demo",
    favorite: false,
    personalStatus: "pending",
    rating: null,
    privateNotes: "Apuntado para próxima escapada al norte.",
    comments: [
      { author: "luis_demo", content: "Mucho movimiento de barra y pintxos calientes cada poco." },
    ],
  },
  {
    name: "Atelier Gastronómico",
    city: "Bilbao, España",
    address: "Alameda de Mazarredo, 14",
    latitude: 43.2665,
    longitude: -2.9317,
    googleMapsUrl: "https://maps.google.com/?q=43.2665,-2.9317",
    priceRange: "€€€€",
    notes: "Menú degustación de temporada basado en producto local y técnicas contemporáneas.",
    occasions: ["cita", "comer"],
    tags: ["degustacion", "autor", "especial"],
    createdByUser: "admin",
    favorite: true,
    personalStatus: "pending",
    rating: null,
    privateNotes: "Reservar con semanas de antelación para aniversario.",
    comments: [
      { author: "admin", content: "Propuesta cuidada de principio a fin con maridaje opcional." },
    ],
  },
  {
    name: "Chiringuito Horizonte",
    city: "Málaga, España",
    address: "Paseo Marítimo Pablo Ruiz Picasso, 31",
    latitude: 36.7186,
    longitude: -4.4041,
    googleMapsUrl: "https://maps.google.com/?q=36.7186,-4.4041",
    priceRange: "€€",
    notes: "Espetos a la brasa junto al mar, ensalada malagueña y arroces para grupos.",
    occasions: ["comer", "grupos"],
    tags: ["pescado", "playa", "terraza"],
    createdByUser: "ana_demo",
    favorite: false,
    personalStatus: "visited",
    rating: 8.6,
    privateNotes: null,
    comments: [
      { author: "ana_demo", content: "Espetos de sardinas muy frescos a pie de playa." },
    ],
  },
  {
    name: "Coctelería Nocturna",
    city: "Málaga, España",
    address: "Calle Larios, 9",
    latitude: 36.7204,
    longitude: -4.4216,
    googleMapsUrl: "https://maps.google.com/?q=36.7204,-4.4216",
    priceRange: "€€",
    notes: "Cócteles clásicos y de autor con música ambiente suave y terraza elevada.",
    occasions: ["copas", "cita"],
    tags: ["cocteles", "nocturno", "terraza"],
    createdByUser: "mateo_demo",
    favorite: false,
    personalStatus: null,
    rating: null,
    privateNotes: null,
    comments: [
      { author: "mateo_demo", content: "Buenos sours y combinados sin ruido excesivo." },
    ],
  },
  {
    name: "Bistró Montmartre",
    city: "París, Francia",
    address: "Rue des Abbesses, 17",
    latitude: 48.8845,
    longitude: 2.3371,
    googleMapsUrl: "https://maps.google.com/?q=48.8845,2.3371",
    priceRange: "€€",
    notes: "Sopa de cebolla gratinada, pato confitado y tabla de quesos franceses.",
    occasions: ["comer", "cita"],
    tags: ["bistro", "francesa", "quesos"],
    createdByUser: "sofia_demo",
    favorite: true,
    personalStatus: "visited",
    rating: 8.9,
    privateNotes: "Mesas pequeñas con mucho encanto.",
    comments: [
      { author: "sofia_demo", content: "Classic French bistro menu with attentive table service." },
    ],
  },
  {
    name: "Boulangerie Canal",
    city: "París, Francia",
    address: "Rue de Lancry, 34",
    latitude: 48.8712,
    longitude: 2.3629,
    googleMapsUrl: "https://maps.google.com/?q=48.8712,2.3629",
    priceRange: "€",
    notes: "Croissants de mantequilla, brioches rellenos y café para llevar junto al canal.",
    occasions: ["desayuno", "cafe"],
    tags: ["panaderia", "desayuno", "cafe"],
    createdByUser: "clara_demo",
    favorite: false,
    personalStatus: "visited",
    rating: 8.4,
    privateNotes: null,
    comments: [
      { author: "clara_demo", content: "Hojaldre crujiente y recién salido del horno por la mañana." },
    ],
  },
  {
    name: "Trattoria del Ponte",
    city: "Roma, Italia",
    address: "Via dei Cappellari, 42",
    latitude: 41.8963,
    longitude: 12.4706,
    googleMapsUrl: "https://maps.google.com/?q=41.8963,12.4706",
    priceRange: "€€",
    notes: "Pasta fresca cacio e pepe, carbonara tradicional y tiramisú casero.",
    occasions: ["comer", "grupos"],
    tags: ["italiana", "pasta", "tradicional"],
    createdByUser: "admin",
    favorite: true,
    personalStatus: "visited",
    rating: 9.1,
    privateNotes: "Pedir el tiramisú al final.",
    comments: [
      { author: "admin", content: "Pasta al dente y raciones generosas en calle peatonal." },
    ],
  },
  {
    name: "Pizzería Vesuvio",
    city: "Roma, Italia",
    address: "Via Nazionale, 88",
    latitude: 41.9001,
    longitude: 12.4926,
    googleMapsUrl: "https://maps.google.com/?q=41.9001,12.4926",
    priceRange: "€",
    notes: "Pizza de masa fermentada en horno de leña con bordes aireados e ingredientes DOP.",
    occasions: ["informal", "comer"],
    tags: ["pizza", "horno", "informal"],
    createdByUser: "mateo_demo",
    favorite: false,
    personalStatus: "pending",
    rating: null,
    privateNotes: null,
    comments: [
      { author: "mateo_demo", content: "Margherita clásica de libro y precio muy ajustado." },
    ],
  },
  {
    name: "Casa do Fado",
    city: "Lisboa, Portugal",
    address: "Rua da Bica de Duarte Belo, 15",
    latitude: 38.7094,
    longitude: -9.1466,
    googleMapsUrl: "https://maps.google.com/?q=38.7094,-9.1466",
    priceRange: "€€",
    notes: "Bacalao dorado, sardinas asadas y vinos verdes en local acogedor.",
    occasions: ["comer", "cita"],
    tags: ["portuguesa", "pescado", "vinos"],
    createdByUser: "luis_demo",
    favorite: false,
    personalStatus: "visited",
    rating: 8.3,
    privateNotes: null,
    comments: [
      { author: "luis_demo", content: "Bacalhau à brás muy sabroso y ambiente tranquilo." },
    ],
  },
  {
    name: "Pastelería del Mirador",
    city: "Lisboa, Portugal",
    address: "Praça do Comércio, 12",
    latitude: 38.7077,
    longitude: -9.1365,
    googleMapsUrl: "https://maps.google.com/?q=38.7077,-9.1365",
    priceRange: "€",
    notes: "Pasteles de nata templados con canela, tostadas y espresso portugués.",
    occasions: ["cafe", "desayuno"],
    tags: ["dulces", "cafe", "desayuno"],
    createdByUser: "ana_demo",
    favorite: true,
    personalStatus: "visited",
    rating: 8.7,
    privateNotes: "Siempre pedir dos con canela.",
    comments: [
      { author: "ana_demo", content: "Crujientes por fuera y crema tibia espectacular." },
    ],
  },
  {
    name: "Market Kitchen Soho",
    city: "Londres, Reino Unido",
    address: "King's Cross Road, 21",
    latitude: 51.5293,
    longitude: -0.1172,
    googleMapsUrl: "https://maps.google.com/?q=51.5293,-0.1172",
    priceRange: "€€",
    notes: "Cocina especiada para compartir, panes naan al carbón y cócteles con té.",
    occasions: ["comer", "grupos"],
    tags: ["fusion", "curry", "cocteles"],
    createdByUser: "sofia_demo",
    favorite: false,
    personalStatus: "pending",
    rating: null,
    privateNotes: null,
    comments: [
      { author: "sofia_demo", content: "Book ahead for dinner; the smoky grilled dishes stand out." },
    ],
  },
  {
    name: "Pub del Támesis",
    city: "Londres, Reino Unido",
    address: "Borough High Street, 44",
    latitude: 51.5048,
    longitude: -0.0906,
    googleMapsUrl: "https://maps.google.com/?q=51.5048,-0.0906",
    priceRange: "€€",
    notes: "Cervezas artesanales de barril, fish & chips y pastel de carne tradicional.",
    occasions: ["copas", "informal"],
    tags: ["cerveza", "pub", "informal"],
    createdByUser: "admin",
    favorite: false,
    personalStatus: null,
    rating: null,
    privateNotes: null,
    comments: [
      { author: "admin", content: "Buena selección de pintas locales tras pasear por el mercado." },
    ],
  },
  {
    name: "Ramen Shibuya",
    city: "Tokio, Japón",
    address: "Dogenzaka, 2-14",
    latitude: 35.6594,
    longitude: 139.6968,
    googleMapsUrl: "https://maps.google.com/?q=35.6594,139.6968",
    priceRange: "€",
    notes: "Caldo tonkotsu cocido durante 18 horas, fideos artesanales y gyozas.",
    occasions: ["informal", "comer"],
    tags: ["ramen", "japonesa", "caldo"],
    createdByUser: "mateo_demo",
    favorite: true,
    personalStatus: "pending",
    rating: null,
    privateNotes: "Ir fuera de hora punta para no hacer fila.",
    comments: [
      { author: "mateo_demo", content: "Caldo intenso y huevo marinado en su punto." },
    ],
  },
  {
    name: "Barra Omakase Edo",
    city: "Tokio, Japón",
    address: "Ginza, 5-8",
    latitude: 35.6708,
    longitude: 139.7654,
    googleMapsUrl: "https://maps.google.com/?q=35.6708,139.7654",
    priceRange: "€€€€",
    notes: "Menú de nigiris de temporada preparados frente al comensal.",
    occasions: ["cita", "comer"],
    tags: ["sushi", "omakase", "especial"],
    createdByUser: "admin",
    favorite: false,
    personalStatus: "pending",
    rating: null,
    privateNotes: "Experiencia única de barra japonesa.",
    comments: [
      { author: "admin", content: "Pescado de lonja y arroz templado con precisión milimétrica." },
    ],
  },
  {
    name: "Taquería Alameda",
    city: "Ciudad de México, México",
    address: "Calle Roma Norte, 56",
    latitude: 19.4195,
    longitude: -99.1624,
    googleMapsUrl: "https://maps.google.com/?q=19.4195,-99.1624",
    priceRange: "€",
    notes: "Tacos al pastor al trompo, suadero y salsas tatemadas caseras.",
    occasions: ["informal", "tapear"],
    tags: ["tacos", "mexicana", "picante"],
    createdByUser: "clara_demo",
    favorite: true,
    personalStatus: "visited",
    rating: 9.3,
    privateNotes: "Pedir con piña asada y salsa verde.",
    comments: [
      { author: "clara_demo", content: "Tortilla recién hecha y carne jugosa." },
    ],
  },
  {
    name: "Parrilla Palermo",
    city: "Buenos Aires, Argentina",
    address: "Honduras, 4800",
    latitude: -34.5887,
    longitude: -58.4281,
    googleMapsUrl: "https://maps.google.com/?q=-34.5887,-58.4281",
    priceRange: "€€€",
    notes: "Cortes argentinos a la brasa, provoleta fundida y malbec de bodega.",
    occasions: ["comer", "grupos"],
    tags: ["parrilla", "carne", "vinos"],
    createdByUser: "luis_demo",
    favorite: false,
    personalStatus: "pending",
    rating: null,
    privateNotes: null,
    comments: [
      { author: "luis_demo", content: "Bife de chorizo espectacular y empanadas de entrada." },
    ],
  },
];

const SETTING_ENABLED = "demo_auto_reset_enabled";
const SETTING_INTERVAL = "demo_auto_reset_interval_minutes";
const SETTING_SCOPE = "demo_auto_reset_scope";
const SETTING_LAST_AT = "demo_auto_reset_last_at";
const SETTING_NEXT_AT = "demo_auto_reset_next_at";

const DEMO_AUTO_SETTING_KEYS = [
  SETTING_ENABLED,
  SETTING_INTERVAL,
  SETTING_SCOPE,
  SETTING_LAST_AT,
  SETTING_NEXT_AT,
] as const;

interface SchedulerState {
  inFlightPromise: Promise<void> | null;
  lastCheckAtMs: number;
  intervalHandle: ReturnType<typeof setInterval> | null;
}

const globalForDemoReset = globalThis as unknown as {
  __gastromapDemoAutoReset?: SchedulerState;
};

function getSchedulerState(): SchedulerState {
  if (!globalForDemoReset.__gastromapDemoAutoReset) {
    globalForDemoReset.__gastromapDemoAutoReset = {
      inFlightPromise: null,
      lastCheckAtMs: 0,
      intervalHandle: null,
    };
  }
  return globalForDemoReset.__gastromapDemoAutoReset;
}

export function clampDemoResetInterval(minutes: number): number {
  if (!Number.isFinite(minutes)) return 60;
  return Math.min(10080, Math.max(5, Math.round(minutes)));
}

async function upsertAppSetting(key: string, value: string | null) {
  await db
    .insert(appSettings)
    .values({
      key,
      value,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: {
        value,
        updatedAt: new Date(),
      },
    });
}

/**
 * Lee la configuración actual de la demo auto-reiniciable desde `app_settings`.
 */
export async function getDemoAutoResetConfig(): Promise<DemoAutoResetConfig> {
  try {
    const rows = await db
      .select({ key: appSettings.key, value: appSettings.value })
      .from(appSettings)
      .where(inArray(appSettings.key, [...DEMO_AUTO_SETTING_KEYS]));

    const map = new Map(rows.map((r) => [r.key, r.value]));
    const enabled = map.get(SETTING_ENABLED) === "true";
    const parsedInterval = Number(map.get(SETTING_INTERVAL) || "60");
    const intervalMinutes = clampDemoResetInterval(parsedInterval);
    const rawScope = map.get(SETTING_SCOPE);
    const scope: DemoAutoResetScope =
      rawScope === "full_instance" ? "full_instance" : "demo_only";
    const lastResetAt = map.get(SETTING_LAST_AT) || null;
    const nextResetAt = map.get(SETTING_NEXT_AT) || null;

    return {
      enabled,
      intervalMinutes,
      scope,
      lastResetAt,
      nextResetAt,
    };
  } catch {
    return {
      enabled: false,
      intervalMinutes: 60,
      scope: "demo_only",
      lastResetAt: null,
      nextResetAt: null,
    };
  }
}

export async function saveDemoAutoResetSettings(config: {
  enabled: boolean;
  intervalMinutes: number;
  scope: DemoAutoResetScope;
  lastResetAt?: string | null;
  nextResetAt?: string | null;
}): Promise<void> {
  const intervalMinutes = clampDemoResetInterval(config.intervalMinutes);
  await Promise.all([
    upsertAppSetting(SETTING_ENABLED, config.enabled ? "true" : "false"),
    upsertAppSetting(SETTING_INTERVAL, String(intervalMinutes)),
    upsertAppSetting(SETTING_SCOPE, config.scope),
    ...(config.lastResetAt !== undefined
      ? [upsertAppSetting(SETTING_LAST_AT, config.lastResetAt)]
      : []),
    ...(config.nextResetAt !== undefined
      ? [upsertAppSetting(SETTING_NEXT_AT, config.nextResetAt)]
      : []),
  ]);
}

async function upsertUserInteraction(
  userId: string,
  placeId: string,
  item: DemoPlace
) {
  const [existing] = await db
    .select({ id: userPlaces.id })
    .from(userPlaces)
    .where(and(eq(userPlaces.placeId, placeId), eq(userPlaces.userId, userId)))
    .limit(1);

  if (!existing) {
    await db.insert(userPlaces).values({
      userId,
      placeId,
      favorite: item.favorite ?? false,
      personalStatus: item.personalStatus ?? null,
      rating: item.rating ?? null,
      privateNotes: item.privateNotes ?? null,
    });
  } else {
    await db
      .update(userPlaces)
      .set({
        favorite: item.favorite ?? false,
        personalStatus: item.personalStatus ?? null,
        rating: item.rating ?? null,
        privateNotes: item.privateNotes ?? null,
        updatedAt: new Date(),
      })
      .where(eq(userPlaces.id, existing.id));
  }
}

/**
 * Crea o actualiza de forma idempotente el entorno demo genérico (cuenta `admin` / `admin`,
 * 5 usuarios `*_demo`, `Grupo Demo Gastro`, 24 establecimientos, comentarios y filtros guardados).
 */
export async function seedDemoCore(options?: {
  actor?: { id: string; username: string | null } | null;
  adminUser?: DemoAdminDescriptor;
  adminPasswordHash?: string;
  forceResetAdminPassword?: boolean;
}): Promise<{ count: number; insertedCount: number }> {
  const adminUser = options?.adminUser ?? DEFAULT_DEMO_ADMIN;
  const adminPasswordHash = options?.adminPasswordHash ?? (await hashPassword("admin"));
  const demoPasswordHash = await hashPassword("demo1234");
  const actor = options?.actor ?? null;

  const [existingDemoAdmin] = await db
    .select({ id: users.id })
    .from(users)
    .where(
      or(
        eq(users.username, adminUser.username),
        eq(users.email, adminUser.email)
      )
    )
    .limit(1);

  let demoAdminId: string;
  if (existingDemoAdmin) {
    demoAdminId = existingDemoAdmin.id;
    if (options?.forceResetAdminPassword || existingDemoAdmin.id !== actor?.id) {
      await db
        .update(users)
        .set({
          username: adminUser.username,
          name: adminUser.name,
          role: "admin",
          status: "active",
          passwordHash: adminPasswordHash,
          locale: adminUser.locale,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existingDemoAdmin.id));
    }
  } else {
    const [createdAdmin] = await db
      .insert(users)
      .values({
        username: adminUser.username,
        name: adminUser.name,
        email: adminUser.email,
        passwordHash: adminPasswordHash,
        role: adminUser.role,
        locale: adminUser.locale,
      })
      .returning({ id: users.id });
    demoAdminId = createdAdmin.id;
  }

  const userMap: Record<string, string> = {
    [adminUser.username]: demoAdminId,
  };
  if (actor?.username) {
    userMap[actor.username] = actor.id;
  }

  for (const demoUser of DEMO_USERS) {
    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(or(eq(users.username, demoUser.username), eq(users.email, demoUser.email)))
      .limit(1);

    if (existing) {
      userMap[demoUser.username] = existing.id;
      await db
        .update(users)
        .set({
          username: demoUser.username,
          name: demoUser.name,
          passwordHash: demoPasswordHash,
          locale: demoUser.locale,
          status: "active",
          updatedAt: new Date(),
        })
        .where(eq(users.id, existing.id));
    } else {
      const [newUser] = await db
        .insert(users)
        .values({
          username: demoUser.username,
          name: demoUser.name,
          email: demoUser.email,
          passwordHash: demoPasswordHash,
          role: demoUser.role,
          locale: demoUser.locale,
        })
        .returning({ id: users.id });
      userMap[demoUser.username] = newUser.id;
    }
  }

  await db.delete(placeComments).where(eq(placeComments.content, ""));

  const [existingGroup] = await db
    .select({ id: sharingGroups.id })
    .from(sharingGroups)
    .where(
      and(
        eq(sharingGroups.ownerUserId, demoAdminId),
        eq(sharingGroups.name, DEMO_GROUP_NAME)
      )
    )
    .limit(1);

  let demoGroupId: string;
  if (!existingGroup) {
    const [createdGroup] = await db
      .insert(sharingGroups)
      .values({
        name: DEMO_GROUP_NAME,
        icon: "🍽️",
        description: "Grupo de demostración con locales genéricos y usuarios de prueba",
        ownerUserId: demoAdminId,
      })
      .returning({ id: sharingGroups.id });
    demoGroupId = createdGroup.id;
  } else {
    demoGroupId = existingGroup.id;
  }

  const demoScopeKey = buildScopeKey(demoGroupId, demoAdminId);
  await ensureDefaultOccasionsForScope(demoScopeKey);

  await db
    .insert(sharingGroupMembers)
    .values({ groupId: demoGroupId, userId: demoAdminId, role: "admin" })
    .onConflictDoNothing();

  if (actor && actor.id !== demoAdminId) {
    await db
      .insert(sharingGroupMembers)
      .values({ groupId: demoGroupId, userId: actor.id, role: "admin" })
      .onConflictDoNothing();
  }

  for (const demoUser of DEMO_USERS) {
    const uid = userMap[demoUser.username];
    if (uid) {
      await db
        .insert(sharingGroupMembers)
        .values({ groupId: demoGroupId, userId: uid, role: "member" })
        .onConflictDoNothing();
    }
  }

  let insertedCount = 0;

  for (const item of DEMO_PLACES) {
    const creatorId =
      (item.createdByUser && userMap[item.createdByUser]) || demoAdminId;

    const [existing] = await db
      .select({ id: places.id })
      .from(places)
      .where(
        and(
          eq(places.groupId, demoGroupId),
          eq(places.name, item.name),
          eq(places.city, item.city)
        )
      )
      .limit(1);

    let placeId: string;
    if (existing) {
      placeId = existing.id;
      await db
        .update(places)
        .set({
          country: parseCityCountry(item.city, item.address).country,
          address: item.address,
          latitude: item.latitude,
          longitude: item.longitude,
          googleMapsUrl: item.googleMapsUrl,
          priceRange: item.priceRange,
          notes: item.notes,
          deletedAt: null,
          updatedAt: new Date(),
        })
        .where(eq(places.id, placeId));
    } else {
      const [newPlace] = await db
        .insert(places)
        .values({
          groupId: demoGroupId,
          name: item.name,
          city: item.city,
          country: parseCityCountry(item.city, item.address).country,
          address: item.address,
          latitude: item.latitude,
          longitude: item.longitude,
          googleMapsUrl: item.googleMapsUrl,
          priceRange: item.priceRange,
          notes: item.notes,
          communityPublished: true,
          createdById: creatorId,
        })
        .returning();

      placeId = newPlace.id;
      insertedCount++;
    }

    for (const occ of item.occasions) {
      const [existingOcc] = await db
        .select({ id: placeOccasions.id })
        .from(placeOccasions)
        .where(and(eq(placeOccasions.placeId, placeId), eq(placeOccasions.occasion, occ)))
        .limit(1);

      if (!existingOcc) {
        await db.insert(placeOccasions).values({ placeId, occasion: occ });
      }
    }

    for (const t of item.tags) {
      await db
        .insert(tags)
        .values({ scopeKey: demoScopeKey, id: t, name: t })
        .onConflictDoNothing();

      const [existingTag] = await db
        .select({ id: placeTags.id })
        .from(placeTags)
        .where(and(eq(placeTags.placeId, placeId), eq(placeTags.tag, t)))
        .limit(1);

      if (!existingTag) {
        await db.insert(placeTags).values({ placeId, tag: t });
      }
    }

    await upsertUserInteraction(demoAdminId, placeId, item);
    if (actor && actor.id !== demoAdminId) {
      await upsertUserInteraction(actor.id, placeId, item);
    }

    if (
      item.createdByUser &&
      userMap[item.createdByUser] &&
      userMap[item.createdByUser] !== demoAdminId
    ) {
      const otherUserId = userMap[item.createdByUser];
      const [otherInter] = await db
        .select({ id: userPlaces.id })
        .from(userPlaces)
        .where(and(eq(userPlaces.placeId, placeId), eq(userPlaces.userId, otherUserId)))
        .limit(1);

      if (!otherInter) {
        await db.insert(userPlaces).values({
          userId: otherUserId,
          placeId,
          favorite: true,
          personalStatus: "visited",
          rating: 8.8,
        });
      }
    }

    if (item.comments && item.comments.length > 0) {
      for (const comment of item.comments) {
        const commentAuthorId =
          (comment.author && userMap[comment.author]) || demoAdminId;

        const [existingComment] = await db
          .select({ id: placeComments.id })
          .from(placeComments)
          .where(
            and(
              eq(placeComments.placeId, placeId),
              eq(placeComments.userId, commentAuthorId),
              eq(placeComments.content, comment.content)
            )
          )
          .limit(1);

        if (!existingComment) {
          await db.insert(placeComments).values({
            placeId,
            userId: commentAuthorId,
            content: comment.content,
          });
        }
      }
    }
  }

  const targetUserIds =
    !actor || actor.id === demoAdminId ? [demoAdminId] : [demoAdminId, actor.id];
  for (const uid of targetUserIds) {
    for (const sf of DEMO_SAVED_FILTERS) {
      const [existingSf] = await db
        .select({ id: savedFilters.id })
        .from(savedFilters)
        .where(and(eq(savedFilters.userId, uid), eq(savedFilters.name, sf.name)))
        .limit(1);

      if (!existingSf) {
        await db.insert(savedFilters).values({
          userId: uid,
          groupId: demoGroupId,
          name: sf.name,
          criteria: sf.criteria,
        });
      }
    }
  }

  return { count: DEMO_PLACES.length, insertedCount };
}

/**
 * Elimina exclusivamente los sitios, grupo, listas/encuestas y usuarios pertenecientes a la demo.
 */
export async function deleteDemoCore(preserveUserId?: string | null): Promise<number> {
  const allDemoPlaceNames = [
    ...DEMO_PLACES.map((p) => p.name),
    ...LEGACY_DEMO_PLACE_NAMES,
  ];
  const allDemoUsernames = [
    ...DEMO_USERS.map((u) => u.username),
    ...LEGACY_DEMO_USERNAMES,
  ];
  const allDemoGroupNames = [DEMO_GROUP_NAME, ...LEGACY_DEMO_GROUP_NAMES];

  const demoGroups = await db
    .select({ id: sharingGroups.id })
    .from(sharingGroups)
    .where(inArray(sharingGroups.name, allDemoGroupNames));
  const demoGroupIds = demoGroups.map((g) => g.id);

  const existingDemoPlaces = await db
    .select({ id: places.id })
    .from(places)
    .where(
      demoGroupIds.length > 0
        ? or(inArray(places.name, allDemoPlaceNames), inArray(places.groupId, demoGroupIds))
        : inArray(places.name, allDemoPlaceNames)
    );

  const demoPlaceIds = existingDemoPlaces.map((p) => p.id);

  if (demoPlaceIds.length > 0) {
    await db
      .delete(placeMatchDismissals)
      .where(
        or(
          inArray(placeMatchDismissals.placeAId, demoPlaceIds),
          inArray(placeMatchDismissals.placeBId, demoPlaceIds)
        )
      );
    await db.delete(placeLocations).where(inArray(placeLocations.placeId, demoPlaceIds));
    await db.delete(placeListItems).where(inArray(placeListItems.placeId, demoPlaceIds));
    await db.delete(groupPollOptions).where(inArray(groupPollOptions.placeId, demoPlaceIds));
    await db.delete(placeOccasions).where(inArray(placeOccasions.placeId, demoPlaceIds));
    await db.delete(placeTags).where(inArray(placeTags.placeId, demoPlaceIds));
    await db.delete(userPlaces).where(inArray(userPlaces.placeId, demoPlaceIds));
    await db.delete(placeComments).where(inArray(placeComments.placeId, demoPlaceIds));
    await db.delete(places).where(inArray(places.id, demoPlaceIds));
  }

  if (demoGroupIds.length > 0) {
    await db.delete(groupPolls).where(inArray(groupPolls.groupId, demoGroupIds));
    await db.delete(placeLists).where(inArray(placeLists.groupId, demoGroupIds));
    await db.delete(savedFilters).where(inArray(savedFilters.groupId, demoGroupIds));
  }

  const existingDemoUsers = await db
    .select({ id: users.id })
    .from(users)
    .where(inArray(users.username, allDemoUsernames));

  const demoUserIds = existingDemoUsers
    .map((u) => u.id)
    .filter((id) => id !== preserveUserId);

  if (demoUserIds.length > 0) {
    await db.delete(placeComments).where(inArray(placeComments.userId, demoUserIds));
    await db.delete(userPlaces).where(inArray(userPlaces.userId, demoUserIds));
    await db.delete(sharingGroupMembers).where(inArray(sharingGroupMembers.userId, demoUserIds));
    await db.delete(savedFilters).where(inArray(savedFilters.userId, demoUserIds));
    await db.delete(users).where(inArray(users.id, demoUserIds));
  }

  const [demoAdminAccount] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, DEFAULT_DEMO_ADMIN.email))
    .limit(1);

  if (demoAdminAccount && demoAdminAccount.id !== preserveUserId) {
    const remainingPlaces = await db
      .select({ id: places.id })
      .from(places)
      .where(eq(places.createdById, demoAdminAccount.id))
      .limit(1);

    if (remainingPlaces.length === 0) {
      await db.delete(placeComments).where(eq(placeComments.userId, demoAdminAccount.id));
      await db.delete(userPlaces).where(eq(userPlaces.userId, demoAdminAccount.id));
      await db
        .delete(sharingGroupMembers)
        .where(eq(sharingGroupMembers.userId, demoAdminAccount.id));
      await db.delete(savedFilters).where(eq(savedFilters.userId, demoAdminAccount.id));
      await db.delete(users).where(eq(users.id, demoAdminAccount.id));
    }
  }

  for (const gid of demoGroupIds) {
    await db.delete(groupInvitations).where(eq(groupInvitations.groupId, gid));
    await db.delete(groupJoinRequests).where(eq(groupJoinRequests.groupId, gid));
    await db.delete(sharingGroupMembers).where(eq(sharingGroupMembers.groupId, gid));
    await db.delete(sharingGroups).where(eq(sharingGroups.id, gid));
  }

  if (preserveUserId) {
    await db
      .delete(savedFilters)
      .where(
        and(
          eq(savedFilters.userId, preserveUserId),
          inArray(savedFilters.name, [
            ...DEMO_SAVED_FILTERS.map((f) => f.name),
            ...LEGACY_SAVED_FILTER_NAMES,
          ])
        )
      );
  }

  return demoPlaceIds.length;
}

/**
 * Restablece por completo todos los datos de usuario de la instancia (modo sandbox público),
 * conservando `app_settings` para mantener la configuración de auto-reinicio.
 */
async function wipeFullInstanceCore(preserveAdminUserId?: string | null): Promise<void> {
  await db.delete(groupPollVotes);
  await db.delete(groupPollOptions);
  await db.delete(groupPolls);
  await db.delete(placeListItems);
  await db.delete(placeLists);
  await db.delete(placeMatchDismissals);
  await db.delete(placeLocations);
  await db.delete(placeComments);
  await db.delete(placeOccasions);
  await db.delete(placeTags);
  await db.delete(userPlaces);
  await db.delete(places);
  await db.delete(groupJoinRequests);
  await db.delete(groupInvitations);
  await db.delete(sharingGroupMembers);
  await db.delete(sharingGroups);
  await db.delete(invitations);
  await db.delete(savedFilters);
  await db.delete(auditLogs);

  if (preserveAdminUserId) {
    await db.delete(sessions).where(ne(sessions.userId, preserveAdminUserId));
    await db.delete(users).where(ne(users.id, preserveAdminUserId));
  } else {
    const [existingDemoAdmin] = await db
      .select({ id: users.id })
      .from(users)
      .where(
        or(
          eq(users.username, DEFAULT_DEMO_ADMIN.username),
          eq(users.email, DEFAULT_DEMO_ADMIN.email)
        )
      )
      .limit(1);

    await db.delete(sessions);
    if (existingDemoAdmin) {
      await db.delete(users).where(ne(users.id, existingDemoAdmin.id));
    } else {
      await db.delete(users);
    }
  }
}

function safeRevalidateDemoPaths() {
  try {
    revalidatePath("/");
    revalidatePath("/admin");
    revalidatePath("/login");
  } catch {
    /* Ignorar si se ejecuta desde temporizador fuera de un ciclo de petición Next.js */
  }
}

/**
 * Ejecuta un reinicio limpio de la demo (solo entorno demo o sandbox completo),
 * actualiza `lastResetAt` / `nextResetAt`, registra auditoría y revalida rutas.
 */
export async function executeDemoResetInternal(
  scope: DemoAutoResetScope,
  options?: {
    trigger: "auto" | "manual";
    actorUserId?: string | null;
    actorUsername?: string | null;
    intervalMinutes?: number;
    setNextFromEnabled?: boolean;
  }
): Promise<{ success: true; count: number; lastResetAt: string; nextResetAt: string | null }> {
  const trigger = options?.trigger ?? "auto";
  const currentConfig = await getDemoAutoResetConfig();
  const intervalMinutes = clampDemoResetInterval(
    options?.intervalMinutes ?? currentConfig.intervalMinutes
  );

  if (scope === "full_instance") {
    const preserveId = trigger === "manual" ? options?.actorUserId ?? null : null;
    await wipeFullInstanceCore(preserveId);
  } else {
    await deleteDemoCore(options?.actorUserId ?? null);
  }

  const seedResult = await seedDemoCore({
    actor: options?.actorUserId
      ? { id: options.actorUserId, username: options.actorUsername ?? null }
      : null,
    forceResetAdminPassword: true,
  });

  const now = new Date();
  const lastResetAt = now.toISOString();
  const shouldScheduleNext = options?.setNextFromEnabled ?? currentConfig.enabled;
  const nextResetAt = shouldScheduleNext
    ? new Date(now.getTime() + intervalMinutes * 60_000).toISOString()
    : null;

  await Promise.all([
    upsertAppSetting(SETTING_LAST_AT, lastResetAt),
    upsertAppSetting(SETTING_NEXT_AT, nextResetAt),
  ]);

  await logAudit({
    actorUserId: options?.actorUserId ?? null,
    entityType: "system",
    entityId: "demo_auto_reset",
    action: "demo_auto_reset_executed",
    metadata: {
      scope,
      trigger,
      intervalMinutes,
      placesCount: seedResult.count,
      nextResetAt,
    },
  });

  invalidateDemoAutoResetCache();
  safeRevalidateDemoPaths();

  return {
    success: true,
    count: seedResult.count,
    lastResetAt,
    nextResetAt,
  };
}

export function invalidateDemoAutoResetCache(): void {
  const state = getSchedulerState();
  state.lastCheckAtMs = 0;
}

async function runDueCheckLocked(): Promise<void> {
  const config = await getDemoAutoResetConfig();
  if (!config.enabled || !config.nextResetAt) return;
  const nextAtMs = Date.parse(config.nextResetAt);
  if (!Number.isFinite(nextAtMs) || Date.now() < nextAtMs) return;

  await executeDemoResetInternal(config.scope, {
    trigger: "auto",
    intervalMinutes: config.intervalMinutes,
    setNextFromEnabled: true,
  });
}

/**
 * Arranca (si no lo estaba ya) el comprobador periódico en segundo plano cada 60 s
 * e invalida la caché en memoria para reflejar cambios de configuración al instante.
 */
export function syncDemoAutoResetScheduler(): void {
  const state = getSchedulerState();
  state.lastCheckAtMs = 0;

  if (!state.intervalHandle) {
    const handle = setInterval(() => {
      void ensureDemoAutoResetIfDue();
    }, 60_000);
    if (typeof handle.unref === "function") {
      handle.unref();
    }
    state.intervalHandle = handle;
  }
}

/**
 * Comprueba si ha vencido la fecha programada de reinicio automático de la demo
 * y lo ejecuta de forma exclusiva con bloqueo anti-concurrencia (`inFlightPromise`).
 */
export async function ensureDemoAutoResetIfDue(): Promise<void> {
  const state = getSchedulerState();

  if (!state.intervalHandle) {
    syncDemoAutoResetScheduler();
  }

  if (state.inFlightPromise) {
    await state.inFlightPromise;
    return;
  }

  const now = Date.now();
  if (now - state.lastCheckAtMs < 30_000) {
    return;
  }
  state.lastCheckAtMs = now;

  state.inFlightPromise = runDueCheckLocked()
    .catch((err) => {
      console.error("[DemoAutoReset] Error comprobando/reiniciando demo automática:", err);
    })
    .finally(() => {
      state.inFlightPromise = null;
    });

  await state.inFlightPromise;
}
